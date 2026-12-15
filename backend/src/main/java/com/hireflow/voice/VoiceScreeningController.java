package com.hireflow.voice;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/applications")
public class VoiceScreeningController {

    private final VoiceScreeningService voiceScreeningService;

    public VoiceScreeningController(VoiceScreeningService voiceScreeningService) {
        this.voiceScreeningService = voiceScreeningService;
    }

    @PostMapping("/{id}/voice-screen")
    @ResponseStatus(HttpStatus.CREATED)
    public VoiceScreeningResult screen(@PathVariable Long id) {
        return voiceScreeningService.screen(id);
    }

    @GetMapping("/{id}/voice-screen")
    public VoiceScreeningResult get(@PathVariable Long id) {
        return voiceScreeningService.get(id);
    }
}
