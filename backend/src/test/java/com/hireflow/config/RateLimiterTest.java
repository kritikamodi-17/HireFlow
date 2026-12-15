package com.hireflow.config;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.hireflow.common.ApiException;

class RateLimiterTest {

    @Test
    void blocksAfterMaxMessages() {
        CacheService cache = new InMemoryCacheService();
        RateLimiter limiter = new RateLimiter(cache, 3);
        assertTrue(limiter.tryAcquire(99L));
        assertTrue(limiter.tryAcquire(99L));
        assertTrue(limiter.tryAcquire(99L));
        assertFalse(limiter.tryAcquire(99L));
        assertThrows(ApiException.class, () -> limiter.checkMessageAllowed(99L));
    }

    @Test
    void isolatesCandidates() {
        CacheService cache = new InMemoryCacheService();
        RateLimiter limiter = new RateLimiter(cache, 1);
        assertTrue(limiter.tryAcquire(1L));
        assertFalse(limiter.tryAcquire(1L));
        assertTrue(limiter.tryAcquire(2L));
    }
}
