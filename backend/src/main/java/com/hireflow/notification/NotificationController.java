package com.hireflow.notification;

import java.util.List;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.hireflow.common.TenantContext;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final NotificationHub notificationHub;

    public NotificationController(NotificationService notificationService, NotificationHub notificationHub) {
        this.notificationService = notificationService;
        this.notificationHub = notificationHub;
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() {
        Long tenantId = TenantContext.requireTenantId();
        return notificationHub.subscribe(tenantId);
    }

    @GetMapping
    public List<NotificationResponse> list(@RequestParam(defaultValue = "50") int limit) {
        return notificationService.list(limit);
    }
}
