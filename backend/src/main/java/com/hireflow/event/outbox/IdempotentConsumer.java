package com.hireflow.event.outbox;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Ensures event handlers process each event_id at most once via processed_events unique key.
 */
@Component
public class IdempotentConsumer {

    private final ProcessedEventRepository repository;

    public IdempotentConsumer(ProcessedEventRepository repository) {
        this.repository = repository;
    }

    /**
     * REQUIRES_NEW so a duplicate-key race (caught below) cannot mark an outer outbox
     * transaction rollback-only.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW,
            noRollbackFor = DataIntegrityViolationException.class)
    public boolean tryProcess(String eventId, String topic, Runnable handler) {
        if (repository.existsByEventId(eventId)) {
            return false;
        }
        try {
            ProcessedEvent processed = new ProcessedEvent();
            processed.setEventId(eventId);
            processed.setTopic(topic);
            repository.saveAndFlush(processed);
        } catch (DataIntegrityViolationException ex) {
            return false;
        }
        handler.run();
        return true;
    }

    public boolean alreadyProcessed(String eventId) {
        return repository.existsByEventId(eventId);
    }
}
