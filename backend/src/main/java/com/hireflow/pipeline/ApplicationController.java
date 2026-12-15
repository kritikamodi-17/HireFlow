package com.hireflow.pipeline;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1")
public class ApplicationController {

    private final ApplicationService applicationService;

    public ApplicationController(ApplicationService applicationService) {
        this.applicationService = applicationService;
    }

    @GetMapping("/jobs/{id}/pipeline")
    public List<PipelineItemResponse> pipeline(@PathVariable Long id) {
        return applicationService.pipeline(id);
    }

    @PatchMapping("/applications/{id}/stage")
    public PipelineItemResponse updateStage(
            @PathVariable Long id,
            @Valid @RequestBody StageUpdateRequest request) {
        return applicationService.updateStage(id, request.stage());
    }
}
