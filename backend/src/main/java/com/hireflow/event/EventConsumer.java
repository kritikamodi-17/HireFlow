package com.hireflow.event;

@FunctionalInterface
public interface EventConsumer {
    void consume(String topic, String eventId, String payload);
}
