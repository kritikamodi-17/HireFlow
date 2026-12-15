package com.hireflow.matching;

import java.util.List;

public record MatchResult(
        Long candidateId,
        String name,
        String email,
        int score,
        String explanation,
        List<String> skills,
        int yearsExperience
) {}
