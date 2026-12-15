package com.hireflow.notification;

import java.time.Instant;

import com.fasterxml.jackson.databind.JsonNode;

public record NotificationResponse(
        Long id,
        String eventType,
        JsonNode payload,
        Instant createdAt
) {}
