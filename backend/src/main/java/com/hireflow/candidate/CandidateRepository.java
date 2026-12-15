package com.hireflow.candidate;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface CandidateRepository extends JpaRepository<Candidate, Long> {
    List<Candidate> findByTenantIdOrderByCreatedAtDesc(Long tenantId);
    Optional<Candidate> findByIdAndTenantId(Long id, Long tenantId);
    Optional<Candidate> findByTenantIdAndEmailIgnoreCase(Long tenantId, String email);
    List<Candidate> findByTenantIdAndIdIn(Long tenantId, List<Long> ids);
    long countByTenantId(Long tenantId);
}
