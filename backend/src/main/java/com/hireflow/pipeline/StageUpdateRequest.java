package com.hireflow.pipeline;

import jakarta.validation.constraints.NotNull;

public record StageUpdateRequest(@NotNull ApplicationStage stage) {}
