package com.hireflow.event.outbox;

import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.hireflow.event.EventPublisher;

@Component
public class OutboxPublisher {

    private static final Logger log = LoggerFactory.getLogger(OutboxPublisher.class);

    private final OutboxEventRepository repository;
    private final EventPublisher eventPublisher;
    private final TransactionTemplate requiresNew;

    public OutboxPublisher(
            OutboxEventRepository repository,
            EventPublisher eventPublisher,
            PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.eventPublisher = eventPublisher;
        this.requiresNew = new TransactionTemplate(transactionManager);
        this.requiresNew.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
    }

    @Scheduled(fixedDelayString = "${hireflow.outbox.poll-ms:2000}")
    public void publishPending() {
        List<OutboxEvent> pending = repository.findUnpublished();
        for (OutboxEvent event : pending) {
            try {
                requiresNew.executeWithoutResult(status -> publishOne(event.getId()));
            } catch (Exception ex) {
                log.warn("Failed to publish outbox event {}: {}", event.getEventId(), ex.getMessage());
            }
        }
    }

    private void publishOne(Long outboxId) {
        OutboxEvent event = repository.findById(outboxId).orElse(null);
        if (event == null || event.getPublishedAt() != null) {
            return;
        }
        eventPublisher.publish(event.getTopic(), event.getEventId(), event.getPayload());
        event.setPublishedAt(Instant.now());
        repository.save(event);
    }
}
