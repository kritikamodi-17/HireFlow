package com.hireflow.scheduling;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.common.ApiException;
import com.hireflow.job.JobRepository;
import com.hireflow.notification.NotificationService;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationRepository;
import com.hireflow.pipeline.ApplicationStage;
import com.hireflow.tenant.Tenant;
import com.hireflow.tenant.TenantRepository;

@Service
public class SchedulingService {

    private final TenantRepository tenantRepository;
    private final JobRepository jobRepository;
    private final InterviewSlotRepository slotRepository;
    private final InterviewReminderRepository reminderRepository;
    private final ApplicationRepository applicationRepository;
    private final NotificationService notificationService;

    public SchedulingService(
            TenantRepository tenantRepository,
            JobRepository jobRepository,
            InterviewSlotRepository slotRepository,
            InterviewReminderRepository reminderRepository,
            ApplicationRepository applicationRepository,
            NotificationService notificationService) {
        this.tenantRepository = tenantRepository;
        this.jobRepository = jobRepository;
        this.slotRepository = slotRepository;
        this.reminderRepository = reminderRepository;
        this.applicationRepository = applicationRepository;
        this.notificationService = notificationService;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> freeSlots(String tenantSlug, Long jobId) {
        Tenant tenant = requireTenant(tenantSlug);
        jobRepository.findByIdAndTenantId(jobId, tenant.getId())
                .orElseThrow(() -> ApiException.notFound("Job not found"));
        return slotRepository.findByTenantIdAndJobIdAndBookedByAppIsNullOrderByStartsAtAsc(tenant.getId(), jobId)
                .stream()
                .map(s -> Map.<String, Object>of(
                        "id", s.getId(),
                        "startsAt", s.getStartsAt().toString(),
                        "endsAt", s.getEndsAt().toString()))
                .toList();
    }

    @Transactional
    public Map<String, Object> book(String tenantSlug, Long jobId, Long slotId, Long applicationId) {
        Tenant tenant = requireTenant(tenantSlug);
        Application app = applicationRepository.findByIdAndTenantId(applicationId, tenant.getId())
                .orElseThrow(() -> ApiException.notFound("Application not found"));
        if (!app.getJobId().equals(jobId)) {
            throw ApiException.badRequest("Application does not belong to this job");
        }
        InterviewSlot slot = slotRepository.findByIdAndTenantId(slotId, tenant.getId())
                .orElseThrow(() -> ApiException.notFound("Slot not found"));
        if (slot.getBookedByApp() != null) {
            throw ApiException.conflict("Slot already booked");
        }
        try {
            slot.setBookedByApp(applicationId);
            slotRepository.saveAndFlush(slot);
        } catch (ObjectOptimisticLockingFailureException | DataIntegrityViolationException ex) {
            throw ApiException.conflict("Slot already booked");
        }

        InterviewReminder reminder = new InterviewReminder();
        reminder.setTenantId(tenant.getId());
        reminder.setSlotId(slot.getId());
        reminder.setRemindAt(slot.getStartsAt().minus(24, ChronoUnit.HOURS));
        reminder.setSent(false);
        reminderRepository.save(reminder);

        app.setStage(ApplicationStage.INTERVIEW);
        applicationRepository.save(app);

        notificationService.emit(tenant.getId(), "interview.booked", Map.of(
                "slotId", slot.getId(),
                "applicationId", applicationId,
                "jobId", jobId,
                "startsAt", slot.getStartsAt().toString()));

        return Map.of(
                "slotId", slot.getId(),
                "applicationId", applicationId,
                "startsAt", slot.getStartsAt().toString(),
                "reminderId", reminder.getId());
    }

    @Transactional
    public InterviewSlot createSlot(Long tenantId, Long jobId, Instant startsAt, Instant endsAt) {
        InterviewSlot slot = new InterviewSlot();
        slot.setTenantId(tenantId);
        slot.setJobId(jobId);
        slot.setStartsAt(startsAt);
        slot.setEndsAt(endsAt);
        return slotRepository.save(slot);
    }

    private Tenant requireTenant(String slug) {
        return tenantRepository.findBySlug(slug)
                .orElseThrow(() -> ApiException.notFound("Tenant not found"));
    }
}
