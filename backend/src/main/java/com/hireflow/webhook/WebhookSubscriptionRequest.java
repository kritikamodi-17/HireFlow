package com.hireflow.webhook;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

public record WebhookSubscriptionRequest(
        @NotBlank String url,
        @NotBlank String secret,
        @NotEmpty List<String> events,
        Boolean active
) {}
