package com.hireflow.matching;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.hireflow.candidate.Candidate;
import com.hireflow.job.Job;
import com.hireflow.job.JobStatus;

class MatchingServiceTest {

    private MatchingService matchingService;
    private HashingVectorizerEmbeddingProvider embeddingProvider;

    @BeforeEach
    void setUp() {
        embeddingProvider = new HashingVectorizerEmbeddingProvider();
        matchingService = new MatchingService(null, null, embeddingProvider);
    }

    @Test
    void scoresHighWhenSkillsAndExperienceAlign() {
        Job job = job(List.of("Java", "Spring Boot", "Kafka"), 3);
        Candidate candidate = candidate(List.of("Java", "Spring Boot", "Kafka", "Redis"), 5);
        MatchResult result = matchingService.score(job, candidate);
        assertTrue(result.score() >= 70, "expected high score, got " + result.score());
        assertTrue(result.explanation().contains("3/3 skills match"));
        assertTrue(result.explanation().contains("5 yrs exp"));
    }

    @Test
    void scoresLowerWhenSkillsMissing() {
        Job job = job(List.of("Java", "Spring Boot", "Kafka", "Redis", "AWS"), 5);
        Candidate candidate = candidate(List.of("React", "CSS"), 1);
        MatchResult result = matchingService.score(job, candidate);
        assertTrue(result.score() < 50, "expected low score, got " + result.score());
        assertEquals("0/5 skills match, 1 yrs exp (below 5 yr req)", result.explanation());
    }

    private Job job(List<String> skills, int minYears) {
        Job job = new Job();
        job.setTitle("Engineer");
        job.setSkills(skills);
        job.setMinExperienceYears(minYears);
        job.setDescription(String.join(" ", skills));
        job.setStatus(JobStatus.OPEN);
        job.setEmbedding(embeddingProvider.embed(job.getTitle() + " " + job.getDescription()));
        return job;
    }

    private Candidate candidate(List<String> skills, int years) {
        Candidate c = new Candidate();
        c.setName("Test Candidate");
        c.setEmail("test@example.com");
        c.setSkills(skills);
        c.setYearsExperience(years);
        c.setResumeText(String.join(" ", skills) + " experience");
        c.setEmbedding(embeddingProvider.embed(c.getResumeText()));
        return c;
    }
}
