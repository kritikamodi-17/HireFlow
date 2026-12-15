package com.hireflow.config;

import java.time.Duration;
import java.util.Optional;

/**
 * Cache abstraction shared by callers (e.g. {@link RateLimiter}).
 * Embedded/test use an in-memory implementation; docker uses Redis.
 */
public interface CacheService {

    void put(String key, Object value, Duration ttl);

    <T> Optional<T> get(String key, Class<T> type);

    void evict(String key);

    long increment(String key, Duration ttl);
}
