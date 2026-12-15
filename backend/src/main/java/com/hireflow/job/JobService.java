package com.hireflow.job;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.common.ApiException;
import com.hireflow.common.AuditService;
import com.hireflow.common.TenantContext;
import com.hireflow.matching.EmbeddingProvider;
import com.hireflow.matching.MatchResult;
import com.hireflow.rediscovery.RediscoveryService;

@Service
public class JobService {

    private final JobRepository jobRepository;
    private final EmbeddingProvider embeddingProvider;
    private final AuditService auditService;
    private final RediscoveryService rediscoveryService;

    public JobService(
            JobRepository jobRepository,
            EmbeddingProvider embeddingProvider,
            AuditService auditService,
            @Lazy RediscoveryService rediscoveryService) {
        this.jobRepository = jobRepository;
        this.embeddingProvider = embeddingProvider;
        this.auditService = auditService;
        this.rediscoveryService = rediscoveryService;
    }

    @Transactional(readOnly = true)
    public List<JobResponse> list() {
        Long tenantId = TenantContext.requireTenantId();
        return jobRepository.findByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .map(JobResponse::from)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public JobResponse get(Long id) {
        return JobResponse.from(requireJob(id));
    }

    @Transactional
    public JobResponse create(JobRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        Job job = new Job();
        job.setTenantId(tenantId);
        apply(job, request);
        job.setEmbedding(embeddingProvider.embed(embeddingText(job)));
        Job saved = jobRepository.save(job);
        auditService.log("CREATE", "Job", saved.getId(), saved.getTitle());
        List<MatchResult> rediscovery = rediscoveryService.findPastMatches(tenantId, saved, 20);
        return JobResponse.from(saved, rediscovery);
    }

    @Transactional
    public JobResponse update(Long id, JobRequest request) {
        Job job = requireJob(id);
        apply(job, request);
        job.setUpdatedAt(Instant.now());
        job.setEmbedding(embeddingProvider.embed(embeddingText(job)));
        Job saved = jobRepository.save(job);
        auditService.log("UPDATE", "Job", saved.getId(), saved.getTitle());
        return JobResponse.from(saved);
    }

    @Transactional
    public void delete(Long id) {
        Job job = requireJob(id);
        jobRepository.delete(job);
        auditService.log("DELETE", "Job", id, job.getTitle());
    }

    public Job requireJob(Long id) {
        Long tenantId = TenantContext.requireTenantId();
        return jobRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> ApiException.notFound("Job not found: " + id));
    }

    private void apply(Job job, JobRequest request) {
        job.setTitle(request.title());
        job.setSkills(request.skills() == null ? List.of() : request.skills());
        job.setMinExperienceYears(request.minExperienceYears());
        job.setLocation(request.location());
        job.setDescription(request.description());
        job.setStatus(request.status());
    }

    private String embeddingText(Job job) {
        return job.getTitle() + " " + String.join(" ", job.getSkills()) + " " +
                (job.getDescription() == null ? "" : job.getDescription());
    }
}
