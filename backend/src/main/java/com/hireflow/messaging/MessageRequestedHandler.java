package com.hireflow.messaging;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.campaign.CampaignCandidateRepository;
import com.hireflow.config.RateLimiter;
import com.hireflow.event.embedded.EmbeddedEventBus;
import com.hireflow.event.outbox.IdempotentConsumer;
import com.hireflow.event.outbox.OutboxService;

@Component
public class MessageRequestedHandler {

    private final ObjectMapper objectMapper;
    private final MockMessageProvider messageProvider;
    private final RateLimiter rateLimiter;
    private final IdempotentConsumer idempotentConsumer;
    private final OutboxService outboxService;
    private final CampaignCandidateRepository campaignCandidateRepository;
    private final EmbeddedEventBus embeddedEventBus;

    public MessageRequestedHandler(
            ObjectMapper objectMapper,
            MockMessageProvider messageProvider,
            RateLimiter rateLimiter,
            IdempotentConsumer idempotentConsumer,
            OutboxService outboxService,
            CampaignCandidateRepository campaignCandidateRepository,
            @org.springframework.beans.factory.annotation.Autowired(required = false) EmbeddedEventBus embeddedEventBus) {
        this.objectMapper = objectMapper;
        this.messageProvider = messageProvider;
        this.rateLimiter = rateLimiter;
        this.idempotentConsumer = idempotentConsumer;
        this.outboxService = outboxService;
        this.campaignCandidateRepository = campaignCandidateRepository;
        this.embeddedEventBus = embeddedEventBus;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void subscribe() {
        if (embeddedEventBus != null) {
            embeddedEventBus.subscribe("message-requested", this::handle);
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void handle(String topic, String eventId, String payload) {
        idempotentConsumer.tryProcess(eventId, topic, () -> process(payload));
    }

    private void process(String payload) {
        try {
            Map<String, Object> data = objectMapper.readValue(payload, new TypeReference<>() {});
            Long tenantId = ((Number) data.get("tenantId")).longValue();
            Long candidateId = ((Number) data.get("candidateId")).longValue();
            Long campaignId = ((Number) data.get("campaignId")).longValue();
            MessageChannel channel = MessageChannel.valueOf((String) data.get("channel"));
            String subject = (String) data.getOrDefault("subject", "HireFlow");
            String body = (String) data.get("body");

            if (!rateLimiter.tryAcquire(candidateId)) {
                return;
            }

            MessageLog log = messageProvider.send(tenantId, candidateId, campaignId, channel, subject, body);
            campaignCandidateRepository.findByCampaignId(campaignId).stream()
                    .filter(cc -> cc.getCandidateId().equals(candidateId))
                    .findFirst()
                    .ifPresent(cc -> {
                        cc.setLastSentAt(Instant.now());
                        campaignCandidateRepository.save(cc);
                    });

            String sentPayload = objectMapper.writeValueAsString(Map.of(
                    "messageLogId", log.getId(),
                    "tenantId", tenantId,
                    "candidateId", candidateId,
                    "campaignId", campaignId,
                    "channel", channel.name(),
                    "sentAt", Instant.now().toString()));
            outboxService.enqueue(UUID.randomUUID().toString(), tenantId, "message-sent", sentPayload);
        } catch (Exception e) {
            throw new IllegalStateException("Failed handling message-requested", e);
        }
    }
}
