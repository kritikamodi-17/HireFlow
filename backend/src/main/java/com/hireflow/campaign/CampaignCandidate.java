package com.hireflow.campaign;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(name = "campaign_candidates", uniqueConstraints = @UniqueConstraint(columnNames = {"campaign_id", "candidate_id"}))
public class CampaignCandidate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "campaign_id", nullable = false)
    private Long campaignId;

    @Column(name = "candidate_id", nullable = false)
    private Long candidateId;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "last_sent_at")
    private Instant lastSentAt;

    @Column(name = "follow_up_due")
    private Instant followUpDue;

    @Column(nullable = false)
    private boolean replied;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getCampaignId() { return campaignId; }
    public void setCampaignId(Long campaignId) { this.campaignId = campaignId; }
    public Long getCandidateId() { return candidateId; }
    public void setCandidateId(Long candidateId) { this.candidateId = candidateId; }
    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }
    public Instant getLastSentAt() { return lastSentAt; }
    public void setLastSentAt(Instant lastSentAt) { this.lastSentAt = lastSentAt; }
    public Instant getFollowUpDue() { return followUpDue; }
    public void setFollowUpDue(Instant followUpDue) { this.followUpDue = followUpDue; }
    public boolean isReplied() { return replied; }
    public void setReplied(boolean replied) { this.replied = replied; }
}
