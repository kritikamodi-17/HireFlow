package com.hireflow.analytics;

import java.util.Map;

public record AnalyticsOverview(
        double responseRate,
        double avgTimeToHireDays,
        Map<String, Long> funnelDropOff
) {}
