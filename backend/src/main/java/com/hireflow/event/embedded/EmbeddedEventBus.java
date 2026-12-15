package com.hireflow.event.embedded;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import com.hireflow.event.EventConsumer;
import com.hireflow.event.EventPublisher;

/**
 * In-memory topic bus used by the {@code embedded} profile to mirror Kafka topics.
 */
@Component
@ConditionalOnProperty(name = "hireflow.events.mode", havingValue = "embedded", matchIfMissing = true)
public class EmbeddedEventBus implements EventPublisher {

    private static final Logger log = LoggerFactory.getLogger(EmbeddedEventBus.class);

    private final Map<String, List<EventConsumer>> subscribers = new ConcurrentHashMap<>();

    public void subscribe(String topic, EventConsumer consumer) {
        subscribers.computeIfAbsent(topic, t -> new CopyOnWriteArrayList<>()).add(consumer);
    }

    @Override
    public void publish(String topic, String eventId, String payload) {
        log.debug("Embedded publish topic={} eventId={}", topic, eventId);
        List<EventConsumer> consumers = subscribers.getOrDefault(topic, List.of());
        for (EventConsumer consumer : consumers) {
            try {
                consumer.consume(topic, eventId, payload);
            } catch (Exception ex) {
                log.warn("Embedded consumer failed for {}: {}", topic, ex.getMessage());
            }
        }
    }
}
