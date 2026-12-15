package com.hireflow.messaging;

import java.time.Instant;

public record MessageTemplateResponse(
        Long id,
        MessageChannel channel,
        String name,
        String body,
        Instant createdAt
) {
    public static MessageTemplateResponse from(MessageTemplate template) {
        return new MessageTemplateResponse(
                template.getId(),
                template.getChannel(),
                template.getName(),
                template.getBody(),
                template.getCreatedAt());
    }
}
