package com.hireflow.messaging;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface MessageTemplateRepository extends JpaRepository<MessageTemplate, Long> {
    List<MessageTemplate> findByTenantIdOrderByCreatedAtDesc(Long tenantId);
    Optional<MessageTemplate> findByIdAndTenantId(Long id, Long tenantId);
}
