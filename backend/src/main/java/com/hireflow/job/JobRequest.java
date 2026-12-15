package com.hireflow.job;

import java.util.List;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record JobRequest(
        @NotBlank String title,
        List<String> skills,
        @Min(0) int minExperienceYears,
        String location,
        String description,
        @NotNull JobStatus status
) {}
