CREATE TABLE tenants (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(255) NOT NULL,
    slug          VARCHAR(100) NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_tenants_slug UNIQUE (slug)
);

CREATE TABLE users (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id     BIGINT NOT NULL,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(255) NOT NULL,
    role          VARCHAR(32) NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_users_tenant_email UNIQUE (tenant_id, email),
    CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE TABLE jobs (
    id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id             BIGINT NOT NULL,
    title                 VARCHAR(255) NOT NULL,
    skills_json           CLOB,
    min_experience_years  INT NOT NULL DEFAULT 0,
    location              VARCHAR(255),
    description           CLOB,
    status                VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    embedding_json        CLOB,
    created_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_jobs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX idx_jobs_tenant ON jobs(tenant_id);

CREATE TABLE candidates (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id         BIGINT NOT NULL,
    name              VARCHAR(255) NOT NULL,
    email             VARCHAR(255) NOT NULL,
    phone             VARCHAR(64),
    skills_json       CLOB,
    years_experience  INT NOT NULL DEFAULT 0,
    resume_text       CLOB,
    embedding_json    CLOB,
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_candidates_tenant_email UNIQUE (tenant_id, email),
    CONSTRAINT fk_candidates_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX idx_candidates_tenant ON candidates(tenant_id);

CREATE TABLE applications (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id     BIGINT NOT NULL,
    job_id        BIGINT NOT NULL,
    candidate_id  BIGINT NOT NULL,
    stage         VARCHAR(32) NOT NULL DEFAULT 'APPLIED',
    source        VARCHAR(64),
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    hired_at      TIMESTAMP,
    CONSTRAINT uk_applications_job_candidate UNIQUE (job_id, candidate_id),
    CONSTRAINT fk_applications_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_applications_job FOREIGN KEY (job_id) REFERENCES jobs(id),
    CONSTRAINT fk_applications_candidate FOREIGN KEY (candidate_id) REFERENCES candidates(id)
);

CREATE INDEX idx_applications_tenant ON applications(tenant_id);
CREATE INDEX idx_applications_job ON applications(job_id);
CREATE INDEX idx_applications_stage ON applications(tenant_id, stage);

CREATE TABLE campaigns (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id         BIGINT NOT NULL,
    job_id            BIGINT NOT NULL,
    channel           VARCHAR(16) NOT NULL,
    template          CLOB NOT NULL,
    follow_up_hours   INT NOT NULL DEFAULT 24,
    status            VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_campaigns_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_campaigns_job FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE TABLE campaign_candidates (
    id             BIGINT AUTO_INCREMENT PRIMARY KEY,
    campaign_id    BIGINT NOT NULL,
    candidate_id   BIGINT NOT NULL,
    tenant_id      BIGINT NOT NULL,
    last_sent_at   TIMESTAMP,
    follow_up_due  TIMESTAMP,
    replied        BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uk_campaign_candidate UNIQUE (campaign_id, candidate_id),
    CONSTRAINT fk_cc_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
    CONSTRAINT fk_cc_candidate FOREIGN KEY (candidate_id) REFERENCES candidates(id)
);

CREATE TABLE message_logs (
    id             BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id      BIGINT NOT NULL,
    candidate_id   BIGINT,
    campaign_id    BIGINT,
    channel        VARCHAR(16) NOT NULL,
    direction      VARCHAR(16) NOT NULL,
    subject        VARCHAR(512),
    body           CLOB NOT NULL,
    status         VARCHAR(32) NOT NULL DEFAULT 'SENT',
    created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_message_logs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);

CREATE INDEX idx_message_logs_candidate_time ON message_logs(candidate_id, created_at);

CREATE TABLE screening_sessions (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id       BIGINT NOT NULL,
    application_id  BIGINT NOT NULL,
    current_index   INT NOT NULL DEFAULT 0,
    completed       BOOLEAN NOT NULL DEFAULT FALSE,
    total_score     DOUBLE,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_screening_application UNIQUE (application_id),
    CONSTRAINT fk_screening_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_screening_application FOREIGN KEY (application_id) REFERENCES applications(id)
);

CREATE TABLE screening_answers (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    session_id  BIGINT NOT NULL,
    question    CLOB NOT NULL,
    answer      CLOB,
    score       DOUBLE,
    CONSTRAINT fk_answers_session FOREIGN KEY (session_id) REFERENCES screening_sessions(id)
);

CREATE TABLE interview_slots (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id       BIGINT NOT NULL,
    job_id          BIGINT NOT NULL,
    starts_at       TIMESTAMP NOT NULL,
    ends_at         TIMESTAMP NOT NULL,
    booked_by_app   BIGINT,
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_interview_slot_unique UNIQUE (job_id, starts_at),
    CONSTRAINT fk_slots_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_slots_job FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE TABLE interview_reminders (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id   BIGINT NOT NULL,
    slot_id     BIGINT NOT NULL,
    remind_at   TIMESTAMP NOT NULL,
    sent        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_reminders_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_reminders_slot FOREIGN KEY (slot_id) REFERENCES interview_slots(id)
);

CREATE TABLE outbox_events (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    event_id      VARCHAR(64) NOT NULL,
    tenant_id     BIGINT,
    topic         VARCHAR(128) NOT NULL,
    payload       CLOB NOT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at  TIMESTAMP,
    CONSTRAINT uk_outbox_event_id UNIQUE (event_id)
);

CREATE INDEX idx_outbox_unpublished ON outbox_events(published_at);

CREATE TABLE processed_events (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    event_id      VARCHAR(64) NOT NULL,
    topic         VARCHAR(128) NOT NULL,
    processed_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_processed_event_id UNIQUE (event_id)
);

CREATE TABLE audit_logs (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id     BIGINT,
    user_id       BIGINT,
    action        VARCHAR(64) NOT NULL,
    entity_type   VARCHAR(64),
    entity_id     BIGINT,
    details       CLOB,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_tenant ON audit_logs(tenant_id);
