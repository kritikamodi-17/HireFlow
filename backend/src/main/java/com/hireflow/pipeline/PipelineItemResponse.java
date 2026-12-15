package com.hireflow.pipeline;

import java.time.Instant;

public record PipelineItemResponse(
        Long applicationId,
        Long candidateId,
        String candidateName,
        String candidateEmail,
        ApplicationStage stage,
        Instant updatedAt
) {}
