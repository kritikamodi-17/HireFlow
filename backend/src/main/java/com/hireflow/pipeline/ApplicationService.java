package com.hireflow.pipeline;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.candidate.Candidate;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.common.ApiException;
import com.hireflow.common.AuditService;
import com.hireflow.common.TenantContext;
import com.hireflow.event.outbox.OutboxService;
import com.hireflow.job.JobService;
import com.hireflow.notification.NotificationService;
import com.hireflow.webhook.WebhookDispatchService;

@Service
public class ApplicationService {

    private final ApplicationRepository applicationRepository;
    private final CandidateRepository candidateRepository;
    private final JobService jobService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final NotificationService notificationService;
    private final WebhookDispatchService webhookDispatchService;

    public ApplicationService(
            ApplicationRepository applicationRepository,
            CandidateRepository candidateRepository,
            JobService jobService,
            OutboxService outboxService,
            AuditService auditService,
            ObjectMapper objectMapper,
            NotificationService notificationService,
            WebhookDispatchService webhookDispatchService) {
        this.applicationRepository = applicationRepository;
        this.candidateRepository = candidateRepository;
        this.jobService = jobService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.notificationService = notificationService;
        this.webhookDispatchService = webhookDispatchService;
    }

    @Transactional(readOnly = true)
    public List<PipelineItemResponse> pipeline(Long jobId) {
        jobService.requireJob(jobId);
        Long tenantId = TenantContext.requireTenantId();
        List<Application> apps = applicationRepository.findByTenantIdAndJobIdOrderByUpdatedAtDesc(tenantId, jobId);
        Map<Long, Candidate> candidates = candidateRepository
                .findByTenantIdAndIdIn(tenantId, apps.stream().map(Application::getCandidateId).toList())
                .stream()
                .collect(Collectors.toMap(Candidate::getId, c -> c));
        return apps.stream().map(a -> {
            Candidate c = candidates.get(a.getCandidateId());
            return new PipelineItemResponse(
                    a.getId(),
                    a.getCandidateId(),
                    c != null ? c.getName() : "Unknown",
                    c != null ? c.getEmail() : "",
                    a.getStage(),
                    a.getUpdatedAt());
        }).toList();
    }

    @Transactional
    public PipelineItemResponse updateStage(Long applicationId, ApplicationStage stage) {
        Long tenantId = TenantContext.requireTenantId();
        Application app = applicationRepository.findByIdAndTenantId(applicationId, tenantId)
                .orElseThrow(() -> ApiException.notFound("Application not found"));
        ApplicationStage previous = app.getStage();
        app.setStage(stage);
        app.setUpdatedAt(Instant.now());
        if (stage == ApplicationStage.HIRED) {
            app.setHiredAt(Instant.now());
        }
        applicationRepository.save(app);
        publishStageChanged(app, previous);
        webhookDispatchService.enqueueApplicationStageChanged(app, previous);
        auditService.log("STAGE_CHANGE", "Application", app.getId(), previous + " -> " + stage);
        Candidate c = candidateRepository.findByIdAndTenantId(app.getCandidateId(), tenantId).orElse(null);
        return new PipelineItemResponse(
                app.getId(),
                app.getCandidateId(),
                c != null ? c.getName() : "Unknown",
                c != null ? c.getEmail() : "",
                app.getStage(),
                app.getUpdatedAt());
    }

    @Transactional
    public Application createApplication(Long tenantId, Long jobId, Long candidateId, String source) {
        applicationRepository.findByJobIdAndCandidateId(jobId, candidateId).ifPresent(a -> {
            throw ApiException.conflict("Candidate already applied to this job");
        });
        Application app = new Application();
        app.setTenantId(tenantId);
        app.setJobId(jobId);
        app.setCandidateId(candidateId);
        app.setStage(ApplicationStage.APPLIED);
        app.setSource(source);
        Application saved = applicationRepository.save(app);
        publishApplied(saved);
        notificationService.emit(tenantId, "applicant.created", Map.of(
                "applicationId", saved.getId(),
                "jobId", jobId,
                "candidateId", candidateId,
                "stage", saved.getStage().name()));
        return saved;
    }

    private void publishApplied(Application app) {
        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "applicationId", app.getId(),
                    "jobId", app.getJobId(),
                    "candidateId", app.getCandidateId(),
                    "tenantId", app.getTenantId(),
                    "stage", app.getStage().name()));
            outboxService.enqueue(UUID.randomUUID().toString(), app.getTenantId(), "candidate-applied", payload);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to enqueue candidate-applied", e);
        }
    }

    private void publishStageChanged(Application app, ApplicationStage previous) {
        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "applicationId", app.getId(),
                    "jobId", app.getJobId(),
                    "candidateId", app.getCandidateId(),
                    "tenantId", app.getTenantId(),
                    "previousStage", previous.name(),
                    "stage", app.getStage().name()));
            outboxService.enqueue(UUID.randomUUID().toString(), app.getTenantId(), "application-stage-changed", payload);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to enqueue application-stage-changed", e);
        }
    }
}
