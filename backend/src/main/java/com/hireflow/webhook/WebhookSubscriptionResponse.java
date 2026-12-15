package com.hireflow.webhook;

import java.time.Instant;
import java.util.List;

public record WebhookSubscriptionResponse(
        Long id,
        String url,
        List<String> events,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {
    public static WebhookSubscriptionResponse from(WebhookSubscription sub) {
        return new WebhookSubscriptionResponse(
                sub.getId(),
                sub.getUrl(),
                sub.getEvents(),
                sub.isActive(),
                sub.getCreatedAt(),
                sub.getUpdatedAt());
    }
}
