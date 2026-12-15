# HireFlow — Resume Bullets & Interview Prep

Portfolio project for a backend SDE I (Java/Spring Boot) role targeting Sense-style recruiting automation.

## Resume bullets (impact-first)

1. **Built a multi-tenant recruiting automation platform (HireFlow) in Spring Boot** that isolates company data by `tenant_id` + JWT claims, supporting jobs, candidate pipelines, outreach campaigns, and analytics behind a single modular monolith designed for service extraction.
2. **Designed an event-driven messaging pipeline with Kafka (outbox + idempotent consumers + DLQ)** so candidate applications and outreach never double-send under retries, with an embedded in-memory bus behind the same interfaces for local/demo fallback.
3. **Implemented pluggable candidate–job ranking** using local hashing/TF-IDF embeddings and cosine similarity (no paid API), combining vector score with skill overlap and experience fit into a ranked list with human-readable match explanations.
4. **Hardened high-volume outreach** with Redis-backed per-candidate rate limiting, mock SMS/email providers, scheduled follow-ups, Flyway-migrated MySQL schema, Redis caching, OpenAPI docs, audit logs, and Testcontainers/embedded integration tests packaged via docker-compose and CI.

## Likely interview questions (concise answers)

### 1. How do you guarantee Kafka consumers are idempotent?
Every event carries a stable `eventId` (UUID). Before handling, the consumer inserts into `processed_events(event_id)` with a unique constraint. Duplicate deliveries hit the unique key and are skipped. Business writes and the processed-event row share one transaction where possible; for Kafka, the outbox publish is separate but the consumer side always dedupes on `eventId`.

### 2. Why an outbox instead of publishing Kafka in the request thread?
Publishing after `commit` can lose events if the process crashes between commit and publish; publishing before commit can emit events for rolled-back work. The transactional outbox writes the event row in the same DB transaction as the business change; a poller publishes reliably and marks rows sent.

### 3. How is the dead-letter topic (DLQ) used?
After a configured retry count (e.g. 3 attempts with backoff), the failing record is routed to `<topic>.DLT`. Ops can inspect payloads, fix poison messages, and replay. Retriable errors (transient DB/network) retry; non-retriable validation errors can short-circuit to DLQ.

### 4. How does multi-tenancy work here?
Shared database, shared schema, `tenant_id` on every business table. JWT embeds `tenantId`; a filter/interceptor sets `TenantContext`. Repositories always constrain by tenant. Public careers routes resolve tenant by slug. Cross-tenant access returns 404/403—never another tenant’s rows.

### 5. How does candidate–job ranking work?
A pluggable `EmbeddingProvider` turns job text/skills and candidate resume/skills into vectors (default: local feature hashing / TF-IDF-style). Cosine similarity is blended with skill-overlap ratio and experience-fit into a 0–100 score. Explanations are template-built (e.g. “4/5 skills match, 3 yrs exp”). A real model provider can replace the local embedder without changing the ranker.

### 6. How do you rate-limit outreach?
Per-candidate keys in Redis (`msg:limit:{tenant}:{candidateId}`) with a sliding/fixed window (e.g. max N messages/hour). Embedded profile uses Caffeine with the same `RateLimiter` interface. Exceeding the limit rejects or delays send and is audited.

### 7. How would you scale this toward real microservices?
The modular packages (jobs, matching, campaigns, scheduling) already own tables and events. Extract along event boundaries: Matching consumes `candidate-applied` / job updates; Messaging consumes `message-requested`. Keep the outbox in each service’s DB; use a shared auth/tenant library; move embeddings to a dedicated ranker service with its own cache.

### 8. How do you prevent double-booking interview slots?
Slots are rows with status `FREE|BOOKED`. Booking uses a conditional update (`UPDATE ... WHERE id=? AND status='FREE'`) or a unique constraint on `(slot_id)` for confirmed bookings so only one transaction wins; losers get a conflict error and the UI refreshes free slots.

### 9. What belongs in Redis vs MySQL?
MySQL: source of truth (tenants, jobs, candidates, applications, outbox, audit). Redis: hot caches (job match lists TTL), rate-limit counters, short-lived locks. Cache entries are tenant-scoped and invalidated on writes.

### 10. How does the embedded/demo fallback differ from production?
Same application services and interfaces. `embedded` profile swaps MySQL→H2 (or the Next.js demo uses PGlite/Postgres), Kafka→in-memory `EventBus`, Redis→Caffeine. Behavior is preserved for demos; docker-compose runs the real MySQL + Kafka + Redis stack for production-like verification.
