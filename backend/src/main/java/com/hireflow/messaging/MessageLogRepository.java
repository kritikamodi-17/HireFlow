package com.hireflow.messaging;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MessageLogRepository extends JpaRepository<MessageLog, Long> {
    List<MessageLog> findByTenantIdOrderByCreatedAtDesc(Long tenantId);

    long countByCandidateIdAndCreatedAtAfter(Long candidateId, Instant after);

    @Query("""
            select count(m) from MessageLog m
            where m.tenantId = :tenantId and m.direction = 'OUTBOUND'
            """)
    long countOutbound(Long tenantId);

    @Query("""
            select count(m) from MessageLog m
            where m.tenantId = :tenantId and m.direction = 'INBOUND'
            """)
    long countInbound(Long tenantId);
}
