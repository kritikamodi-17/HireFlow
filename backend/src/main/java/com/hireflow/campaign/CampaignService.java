package com.hireflow.campaign;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.common.ApiException;
import com.hireflow.common.AuditService;
import com.hireflow.common.TenantContext;
import com.hireflow.event.outbox.OutboxService;
import com.hireflow.job.JobService;

@Service
public class CampaignService {

    private final CampaignRepository campaignRepository;
    private final CampaignCandidateRepository campaignCandidateRepository;
    private final CandidateRepository candidateRepository;
    private final JobService jobService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public CampaignService(
            CampaignRepository campaignRepository,
            CampaignCandidateRepository campaignCandidateRepository,
            CandidateRepository candidateRepository,
            JobService jobService,
            OutboxService outboxService,
            AuditService auditService,
            ObjectMapper objectMapper) {
        this.campaignRepository = campaignRepository;
        this.campaignCandidateRepository = campaignCandidateRepository;
        this.candidateRepository = candidateRepository;
        this.jobService = jobService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public CampaignResponse create(CampaignRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        jobService.requireJob(request.jobId());
        var candidates = candidateRepository.findByTenantIdAndIdIn(tenantId, request.candidateIds());
        if (candidates.size() != request.candidateIds().size()) {
            throw ApiException.badRequest("One or more candidates not found in tenant");
        }

        Campaign campaign = new Campaign();
        campaign.setTenantId(tenantId);
        campaign.setJobId(request.jobId());
        campaign.setChannel(request.channel());
        campaign.setTemplate(request.template());
        campaign.setFollowUpHours(request.followUpHours());
        Campaign saved = campaignRepository.save(campaign);

        Instant now = Instant.now();
        for (Long candidateId : request.candidateIds()) {
            CampaignCandidate cc = new CampaignCandidate();
            cc.setCampaignId(saved.getId());
            cc.setCandidateId(candidateId);
            cc.setTenantId(tenantId);
            cc.setFollowUpDue(now.plus(request.followUpHours(), ChronoUnit.HOURS));
            campaignCandidateRepository.save(cc);
            enqueueMessage(saved, candidateId, false);
        }

        auditService.log("CREATE", "Campaign", saved.getId(),
                "job=" + saved.getJobId() + " candidates=" + request.candidateIds().size());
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
            enqueueMessage(campaign, cc.getCandidateId(), true);
            cc.setFollowUpDue(Instant.now().plus(campaign.getFollowUpHours(), ChronoUnit.HOURS));
            campaignCandidateRepository.save(cc);
            sent++;
        }
        return sent;
    }

    private void enqueueMessage(Campaign campaign, Long candidateId, boolean followUp) {
        try {
            String body = followUp
                    ? "[Follow-up] " + campaign.getTemplate()
                    : campaign.getTemplate();
            String payload = objectMapper.writeValueAsString(Map.of(
                    "tenantId", campaign.getTenantId(),
                    "campaignId", campaign.getId(),
                    "candidateId", candidateId,
                    "channel", campaign.getChannel().name(),
                    "subject", "HireFlow outreach",
                    "body", body,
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
