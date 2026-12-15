package com.hireflow.event.outbox;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OutboxService {

    private final OutboxEventRepository repository;

    public OutboxService(OutboxEventRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public void enqueue(String eventId, Long tenantId, String topic, String payload) {
        OutboxEvent event = new OutboxEvent();
        event.setEventId(eventId);
        event.setTenantId(tenantId);
        event.setTopic(topic);
        event.setPayload(payload);
        repository.save(event);
    }
}
