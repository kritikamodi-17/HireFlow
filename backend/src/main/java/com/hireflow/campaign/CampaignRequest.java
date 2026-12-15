package com.hireflow.campaign;

import java.util.List;

import com.hireflow.messaging.MessageChannel;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

public record CampaignRequest(
        @NotNull Long jobId,
        @NotEmpty List<Long> candidateIds,
        @NotNull MessageChannel channel,
        String template,
        Long templateId,
        @Min(1) int followUpHours
) {}
