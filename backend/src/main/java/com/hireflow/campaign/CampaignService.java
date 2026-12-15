package com.hireflow.campaign;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.candidate.Candidate;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.common.ApiException;
import com.hireflow.common.AuditService;
import com.hireflow.common.TenantContext;
import com.hireflow.event.outbox.OutboxService;
import com.hireflow.job.Job;
import com.hireflow.job.JobService;
import com.hireflow.messaging.MessageTemplate;
import com.hireflow.messaging.MessageTemplateRepository;
import com.hireflow.messaging.TemplateRenderer;
import com.hireflow.tenant.Tenant;
import com.hireflow.tenant.TenantRepository;

@Service
public class CampaignService {

    private final CampaignRepository campaignRepository;
    private final CampaignCandidateRepository campaignCandidateRepository;
    private final CandidateRepository candidateRepository;
    private final JobService jobService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final MessageTemplateRepository messageTemplateRepository;
    private final TemplateRenderer templateRenderer;
    private final TenantRepository tenantRepository;

    public CampaignService(
            CampaignRepository campaignRepository,
            CampaignCandidateRepository campaignCandidateRepository,
            CandidateRepository candidateRepository,
            JobService jobService,
            OutboxService outboxService,
            AuditService auditService,
            ObjectMapper objectMapper,
            MessageTemplateRepository messageTemplateRepository,
            TemplateRenderer templateRenderer,
            TenantRepository tenantRepository) {
        this.campaignRepository = campaignRepository;
        this.campaignCandidateRepository = campaignCandidateRepository;
        this.candidateRepository = candidateRepository;
        this.jobService = jobService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.messageTemplateRepository = messageTemplateRepository;
        this.templateRenderer = templateRenderer;
        this.tenantRepository = tenantRepository;
    }

    @Transactional
    public CampaignResponse create(CampaignRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        Job job = jobService.requireJob(request.jobId());
        var candidates = candidateRepository.findByTenantIdAndIdIn(tenantId, request.candidateIds());
        if (candidates.size() != request.candidateIds().size()) {
            throw ApiException.badRequest("One or more candidates not found in tenant");
        }

        String rawTemplate = resolveTemplateBody(tenantId, request);

        Campaign campaign = new Campaign();
        campaign.setTenantId(tenantId);
        campaign.setJobId(request.jobId());
        campaign.setChannel(request.channel());
        campaign.setTemplate(rawTemplate);
        campaign.setFollowUpHours(request.followUpHours() > 0 ? request.followUpHours() : 24);
        Campaign saved = campaignRepository.save(campaign);

        Instant now = Instant.now();
        Map<Long, Candidate> byId = candidates.stream()
                .collect(java.util.stream.Collectors.toMap(Candidate::getId, c -> c));
        Tenant tenant = tenantRepository.findById(tenantId).orElse(null);
        String company = tenant != null ? tenant.getName() : "HireFlow";

        for (Long candidateId : request.candidateIds()) {
            CampaignCandidate cc = new CampaignCandidate();
            cc.setCampaignId(saved.getId());
            cc.setCandidateId(candidateId);
            cc.setTenantId(tenantId);
            cc.setFollowUpDue(now.plus(saved.getFollowUpHours(), ChronoUnit.HOURS));
            campaignCandidateRepository.save(cc);
            Candidate candidate = byId.get(candidateId);
            String body = renderForCandidate(rawTemplate, candidate, job, company);
            enqueueMessage(saved, candidateId, body, false);
        }

        auditService.log("CREATE", "Campaign", saved.getId(),
                "job=" + saved.getJobId() + " channel=" + saved.getChannel()
                        + " candidates=" + request.candidateIds().size());
        return toResponse(saved, request.candidateIds());
    }

    @Transactional
    public int runFollowUps() {
        List<CampaignCandidate> due = campaignCandidateRepository.findDueFollowUps(Instant.now());
        int sent = 0;
        for (CampaignCandidate cc : due) {
            Campaign campaign = campaignRepository.findById(cc.getCampaignId()).orElse(null);
            if (campaign == null || !"ACTIVE".equals(campaign.getStatus())) {
                continue;
            }
            enqueueMessage(campaign, cc.getCandidateId(), campaign.getTemplate(), true);
            cc.setFollowUpDue(Instant.now().plus(campaign.getFollowUpHours(), ChronoUnit.HOURS));
            campaignCandidateRepository.save(cc);
            sent++;
        }
        return sent;
    }

    private String resolveTemplateBody(Long tenantId, CampaignRequest request) {
        if (request.templateId() != null) {
            MessageTemplate template = messageTemplateRepository.findByIdAndTenantId(request.templateId(), tenantId)
                    .orElseThrow(() -> ApiException.notFound("Template not found: " + request.templateId()));
            if (template.getChannel() != request.channel()) {
                throw ApiException.badRequest("Template channel does not match campaign channel");
            }
            return template.getBody();
        }
        if (request.template() == null || request.template().isBlank()) {
            throw ApiException.badRequest("Either template or templateId is required");
        }
        return request.template();
    }

    private String renderForCandidate(String template, Candidate candidate, Job job, String company) {
        Map<String, String> vars = new HashMap<>();
        String fullName = candidate != null && candidate.getName() != null ? candidate.getName() : "";
        String firstName = fullName;
        if (fullName.contains(" ")) {
            firstName = fullName.substring(0, fullName.indexOf(' '));
        }
        vars.put("firstName", firstName);
        vars.put("fullName", fullName);
        vars.put("jobTitle", job.getTitle() == null ? "" : job.getTitle());
        vars.put("company", company);
        vars.put("location", job.getLocation() == null ? "" : job.getLocation());
        vars.put("email", candidate != null && candidate.getEmail() != null ? candidate.getEmail() : "");
        return templateRenderer.render(template, vars);
    }

    private void enqueueMessage(Campaign campaign, Long candidateId, String body, boolean followUp) {
        try {
            String outbound = followUp ? "[Follow-up] " + body : body;
            String payload = objectMapper.writeValueAsString(Map.of(
                    "tenantId", campaign.getTenantId(),
                    "campaignId", campaign.getId(),
                    "candidateId", candidateId,
                    "channel", campaign.getChannel().name(),
                    "subject", "HireFlow outreach",
                    "body", outbound,
                    "followUp", followUp));
            outboxService.enqueue(UUID.randomUUID().toString(), campaign.getTenantId(), "message-requested", payload);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to enqueue message-requested", e);
        }
    }

    private CampaignResponse toResponse(Campaign campaign, List<Long> candidateIds) {
        return new CampaignResponse(
                campaign.getId(),
                campaign.getJobId(),
                campaign.getChannel(),
                campaign.getTemplate(),
                campaign.getFollowUpHours(),
                campaign.getStatus(),
                candidateIds,
                campaign.getCreatedAt());
    }
}
