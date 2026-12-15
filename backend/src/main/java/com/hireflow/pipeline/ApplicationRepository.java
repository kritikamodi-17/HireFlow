package com.hireflow.pipeline;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ApplicationRepository extends JpaRepository<Application, Long> {
    List<Application> findByTenantIdAndJobIdOrderByUpdatedAtDesc(Long tenantId, Long jobId);
    Optional<Application> findByIdAndTenantId(Long id, Long tenantId);
    Optional<Application> findByJobIdAndCandidateId(Long jobId, Long candidateId);
    long countByTenantIdAndStage(Long tenantId, ApplicationStage stage);
    List<Application> findByTenantId(Long tenantId);

    @Query("select a.stage, count(a) from Application a where a.tenantId = :tenantId group by a.stage")
    List<Object[]> countByStage(Long tenantId);
}
