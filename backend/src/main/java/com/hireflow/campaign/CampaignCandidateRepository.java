package com.hireflow.campaign;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CampaignCandidateRepository extends JpaRepository<CampaignCandidate, Long> {
    List<CampaignCandidate> findByCampaignId(Long campaignId);
    List<CampaignCandidate> findByTenantIdAndCandidateId(Long tenantId, Long candidateId);

    @Query("""
            select cc from CampaignCandidate cc
            where cc.replied = false
              and cc.followUpDue is not null
              and cc.followUpDue <= :now
            """)
    List<CampaignCandidate> findDueFollowUps(Instant now);
}
