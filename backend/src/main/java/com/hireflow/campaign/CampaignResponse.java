package com.hireflow.campaign;

import java.time.Instant;
import java.util.List;

import com.hireflow.messaging.MessageChannel;

public record CampaignResponse(
        Long id,
        Long jobId,
        MessageChannel channel,
        String template,
        int followUpHours,
        String status,
        List<Long> candidateIds,
        Instant createdAt
) {}
