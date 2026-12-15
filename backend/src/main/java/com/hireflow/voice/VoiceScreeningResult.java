package com.hireflow.voice;

import java.time.Instant;

public record VoiceScreeningResult(
        Long applicationId,
        String voiceTranscript,
        Double voiceScore,
        Instant voiceCompletedAt
) {}
