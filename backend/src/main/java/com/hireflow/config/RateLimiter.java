package com.hireflow.config;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.hireflow.common.ApiException;

/**
 * Rate limiter backed by CacheService (Caffeine/in-memory or Redis-compatible key increments).
 * Caps messages per candidate per hour.
 */
@Component
public class RateLimiter {

    private final CacheService cacheService;
    private final int maxPerCandidatePerHour;

    public RateLimiter(
            CacheService cacheService,
            @Value("${hireflow.messaging.max-per-candidate-per-hour:5}") int maxPerCandidatePerHour) {
        this.cacheService = cacheService;
        this.maxPerCandidatePerHour = maxPerCandidatePerHour;
    }

    public void checkMessageAllowed(Long candidateId) {
        String key = "msg-rate:" + candidateId;
        long count = cacheService.increment(key, Duration.ofHours(1));
        if (count > maxPerCandidatePerHour) {
            throw ApiException.tooManyRequests(
                    "Rate limit exceeded: max " + maxPerCandidatePerHour + " messages per candidate per hour");
        }
    }

    public boolean tryAcquire(Long candidateId) {
        try {
            checkMessageAllowed(candidateId);
            return true;
        } catch (ApiException ex) {
            return false;
        }
    }

    public int getMaxPerCandidatePerHour() {
        return maxPerCandidatePerHour;
    }
}
