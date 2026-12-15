package com.hireflow.webhook;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface WebhookDeliveryRepository extends JpaRepository<WebhookDelivery, Long> {

    @Query("""
            select d from WebhookDelivery d
            where d.status = 'PENDING'
              and d.attempts < 3
              and (d.nextAttemptAt is null or d.nextAttemptAt <= :now)
            order by d.createdAt asc
            """)
    List<WebhookDelivery> findDueDeliveries(Instant now);
}
