package com.hireflow.event;

public interface EventPublisher {
    void publish(String topic, String eventId, String payload);
}
