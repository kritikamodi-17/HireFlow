package com.hireflow.job;

import java.time.Instant;
import java.util.List;

public record JobResponse(
        Long id,
        String title,
        List<String> skills,
        int minExperienceYears,
        String location,
        String description,
        JobStatus status,
        Instant createdAt,
        Instant updatedAt
) {
    public static JobResponse from(Job job) {
        return new JobResponse(
                job.getId(),
                job.getTitle(),
                job.getSkills(),
                job.getMinExperienceYears(),
                job.getLocation(),
                job.getDescription(),
                job.getStatus(),
                job.getCreatedAt(),
                job.getUpdatedAt());
    }
}
