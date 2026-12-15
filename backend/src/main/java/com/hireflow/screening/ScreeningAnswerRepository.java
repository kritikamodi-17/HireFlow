package com.hireflow.screening;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ScreeningAnswerRepository extends JpaRepository<ScreeningAnswer, Long> {
    List<ScreeningAnswer> findBySessionIdOrderByIdAsc(Long sessionId);
}
