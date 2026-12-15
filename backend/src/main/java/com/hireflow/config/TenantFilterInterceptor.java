package com.hireflow.config;

import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import com.hireflow.common.ApiException;
import com.hireflow.common.TenantContext;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Ensures authenticated business APIs have tenantId populated from JWT into TenantContext.
 */
@Component
public class TenantFilterInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (TenantContext.getTenantId() == null) {
            throw ApiException.unauthorized("Missing or invalid tenant context");
        }
        return true;
    }
}
