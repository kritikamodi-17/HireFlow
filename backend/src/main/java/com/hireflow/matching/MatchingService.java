package com.hireflow.matching;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.candidate.Candidate;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.common.TenantContext;
import com.hireflow.job.Job;
import com.hireflow.job.JobService;

@Service
public class MatchingService {

    private final JobService jobService;
    private final CandidateRepository candidateRepository;
    private final EmbeddingProvider embeddingProvider;

    public MatchingService(
            JobService jobService,
            CandidateRepository candidateRepository,
            EmbeddingProvider embeddingProvider) {
        this.jobService = jobService;
        this.candidateRepository = candidateRepository;
        this.embeddingProvider = embeddingProvider;
    }

    @Transactional(readOnly = true)
    public List<MatchResult> matchJob(Long jobId) {
        Job job = jobService.requireJob(jobId);
        Long tenantId = TenantContext.requireTenantId();
        List<Candidate> candidates = candidateRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        return candidates.stream()
                .map(c -> score(job, c))
                .sorted(Comparator.comparingInt(MatchResult::score).reversed())
                .collect(Collectors.toList());
    }

    public MatchResult score(Job job, Candidate candidate) {
        List<String> jobSkills = normalize(job.getSkills());
        List<String> candSkills = normalize(candidate.getSkills());
        Set<String> overlap = new HashSet<>(jobSkills);
        overlap.retainAll(new HashSet<>(candSkills));
        int required = Math.max(jobSkills.size(), 1);
        int matchedSkills = overlap.size();
        double skillRatio = (double) matchedSkills / required;

        double cosine = embeddingProvider.cosineSimilarity(
                ensureEmbedding(job.getEmbedding(), jobText(job)),
                ensureEmbedding(candidate.getEmbedding(), candidateText(candidate)));
        // map cosine [-1,1] roughly to [0,1]
        double cosineNorm = (cosine + 1.0) / 2.0;

        double expFit;
        if (candidate.getYearsExperience() >= job.getMinExperienceYears()) {
            expFit = 1.0;
        } else if (job.getMinExperienceYears() == 0) {
            expFit = 1.0;
        } else {
            expFit = Math.max(0, (double) candidate.getYearsExperience() / job.getMinExperienceYears());
        }

        double composite = 0.45 * skillRatio + 0.35 * cosineNorm + 0.20 * expFit;
        int score = (int) Math.round(Math.max(0, Math.min(100, composite * 100)));

        String explanation = matchedSkills + "/" + required + " skills match, "
                + candidate.getYearsExperience() + " yrs exp"
                + (candidate.getYearsExperience() >= job.getMinExperienceYears()
                ? " (meets requirement)"
                : " (below " + job.getMinExperienceYears() + " yr req)");

        return new MatchResult(
                candidate.getId(),
                candidate.getName(),
                candidate.getEmail(),
                score,
                explanation,
                candidate.getSkills(),
                candidate.getYearsExperience());
    }

    private double[] ensureEmbedding(double[] existing, String text) {
        if (existing != null && existing.length > 0) {
            return existing;
        }
        return embeddingProvider.embed(text);
    }

    private String jobText(Job job) {
        return job.getTitle() + " " + String.join(" ", job.getSkills()) + " "
                + (job.getDescription() == null ? "" : job.getDescription());
    }

    private String candidateText(Candidate c) {
        return c.getName() + " " + String.join(" ", c.getSkills()) + " "
                + (c.getResumeText() == null ? "" : c.getResumeText());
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
