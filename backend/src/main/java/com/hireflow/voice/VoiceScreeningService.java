package com.hireflow.voice;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.candidate.Candidate;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.common.ApiException;
import com.hireflow.common.TenantContext;
import com.hireflow.job.Job;
import com.hireflow.job.JobRepository;
import com.hireflow.notification.NotificationService;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationRepository;

/**
 * Simulated AI voice screening — generates a fake Q&amp;A transcript and score. No paid APIs.
 */
@Service
public class VoiceScreeningService {

    private static final List<String> QUESTIONS = List.of(
            "Tell me about your most relevant project for this role.",
            "Which of the required skills are you strongest in?",
            "Describe a challenging technical problem you solved recently.",
            "How do you approach collaboration on a distributed team?",
            "Why are you interested in this opportunity?");

    private final ApplicationRepository applicationRepository;
    private final CandidateRepository candidateRepository;
    private final JobRepository jobRepository;
    private final NotificationService notificationService;

    public VoiceScreeningService(
            ApplicationRepository applicationRepository,
            CandidateRepository candidateRepository,
            JobRepository jobRepository,
            NotificationService notificationService) {
        this.applicationRepository = applicationRepository;
        this.candidateRepository = candidateRepository;
        this.jobRepository = jobRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public VoiceScreeningResult screen(Long applicationId) {
        Long tenantId = TenantContext.requireTenantId();
        Application app = applicationRepository.findByIdAndTenantId(applicationId, tenantId)
                .orElseThrow(() -> ApiException.notFound("Application not found"));
        Candidate candidate = candidateRepository.findByIdAndTenantId(app.getCandidateId(), tenantId)
                .orElseThrow(() -> ApiException.notFound("Candidate not found"));
        Job job = jobRepository.findByIdAndTenantId(app.getJobId(), tenantId)
                .orElseThrow(() -> ApiException.notFound("Job not found"));

        double score = computeScore(job, candidate);
        String transcript = buildTranscript(candidate, job, score);

        app.setVoiceTranscript(transcript);
        app.setVoiceScore(score);
        app.setVoiceCompletedAt(Instant.now());
        applicationRepository.save(app);

        notificationService.emit(tenantId, "voice.completed", Map.of(
                "applicationId", app.getId(),
                "candidateId", candidate.getId(),
                "jobId", job.getId(),
                "voiceScore", score));

        return toResult(app);
    }

    @Transactional(readOnly = true)
    public VoiceScreeningResult get(Long applicationId) {
        Long tenantId = TenantContext.requireTenantId();
        Application app = applicationRepository.findByIdAndTenantId(applicationId, tenantId)
                .orElseThrow(() -> ApiException.notFound("Application not found"));
        if (app.getVoiceCompletedAt() == null) {
            throw ApiException.notFound("Voice screening not completed for application " + applicationId);
        }
        return toResult(app);
    }

    private VoiceScreeningResult toResult(Application app) {
        return new VoiceScreeningResult(
                app.getId(),
                app.getVoiceTranscript(),
                app.getVoiceScore(),
                app.getVoiceCompletedAt());
    }

    double computeScore(Job job, Candidate candidate) {
        List<String> jobSkills = normalize(job.getSkills());
        List<String> candSkills = normalize(candidate.getSkills());
        Set<String> overlap = new HashSet<>(jobSkills);
        overlap.retainAll(new HashSet<>(candSkills));
        int required = Math.max(jobSkills.size(), 1);
        double skillRatio = (double) overlap.size() / required;

        double expFit;
        if (job.getMinExperienceYears() <= 0
                || candidate.getYearsExperience() >= job.getMinExperienceYears()) {
            expFit = 1.0;
        } else {
            expFit = Math.max(0, (double) candidate.getYearsExperience() / job.getMinExperienceYears());
        }

        String resume = candidate.getResumeText() == null ? "" : candidate.getResumeText().toLowerCase(Locale.ROOT);
        double keywordBoost = 0;
        for (String skill : jobSkills) {
            if (resume.contains(skill)) {
                keywordBoost += 0.05;
            }
        }
        keywordBoost = Math.min(0.2, keywordBoost);

        double composite = 0.55 * skillRatio + 0.30 * expFit + 0.15 + keywordBoost;
        return Math.round(Math.max(0, Math.min(100, composite * 100)) * 10.0) / 10.0;
    }

    private String buildTranscript(Candidate candidate, Job job, double score) {
        List<String> skills = candidate.getSkills() == null || candidate.getSkills().isEmpty()
                ? List.of("problem solving")
                : candidate.getSkills();
        String topSkill = skills.get(0);
        String jobTitle = job.getTitle();
        String name = candidate.getName();

        List<String> answers = List.of(
                "I've led work similar to " + jobTitle + ", focusing on " + topSkill + ".",
                "My strongest skills are " + String.join(", ", skills.stream().limit(3).toList()) + ".",
                "I recently solved a production issue by improving reliability around " + topSkill + ".",
                "I prefer async updates with clear ownership and short sync checkpoints.",
                "I'm excited about " + jobTitle + " and believe my " + candidate.getYearsExperience()
                        + " years of experience are a strong fit.");

        StringBuilder sb = new StringBuilder();
        sb.append("HireFlow Simulated Voice Screen — ").append(name).append("\n");
        sb.append("Job: ").append(jobTitle).append("\n");
        sb.append("Score: ").append(score).append("\n\n");
        int turns = Math.min(QUESTIONS.size(), answers.size());
        for (int i = 0; i < turns; i++) {
            sb.append("Q").append(i + 1).append(": ").append(QUESTIONS.get(i)).append("\n");
            sb.append("A").append(i + 1).append(": ").append(answers.get(i)).append("\n\n");
        }
        return sb.toString().trim();
    }

    private List<String> normalize(List<String> skills) {
        if (skills == null) {
            return List.of();
        }
        List<String> out = new ArrayList<>();
        for (String s : skills) {
            if (s != null && !s.isBlank()) {
                out.add(s.trim().toLowerCase(Locale.ROOT));
            }
        }
        return out;
    }
}
