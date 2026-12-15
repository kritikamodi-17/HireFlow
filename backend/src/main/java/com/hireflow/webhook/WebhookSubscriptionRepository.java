package com.hireflow.webhook;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface WebhookSubscriptionRepository extends JpaRepository<WebhookSubscription, Long> {
    List<WebhookSubscription> findByTenantIdOrderByCreatedAtDesc(Long tenantId);
    Optional<WebhookSubscription> findByIdAndTenantId(Long id, Long tenantId);
    List<WebhookSubscription> findByTenantIdAndActiveTrue(Long tenantId);
}
