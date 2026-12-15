package com.hireflow.auth;

public record LoginResponse(
        String token,
        Long tenantId,
        Long userId,
        String email,
        String role,
        String fullName
) {}
