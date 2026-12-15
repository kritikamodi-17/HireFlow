package com.hireflow.analytics;

import java.time.Duration;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.common.TenantContext;
import com.hireflow.messaging.MessageLogRepository;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationRepository;
import com.hireflow.pipeline.ApplicationStage;

@Service
public class AnalyticsService {

    private final ApplicationRepository applicationRepository;
    private final MessageLogRepository messageLogRepository;

    public AnalyticsService(ApplicationRepository applicationRepository, MessageLogRepository messageLogRepository) {
        this.applicationRepository = applicationRepository;
        this.messageLogRepository = messageLogRepository;
    }

    @Transactional(readOnly = true)
    public AnalyticsOverview overview() {
        Long tenantId = TenantContext.requireTenantId();
        long outbound = messageLogRepository.countOutbound(tenantId);
        long inbound = messageLogRepository.countInbound(tenantId);
        double responseRate = outbound == 0 ? 0.0 : Math.round((inbound * 1000.0 / outbound)) / 10.0;

        List<Application> hired = applicationRepository.findByTenantId(tenantId).stream()
                .filter(a -> a.getStage() == ApplicationStage.HIRED && a.getHiredAt() != null)
                .toList();
        double avgDays = 0.0;
        if (!hired.isEmpty()) {
            double sum = hired.stream()
                    .mapToDouble(a -> Duration.between(a.getCreatedAt(), a.getHiredAt()).toHours() / 24.0)
                    .sum();
            avgDays = Math.round((sum / hired.size()) * 10.0) / 10.0;
        }

        Map<ApplicationStage, Long> counts = new EnumMap<>(ApplicationStage.class);
        for (ApplicationStage stage : ApplicationStage.values()) {
            counts.put(stage, 0L);
        }
        for (Object[] row : applicationRepository.countByStage(tenantId)) {
            counts.put((ApplicationStage) row[0], (Long) row[1]);
        }

        Map<String, Long> funnel = new LinkedHashMap<>();
        ApplicationStage[] order = {
                ApplicationStage.APPLIED,
                ApplicationStage.CONTACTED,
                ApplicationStage.SCREENED,
                ApplicationStage.INTERVIEW,
                ApplicationStage.HIRED,
                ApplicationStage.REJECTED
        };
        for (ApplicationStage stage : order) {
            funnel.put(stage.name(), counts.getOrDefault(stage, 0L));
        }
        return new AnalyticsOverview(responseRate, avgDays, funnel);
    }
}
