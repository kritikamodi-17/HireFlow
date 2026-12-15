package com.hireflow.notification;

import java.util.List;
import java.util.Map;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.common.TenantContext;

@Service
public class NotificationService {

    private static final int MAX_STORED = 200;

    private final NotificationRepository repository;
    private final NotificationHub hub;
    private final ObjectMapper objectMapper;

    public NotificationService(
            NotificationRepository repository,
            NotificationHub hub,
            ObjectMapper objectMapper) {
        this.repository = repository;
        this.hub = hub;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public void emit(Long tenantId, String eventType, Map<String, Object> payload) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            Notification notification = new Notification();
            notification.setTenantId(tenantId);
            notification.setEventType(eventType);
            notification.setPayload(json);
            Notification saved = repository.save(notification);
            trimOld(tenantId);

            Map<String, Object> ssePayload = Map.of(
                    "id", saved.getId(),
                    "eventType", eventType,
                    "payload", payload,
                    "createdAt", saved.getCreatedAt().toString());
            hub.publish(tenantId, eventType, ssePayload);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to emit notification " + eventType, e);
        }
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> list(int limit) {
        Long tenantId = TenantContext.requireTenantId();
        int capped = Math.min(Math.max(limit, 1), 100);
        return repository.findByTenantIdOrderByCreatedAtDesc(tenantId, PageRequest.of(0, capped)).stream()
                .map(n -> {
                    try {
                        return new NotificationResponse(
                                n.getId(),
                                n.getEventType(),
                                objectMapper.readTree(n.getPayload()),
                                n.getCreatedAt());
                    } catch (Exception e) {
                        throw new IllegalStateException("Failed to parse notification payload", e);
                    }
                })
                .toList();
    }

    private void trimOld(Long tenantId) {
        List<Notification> all = repository.findByTenantIdOrderByCreatedAtDesc(tenantId, PageRequest.of(0, MAX_STORED + 50));
        if (all.size() > MAX_STORED) {
            repository.deleteAll(all.subList(MAX_STORED, all.size()));
        }
    }
}
