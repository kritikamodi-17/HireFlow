package com.hireflow.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Mock SMS/Email provider — NEVER calls paid APIs. Persists messages to MessageLog.
 */
@Component
public class MockMessageProvider {

    private static final Logger log = LoggerFactory.getLogger(MockMessageProvider.class);

    private final MessageLogRepository repository;

    public MockMessageProvider(MessageLogRepository repository) {
        this.repository = repository;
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
}
