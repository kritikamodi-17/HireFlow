package com.hireflow.screening;

import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.common.ApiException;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationRepository;
import com.hireflow.pipeline.ApplicationStage;
import com.hireflow.tenant.Tenant;
import com.hireflow.tenant.TenantRepository;

@Service
public class ScreeningService {

    public static final List<String> QUESTIONS = List.of(
            "Why are you interested in this role?",
            "Describe a challenging project you owned end-to-end.",
            "Which of our required skills have you used most recently?",
            "How do you approach collaborating with cross-functional teams?",
            "What is your availability to start?");

    private final TenantRepository tenantRepository;
    private final ApplicationRepository applicationRepository;
    private final ScreeningSessionRepository sessionRepository;
    private final ScreeningAnswerRepository answerRepository;

    public ScreeningService(
            TenantRepository tenantRepository,
            ApplicationRepository applicationRepository,
            ScreeningSessionRepository sessionRepository,
            ScreeningAnswerRepository answerRepository) {
        this.tenantRepository = tenantRepository;
        this.applicationRepository = applicationRepository;
        this.sessionRepository = sessionRepository;
        this.answerRepository = answerRepository;
    }

    @Transactional
    public Map<String, Object> getOrStart(String tenantSlug, Long applicationId) {
        Application app = requireApplication(tenantSlug, applicationId);
        ScreeningSession session = sessionRepository.findByApplicationId(applicationId)
                .orElseGet(() -> createSession(app));
        List<ScreeningAnswer> answers = answerRepository.findBySessionIdOrderByIdAsc(session.getId());
        String nextQuestion = session.isCompleted() || session.getCurrentIndex() >= QUESTIONS.size()
                ? null
                : QUESTIONS.get(session.getCurrentIndex());
        return Map.of(
                "sessionId", session.getId(),
                "applicationId", applicationId,
                "completed", session.isCompleted(),
                "currentIndex", session.getCurrentIndex(),
                "totalQuestions", QUESTIONS.size(),
                "nextQuestion", nextQuestion == null ? "" : nextQuestion,
                "totalScore", session.getTotalScore() == null ? 0.0 : session.getTotalScore(),
                "answers", answers.stream().map(a -> Map.of(
                        "question", a.getQuestion(),
                        "answer", a.getAnswer() == null ? "" : a.getAnswer(),
                        "score", a.getScore() == null ? 0.0 : a.getScore())).toList());
    }

    @Transactional
    public Map<String, Object> answer(String tenantSlug, Long applicationId, String answerText) {
        Application app = requireApplication(tenantSlug, applicationId);
        ScreeningSession session = sessionRepository.findByApplicationId(applicationId)
                .orElseGet(() -> createSession(app));
        if (session.isCompleted()) {
            throw ApiException.badRequest("Screening already completed");
        }
        if (answerText == null || answerText.isBlank()) {
            throw ApiException.badRequest("Answer is required");
        }
        int index = session.getCurrentIndex();
        if (index >= QUESTIONS.size()) {
            throw ApiException.badRequest("No more questions");
        }
        String question = QUESTIONS.get(index);
        double score = scoreAnswer(answerText);
        ScreeningAnswer answer = new ScreeningAnswer();
        answer.setSessionId(session.getId());
        answer.setQuestion(question);
        answer.setAnswer(answerText);
        answer.setScore(score);
        answerRepository.save(answer);

        session.setCurrentIndex(index + 1);
        if (session.getCurrentIndex() >= QUESTIONS.size()) {
            session.setCompleted(true);
            List<ScreeningAnswer> all = answerRepository.findBySessionIdOrderByIdAsc(session.getId());
            double total = all.stream().mapToDouble(a -> a.getScore() == null ? 0 : a.getScore()).average().orElse(0);
            session.setTotalScore(total);
            app.setStage(ApplicationStage.SCREENED);
            applicationRepository.save(app);
        }
        sessionRepository.save(session);
        return getOrStart(tenantSlug, applicationId);
    }

    private ScreeningSession createSession(Application app) {
        ScreeningSession session = new ScreeningSession();
        session.setTenantId(app.getTenantId());
        session.setApplicationId(app.getId());
        session.setCurrentIndex(0);
        session.setCompleted(false);
        return sessionRepository.save(session);
    }

    private Application requireApplication(String tenantSlug, Long applicationId) {
        Tenant tenant = tenantRepository.findBySlug(tenantSlug)
                .orElseThrow(() -> ApiException.notFound("Tenant not found"));
        return applicationRepository.findByIdAndTenantId(applicationId, tenant.getId())
                .orElseThrow(() -> ApiException.notFound("Application not found"));
    }

    private double scoreAnswer(String answer) {
        String lower = answer.toLowerCase(Locale.ROOT);
        int words = lower.trim().split("\\s+").length;
        double lengthScore = Math.min(1.0, words / 40.0);
        double keywordBoost = 0;
        for (String kw : List.of("team", "project", "experience", "java", "spring", "lead", "deliver", "available")) {
            if (lower.contains(kw)) {
                keywordBoost += 0.05;
            }
        }
        return Math.round(Math.min(1.0, lengthScore + keywordBoost) * 100.0) / 100.0;
    }
}
