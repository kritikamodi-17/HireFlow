-- Message templates for SMS / EMAIL / WHATSAPP outreach
CREATE TABLE message_templates (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id     BIGINT NOT NULL,
    channel       VARCHAR(16) NOT NULL,
    name          VARCHAR(255) NOT NULL,
    body          CLOB NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_message_templates_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX idx_message_templates_tenant ON message_templates(tenant_id);
CREATE INDEX idx_message_templates_tenant_channel ON message_templates(tenant_id, channel);

-- Widen campaign/message channel columns to fit WHATSAPP (already 16, keep explicit)
-- No CHECK constraints in V1; channel values are validated in the application enum.

-- Voice screening fields on applications
ALTER TABLE applications ADD COLUMN voice_transcript CLOB;
ALTER TABLE applications ADD COLUMN voice_score DOUBLE;
ALTER TABLE applications ADD COLUMN voice_completed_at TIMESTAMP;

-- In-app notifications (poll fallback for SSE)
CREATE TABLE notifications (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id     BIGINT NOT NULL,
    event_type    VARCHAR(64) NOT NULL,
    payload       CLOB NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notifications_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX idx_notifications_tenant_time ON notifications(tenant_id, created_at);

-- ATS webhook subscriptions
CREATE TABLE webhook_subscriptions (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id     BIGINT NOT NULL,
    url           VARCHAR(1024) NOT NULL,
    secret        VARCHAR(255) NOT NULL,
    events_json   CLOB NOT NULL,
    active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_webhook_subscriptions_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX idx_webhook_subscriptions_tenant ON webhook_subscriptions(tenant_id);

-- Webhook delivery log with retry state
CREATE TABLE webhook_deliveries (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id         BIGINT NOT NULL,
    subscription_id   BIGINT NOT NULL,
    event_type        VARCHAR(64) NOT NULL,
    payload           CLOB NOT NULL,
    signature         VARCHAR(128),
    status            VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    attempts          INT NOT NULL DEFAULT 0,
    next_attempt_at   TIMESTAMP,
    last_error        CLOB,
    response_code     INT,
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    delivered_at      TIMESTAMP,
    CONSTRAINT fk_webhook_deliveries_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_webhook_deliveries_sub FOREIGN KEY (subscription_id) REFERENCES webhook_subscriptions(id)
);

CREATE INDEX idx_webhook_deliveries_pending ON webhook_deliveries(status, next_attempt_at);
CREATE INDEX idx_webhook_deliveries_tenant ON webhook_deliveries(tenant_id);
