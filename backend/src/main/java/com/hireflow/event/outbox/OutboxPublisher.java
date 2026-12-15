package com.hireflow.event.outbox;

import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.event.EventPublisher;

@Component
public class OutboxPublisher {

    private static final Logger log = LoggerFactory.getLogger(OutboxPublisher.class);

    private final OutboxEventRepository repository;
    private final EventPublisher eventPublisher;

    public OutboxPublisher(OutboxEventRepository repository, EventPublisher eventPublisher) {
        this.repository = repository;
        this.eventPublisher = eventPublisher;
    }

    @Scheduled(fixedDelayString = "${hireflow.outbox.poll-ms:2000}")
    @Transactional
    public void publishPending() {
        List<OutboxEvent> pending = repository.findUnpublished();
        for (OutboxEvent event : pending) {
            try {
                eventPublisher.publish(event.getTopic(), event.getEventId(), event.getPayload());
                event.setPublishedAt(Instant.now());
                repository.save(event);
            } catch (Exception ex) {
                log.warn("Failed to publish outbox event {}: {}", event.getEventId(), ex.getMessage());
            }
        }
    }
}
