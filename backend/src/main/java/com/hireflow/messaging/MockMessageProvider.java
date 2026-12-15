package com.hireflow.messaging;

import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.campaign.CampaignCandidate;
import com.hireflow.campaign.CampaignCandidateRepository;
import com.hireflow.notification.NotificationService;

/**
 * Mock SMS/Email/WhatsApp provider — NEVER calls paid APIs. Persists messages to MessageLog.
 */
@Component
public class MockMessageProvider {

    private static final Logger log = LoggerFactory.getLogger(MockMessageProvider.class);

    private final MessageLogRepository repository;
    private final CampaignCandidateRepository campaignCandidateRepository;
    private final NotificationService notificationService;

    public MockMessageProvider(
            MessageLogRepository repository,
            CampaignCandidateRepository campaignCandidateRepository,
            NotificationService notificationService) {
        this.repository = repository;
        this.campaignCandidateRepository = campaignCandidateRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public MessageLog send(
            Long tenantId,
            Long candidateId,
            Long campaignId,
            MessageChannel channel,
            String subject,
            String body) {
        MessageLog entry = new MessageLog();
        entry.setTenantId(tenantId);
        entry.setCandidateId(candidateId);
        entry.setCampaignId(campaignId);
        entry.setChannel(channel);
        entry.setDirection("OUTBOUND");
        entry.setSubject(subject);
        entry.setBody(body);
        entry.setStatus("SENT");
        MessageLog saved = repository.save(entry);
        log.info("Mock {} sent to candidate {} (tenant {}): {}", channel, candidateId, tenantId,
                body.length() > 80 ? body.substring(0, 80) + "..." : body);
        return saved;
    }

    @Transactional
    public MessageLog receiveReply(
            Long tenantId,
            Long candidateId,
            Long campaignId,
            MessageChannel channel,
            String body) {
        MessageLog entry = new MessageLog();
        entry.setTenantId(tenantId);
        entry.setCandidateId(candidateId);
        entry.setCampaignId(campaignId);
        entry.setChannel(channel);
        entry.setDirection("INBOUND");
        entry.setSubject("Reply");
        entry.setBody(body);
        entry.setStatus("RECEIVED");
        MessageLog saved = repository.save(entry);

        if (campaignId != null) {
            campaignCandidateRepository.findByCampaignId(campaignId).stream()
                    .filter(cc -> cc.getCandidateId().equals(candidateId))
                    .findFirst()
                    .ifPresent(cc -> {
                        cc.setReplied(true);
                        campaignCandidateRepository.save(cc);
                    });
        } else {
            for (CampaignCandidate cc : campaignCandidateRepository.findByTenantIdAndCandidateId(tenantId, candidateId)) {
                cc.setReplied(true);
                campaignCandidateRepository.save(cc);
            }
        }

        notificationService.emit(tenantId, "message.replied", Map.of(
                "messageLogId", saved.getId(),
                "candidateId", candidateId,
                "channel", channel.name(),
                "campaignId", campaignId == null ? 0 : campaignId));

        log.info("Mock {} reply from candidate {} (tenant {})", channel, candidateId, tenantId);
        return saved;
    }
}
