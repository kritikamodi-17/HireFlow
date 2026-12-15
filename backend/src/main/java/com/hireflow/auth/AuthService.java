package com.hireflow.auth;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.common.ApiException;
import com.hireflow.common.AuditService;

/**
 * Demo credentials (seeded when DB empty):
 * <ul>
 *   <li>recruiter@acme.com / Demo@12345 (RECRUITER, Acme)</li>
 *   <li>admin@acme.com / Demo@12345 (ADMIN, Acme)</li>
 *   <li>recruiter@brightlabs.com / Demo@12345 (RECRUITER, BrightLabs)</li>
 * </ul>
 */
@Service
public class AuthService {

    private final UserAccountRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditService auditService;

    public AuthService(
            UserAccountRepository users,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuditService auditService) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.auditService = auditService;
    }

    @Transactional
    public LoginResponse login(LoginRequest request) {
        UserAccount user = users.findByEmailIgnoreCase(request.email())
                .orElseThrow(() -> ApiException.unauthorized("Invalid credentials"));
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw ApiException.unauthorized("Invalid credentials");
        }
        String token = jwtService.generate(user);
        auditService.log("LOGIN", "User", user.getId(), user.getEmail());
        return new LoginResponse(
                token,
                user.getTenantId(),
                user.getId(),
                user.getEmail(),
                user.getRole().name(),
                user.getFullName());
    }
}
