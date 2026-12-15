package com.hireflow.screening;

import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.constraints.NotBlank;

@RestController
@RequestMapping("/api/v1/public/{tenantSlug}/applications/{id}/screening")
public class PublicScreeningController {

    private final ScreeningService screeningService;

    public PublicScreeningController(ScreeningService screeningService) {
        this.screeningService = screeningService;
    }

    @GetMapping
    public Map<String, Object> get(@PathVariable String tenantSlug, @PathVariable Long id) {
        return screeningService.getOrStart(tenantSlug, id);
    }

    @PostMapping
    public Map<String, Object> answer(
            @PathVariable String tenantSlug,
            @PathVariable Long id,
            @RequestBody AnswerRequest request) {
        return screeningService.answer(tenantSlug, id, request.answer());
    }

    public record AnswerRequest(@NotBlank String answer) {}
}
