package com.hireflow.rediscovery;

import java.util.List;

import com.hireflow.messaging.MessageChannel;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

public record ReengageRequest(
        @NotEmpty List<Long> candidateIds,
        @NotNull MessageChannel channel,
        String template,
        Long templateId
) {}
