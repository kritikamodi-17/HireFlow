package com.hireflow.scheduling;

import java.util.List;
import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.constraints.NotNull;

@RestController
@RequestMapping("/api/v1/public/{tenantSlug}/jobs/{jobId}/slots")
public class PublicSchedulingController {

    private final SchedulingService schedulingService;

    public PublicSchedulingController(SchedulingService schedulingService) {
        this.schedulingService = schedulingService;
    }

    @GetMapping
    public List<Map<String, Object>> freeSlots(@PathVariable String tenantSlug, @PathVariable Long jobId) {
        return schedulingService.freeSlots(tenantSlug, jobId);
    }

    @PostMapping("/{slotId}/book")
    public Map<String, Object> book(
            @PathVariable String tenantSlug,
            @PathVariable Long jobId,
            @PathVariable Long slotId,
            @RequestBody BookRequest request) {
        return schedulingService.book(tenantSlug, jobId, slotId, request.applicationId());
    }

    public record BookRequest(@NotNull Long applicationId) {}
}
