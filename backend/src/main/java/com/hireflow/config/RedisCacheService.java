package com.hireflow.config;

import java.time.Duration;
import java.util.Optional;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Redis-backed {@link CacheService} for the {@code docker} profile (rate limits + short TTL caches).
 */
@Service
@ConditionalOnProperty(name = "hireflow.cache.mode", havingValue = "redis")
public class RedisCacheService implements CacheService {

    private final StringRedisTemplate redis;
    private final ObjectMapper objectMapper;

    public RedisCacheService(StringRedisTemplate redis, ObjectMapper objectMapper) {
        this.redis = redis;
        this.objectMapper = objectMapper;
    }

    @Override
    public void put(String key, Object value, Duration ttl) {
        try {
            redis.opsForValue().set(key, objectMapper.writeValueAsString(value), ttl);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize cache value for key=" + key, e);
        }
    }

    @Override
    public <T> Optional<T> get(String key, Class<T> type) {
        String raw = redis.opsForValue().get(key);
        if (raw == null) {
            return Optional.empty();
        }
        try {
            return Optional.ofNullable(objectMapper.readValue(raw, type));
        } catch (JsonProcessingException e) {
            if (type == Long.class || type == long.class) {
                return Optional.of(type.cast(Long.parseLong(raw)));
            }
            if (type == Integer.class || type == int.class) {
                return Optional.of(type.cast(Integer.parseInt(raw)));
            }
            if (type == String.class) {
                return Optional.of(type.cast(raw));
            }
            throw new IllegalStateException("Failed to deserialize cache value for key=" + key, e);
        }
    }

    @Override
    public void evict(String key) {
        redis.delete(key);
    }

    @Override
    public long increment(String key, Duration ttl) {
        Long count = redis.opsForValue().increment(key);
        if (count != null && count == 1L) {
            redis.expire(key, ttl);
        }
        return count == null ? 0L : count;
    }
}
