package com.hireflow.event.outbox;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class IdempotentConsumerTest {

    @Autowired
    private IdempotentConsumer idempotentConsumer;

    @Test
    void processesOnlyOnce() {
        AtomicInteger counter = new AtomicInteger();
        String eventId = "evt-idempotent-" + System.nanoTime();
        assertTrue(idempotentConsumer.tryProcess(eventId, "message-requested", counter::incrementAndGet));
        assertFalse(idempotentConsumer.tryProcess(eventId, "message-requested", counter::incrementAndGet));
        assertEquals(1, counter.get());
        assertTrue(idempotentConsumer.alreadyProcessed(eventId));
    }
}
