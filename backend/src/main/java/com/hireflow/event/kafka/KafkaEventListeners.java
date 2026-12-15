package com.hireflow.event.kafka;

import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import com.hireflow.messaging.MessageRequestedHandler;

/**
 * Kafka consumers for the {@code docker} profile. Delegates to the same handlers used by
 * {@link com.hireflow.event.embedded.EmbeddedEventBus} so behavior stays identical across modes.
 * Idempotency is enforced inside handlers via {@code processed_events}; retries/DLT come from
 * {@link KafkaConfig}'s {@code DefaultErrorHandler}.
 */
@Component
@ConditionalOnProperty(name = "hireflow.events.mode", havingValue = "kafka")
public class KafkaEventListeners {

    private static final Logger log = LoggerFactory.getLogger(KafkaEventListeners.class);

    private final MessageRequestedHandler messageRequestedHandler;

    public KafkaEventListeners(MessageRequestedHandler messageRequestedHandler) {
        this.messageRequestedHandler = messageRequestedHandler;
    }

    @KafkaListener(topics = "message-requested", groupId = "hireflow")
    public void onMessageRequested(ConsumerRecord<String, String> record) {
        String eventId = record.key() != null ? record.key() : record.topic() + "-" + record.offset();
        log.debug("Kafka consume topic={} eventId={}", record.topic(), eventId);
        messageRequestedHandler.handle(record.topic(), eventId, record.value());
    }
}
