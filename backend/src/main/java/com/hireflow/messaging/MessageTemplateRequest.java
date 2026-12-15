package com.hireflow.messaging;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record MessageTemplateRequest(
        @NotNull MessageChannel channel,
        @NotBlank String name,
        @NotBlank String body
) {}
