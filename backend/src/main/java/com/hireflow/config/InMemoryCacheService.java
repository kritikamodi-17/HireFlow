package com.hireflow.config;

import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Caffeine-compatible in-memory cache used by {@code embedded} and {@code test} profiles.
 */
@Service
@ConditionalOnProperty(name = "hireflow.cache.mode", havingValue = "caffeine", matchIfMissing = true)
public class InMemoryCacheService implements CacheService {

    private record Entry(Object value, long expiresAt) {}

    private final ConcurrentMap<String, Entry> store = new ConcurrentHashMap<>();

    @Override
    public void put(String key, Object value, Duration ttl) {
        store.put(key, new Entry(value, System.currentTimeMillis() + ttl.toMillis()));
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> Optional<T> get(String key, Class<T> type) {
        Entry entry = store.get(key);
        if (entry == null) {
            return Optional.empty();
        }
        if (entry.expiresAt() < System.currentTimeMillis()) {
            store.remove(key);
            return Optional.empty();
        }
        return Optional.ofNullable(type.cast(entry.value()));
    }

    @Override
    public void evict(String key) {
        store.remove(key);
    }

    @Override
    public long increment(String key, Duration ttl) {
        synchronized (store) {
            long current = get(key, Long.class).orElse(0L);
            long next = current + 1;
            put(key, next, ttl);
            return next;
        }
    }
}
