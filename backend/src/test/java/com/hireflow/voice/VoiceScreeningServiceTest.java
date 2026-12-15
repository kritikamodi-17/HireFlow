package com.hireflow.voice;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.hireflow.candidate.Candidate;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.common.TenantContext;
import com.hireflow.job.Job;
import com.hireflow.job.JobRepository;
import com.hireflow.notification.NotificationService;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationRepository;

@ExtendWith(MockitoExtension.class)
class VoiceScreeningServiceTest {

    @Mock ApplicationRepository applicationRepository;
    @Mock CandidateRepository candidateRepository;
    @Mock JobRepository jobRepository;
    @Mock NotificationService notificationService;

    private VoiceScreeningService service;

    @BeforeEach
    void setUp() {
        service = new VoiceScreeningService(
                applicationRepository, candidateRepository, jobRepository, notificationService);
        TenantContext.setTenantId(1L);
        TenantContext.setUserId(10L);
        TenantContext.setRole("RECRUITER");
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void screenProducesTranscriptAndScore() {
        Application app = new Application();
        app.setId(5L);
        app.setTenantId(1L);
        app.setJobId(2L);
        app.setCandidateId(3L);

        Job job = new Job();
        job.setId(2L);
        job.setTenantId(1L);
        job.setTitle("Java Engineer");
        job.setSkills(List.of("Java", "Spring Boot", "Kafka"));
        job.setMinExperienceYears(2);

        Candidate candidate = new Candidate();
        candidate.setId(3L);
        candidate.setTenantId(1L);
        candidate.setName("Pat Voice");
        candidate.setSkills(List.of("Java", "Spring Boot", "Kafka"));
        candidate.setYearsExperience(6);
        candidate.setResumeText("Java Spring Boot Kafka");

        when(applicationRepository.findByIdAndTenantId(5L, 1L)).thenReturn(Optional.of(app));
        when(candidateRepository.findByIdAndTenantId(3L, 1L)).thenReturn(Optional.of(candidate));
        when(jobRepository.findByIdAndTenantId(2L, 1L)).thenReturn(Optional.of(job));
        when(applicationRepository.save(any(Application.class))).thenAnswer(inv -> inv.getArgument(0));

        VoiceScreeningResult result = service.screen(5L);

        assertTrue(result.voiceScore() >= 50);
        assertTrue(result.voiceTranscript().contains("Q1:"));
        assertTrue(result.voiceTranscript().contains("A5:"));
        assertFalse(result.voiceCompletedAt() == null);
        verify(notificationService).emit(eq(1L), eq("voice.completed"), anyMap());
    }
}
