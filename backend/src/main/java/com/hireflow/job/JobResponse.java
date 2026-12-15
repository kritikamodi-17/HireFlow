package com.hireflow.job;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.hireflow.matching.MatchResult;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record JobResponse(
        Long id,
        String title,
        List<String> skills,
        int minExperienceYears,
        String location,
        String description,
        JobStatus status,
        Instant createdAt,
        Instant updatedAt,
        List<MatchResult> rediscovery
) {
    public static JobResponse from(Job job) {
        return from(job, null);
    }

    public static JobResponse from(Job job, List<MatchResult> rediscovery) {
        return new JobResponse(
                job.getId(),
                job.getTitle(),
                job.getSkills(),
                job.getMinExperienceYears(),
                job.getLocation(),
                job.getDescription(),
                job.getStatus(),
                job.getCreatedAt(),
                job.getUpdatedAt(),
                rediscovery);
    }
}
