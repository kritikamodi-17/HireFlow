package com.hireflow.screening;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ScreeningSessionRepository extends JpaRepository<ScreeningSession, Long> {
    Optional<ScreeningSession> findByApplicationId(Long applicationId);
}
