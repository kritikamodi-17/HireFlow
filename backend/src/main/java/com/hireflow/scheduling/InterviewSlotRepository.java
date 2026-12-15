package com.hireflow.scheduling;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface InterviewSlotRepository extends JpaRepository<InterviewSlot, Long> {
    List<InterviewSlot> findByTenantIdAndJobIdAndBookedByAppIsNullOrderByStartsAtAsc(Long tenantId, Long jobId);
    Optional<InterviewSlot> findByIdAndTenantId(Long id, Long tenantId);
}
