# HireFlow — Resume Bullets & Interview Prep

Portfolio project for a backend SDE I (Java/Spring Boot) role targeting Sense-style recruiting automation.

## Resume bullets (impact-first)

1. **Built HireFlow, a multi-tenant recruiting automation platform in Spring Boot**, isolating company data by `tenant_id` + JWT claims while powering jobs, ranked matching, pipeline stages, multi-channel outreach (SMS/Email/WhatsApp), and analytics in a modular monolith ready for service extraction.
2. **Designed an event-driven messaging pipeline with Kafka (transactional outbox, idempotent consumers, DLQ)** so applications and outreach never double-send under retries, with an embedded in-memory bus behind the same interfaces for local and demo fallback.
3. **Implemented pluggable candidate–job ranking plus talent rediscovery** using local hashing/TF-IDF embeddings and cosine similarity (no paid API), returning human-readable match explanations and automatically suggesting re-engagement campaigns when new jobs open.
4. **Shipped Sense-style engagement features end to end** — simulated conversational voice screening with persisted transcripts/scores, SSE recruiter notifications, ATS CSV import, and HMAC-signed webhooks with retry for stage changes — plus Redis rate limiting, Flyway/MySQL, OpenAPI, and docker-compose packaging.

## Likely interview questions (concise answers)

### 1. How do you guarantee Kafka consumers are idempotent?
Every event carries a stable `eventId`. Before handling, the consumer inserts into `processed_events(event_id)` with a unique constraint. Duplicates hit the unique key and are skipped.

### 2. Why an outbox instead of publishing Kafka in the request thread?
Publishing after commit can lose events on crash; publishing before commit can emit for rolled-back work. The outbox writes the event in the same DB transaction; a poller publishes reliably.

### 3. How is the DLQ used?
After configured retries with backoff, poison messages go to `<topic>.DLT` for inspection and replay.

### 4. How does multi-tenancy work?
Shared DB/schema, `tenant_id` on every business table, JWT embeds `tenantId`, repositories always filter. Public careers use tenant slug.

### 5. How does ranking / rediscovery work?
Pluggable embeddings → cosine similarity + skill overlap + experience fit → 0–100 score and explanation. Rediscovery ranks past candidates not already applied to the new job.

### 6. How do you rate-limit outreach?
Per-candidate keys in Redis (or Caffeine in embedded) with a fixed/sliding window.

### 7. How are webhooks secured and retried?
Payload signed as `X-HireFlow-Signature: sha256=HMAC_SHA256(secret, body)`. Deliveries retry with exponential backoff (e.g. 3 attempts) and are logged.

### 8. How do you prevent double-booking interview slots?
Conditional update `WHERE status='FREE'` / unique booking constraint so only one transaction wins.

### 9. WhatsApp vs SMS/Email in the design?
Same campaign/messaging interfaces; channel enum + per-channel templates with variable substitution; mock provider logs to `message_logs` for the UI.

### 10. How would you scale toward microservices?
Extract along event boundaries (matching, messaging, scheduling) keeping outbox per service DB and a shared auth/tenant library.
