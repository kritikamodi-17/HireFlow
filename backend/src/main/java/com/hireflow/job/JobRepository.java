package com.hireflow.job;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface JobRepository extends JpaRepository<Job, Long> {
    List<Job> findByTenantIdOrderByCreatedAtDesc(Long tenantId);
    List<Job> findByTenantIdAndStatus(Long tenantId, JobStatus status);
    Optional<Job> findByIdAndTenantId(Long id, Long tenantId);
    long countByTenantId(Long tenantId);
}
