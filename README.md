# HireFlow

**Multi-tenant AI recruiting & talent-engagement platform** — a portfolio-grade mini Sense (sensehq.com) for a backend SDE I (Java / Spring Boot) interview.

HireFlow shows the systems Sense asks for in job posts: Spring microservices-style modular design, multi-tenancy, Kafka event pipelines, MySQL + Redis, semantic candidate–job ranking, AI screening, and AWS-ready packaging.

## Why this project

Recruiting automation is an event-heavy, multi-tenant domain. HireFlow focuses on the backend craft that matters in that space:

- Tenant-isolated jobs, candidates, pipeline, campaigns, and analytics
- Outbox + idempotent consumers + DLQ-oriented Kafka design (with an embedded bus fallback)
- Pluggable local embeddings (hashing / TF-IDF-style) and cosine ranking with human-readable explanations
- Mock SMS/email outreach with per-candidate rate limits and automatic follow-ups
- Flyway migrations, JWT RBAC, audit logs, validation, OpenAPI, tests, docker-compose, CI

## Live demo

> **Hosted demo (Grok Build):** the `web/` app is proposed for publish as **hireflow**.  
> Confirm with **Publish** on the in-chat publish card (accept publishing terms there if prompted).  
> Uses the **embedded data plane** (PGlite/Postgres + in-memory event bus + in-memory rate limits) — same product flows as the Spring stack.  
> Access follows your Cursor team settings (private/team sign-in). Share the live app with reviewers from the app’s access controls after publish.

**Demo login (shown on the login page):**

| Email | Password | Role | Tenant |
|-------|----------|------|--------|
| `recruiter@acme.com` | `Demo@12345` | RECRUITER | Acme |
| `admin@acme.com` | `Demo@12345` | ADMIN | Acme |
| `recruiter@brightlabs.com` | `Demo@12345` | RECRUITER | BrightLabs |

Public careers: `/careers/acme`

### Embedded vs full stack

| Mode | Data | Events | Cache / rate limit | How to run |
|------|------|--------|--------------------|------------|
| **Hosted / embedded demo** (`web/`) | PGlite locally, Postgres when `DATABASE_URL` is set | In-memory `EventBus` | In-memory | `cd web && npm i && npm run dev` |
| **Full stack** (portfolio) | MySQL + Flyway | Kafka + outbox + DLT | Redis | `docker compose up --build` |
| **Backend only (no Docker)** | H2 | Embedded event bus | Caffeine | `cd backend && mvn spring-boot:run` |

Interfaces stay the same; only infrastructure adapters change.

## Architecture

```mermaid
flowchart TB
  subgraph clients [Clients]
    RecruiterUI[Recruiter Next.js / React UI]
    Careers[Public careers pages]
  end

  subgraph api [API layer]
    Spring[Spring Boot modular monolith]
    NextAPI[Next.js API routes - hosted fallback]
  end

  subgraph domain [Domain modules]
    Auth[Auth JWT RBAC]
    Jobs[Jobs]
    Match[Matching embeddings]
    Pipe[Pipeline]
    Camp[Campaigns]
    Msg[Messaging mock SMS/Email]
    Screen[AI screening]
    Sched[Interview scheduling]
    Analytics[Analytics]
  end

  subgraph data [Data plane]
    MySQL[(MySQL / H2 / PGlite)]
    Redis[(Redis / Caffeine)]
    Kafka[[Kafka / Embedded EventBus]]
    Outbox[(Transactional outbox)]
  end

  RecruiterUI --> Spring
  RecruiterUI --> NextAPI
  Careers --> Spring
  Careers --> NextAPI
  Spring --> Auth & Jobs & Match & Pipe & Camp & Msg & Screen & Sched & Analytics
  NextAPI --> Auth & Jobs & Match & Pipe & Camp & Msg & Screen & Sched & Analytics
  Spring --> MySQL
  Spring --> Redis
  Spring --> Outbox --> Kafka
  NextAPI --> MySQL
```

### Kafka event flow (docker profile)

```mermaid
sequenceDiagram
  participant API as Campaign / Apply API
  participant DB as MySQL
  participant OB as Outbox poller
  participant K as Kafka
  participant C as Idempotent consumer
  participant Mock as Mock SMS/Email

  API->>DB: Business write + outbox row (same TX)
  OB->>DB: Claim pending outbox
  OB->>K: Publish event (candidate-applied / message-requested / ...)
  K->>C: Deliver (at-least-once)
  C->>DB: INSERT processed_events(event_id) UNIQUE
  alt first delivery
    C->>Mock: Send / side effects
    C->>DB: message-sent / stage updates
  else duplicate
    C-->>C: Skip
  end
  Note over K,C: After retries, poison messages go to topic.DLT
```

### Matching approach

1. **Pluggable `EmbeddingProvider`** — default `HashingVectorizer` / TF-IDF-style feature hashing (no paid API). Swap in a real model later.
2. **Cosine similarity** between job text+skills and candidate resume+skills.
3. **Skill overlap** and optional experience fit blended into a 0–1 (UI often shows %) score.
4. **Explanation** e.g. `4/5 skills match, 4 yrs exp`.

### Multi-tenancy

- Shared schema, every business table has `tenant_id`.
- JWT carries `tenantId` + role (`ADMIN` | `RECRUITER`).
- Request interceptor / auth helper scopes all queries.
- Public careers resolve tenant by **slug** (`/careers/acme`), never by another tenant’s JWT.

## Repository layout

```
backend/     Spring Boot 3.3 · Java 21 · Flyway · Kafka · Redis · OpenAPI
web/         Next.js 15 demo UI + API (hosted / embedded fallback)
frontend/    Notes — primary UI is web/
docs/        Resume bullets + interview Q&A
docker-compose.yml
.github/workflows/ci.yml
```

## Quick start

### Option A — Hosted-style demo (fastest)

```bash
cd web
npm install
npm run dev
# http://localhost:3000  →  recruiter@acme.com / Demo@12345
```

### Option B — Full docker-compose stack

```bash
docker compose up --build
# API  http://localhost:8080  (Swagger: /swagger-ui.html)
# UI   http://localhost:3000
```

### Option C — Spring Boot embedded (no MySQL/Kafka)

```bash
cd backend
mvn spring-boot:run
# profile defaults to embedded (H2 + in-memory bus)
```

### Tests

```bash
cd backend && mvn -B test          # 8 tests, embedded profile
cd web && npm run build            # Next.js production build
```

CI runs both on every push/PR (`.github/workflows/ci.yml`).

## Seed data

On empty DB / first request:

- **3 tenants:** Acme (`acme`), BrightLabs (`brightlabs`), NovaHire (`novahire`)
- **~20 jobs**, **~500 candidates**, applications across pipeline stages
- Sample campaigns + mock message logs (including replies for response-rate analytics)
- Screening questions + interview slots per job

## Screenshots

Screenshots live in [`docs/screenshots/`](docs/screenshots/):

| File | Screen |
|------|--------|
| `01-login.png` | Login with demo credentials |
| `02-dashboard.png` | Recruiter dashboard |
| `03-jobs.png` | Jobs list / create |
| `04-matches.png` | Ranked candidates with score + explanation |
| `05-pipeline.png` | Kanban pipeline |
| `06-campaigns.png` | Outreach campaigns + mock messages |
| `07-analytics.png` | Funnel / response rate |
| `08-careers.png` | Public careers page |
| `09-screening.png` | AI screening chat |
| `10-interview.png` | Interview slot booking |

![Login](docs/screenshots/01-login.png)

![Dashboard](docs/screenshots/02-dashboard.png)

![Jobs](docs/screenshots/03-jobs.png)

![Ranked matches](docs/screenshots/04-matches.png)

![Pipeline kanban](docs/screenshots/05-pipeline.png)

![Campaigns](docs/screenshots/06-campaigns.png)

![Analytics](docs/screenshots/07-analytics.png)

![Public careers](docs/screenshots/08-careers.png)

![AI screening](docs/screenshots/09-screening.png)

![Interview booking](docs/screenshots/10-interview.png)

## AWS deployment notes

A production-shaped deployment on AWS could look like:

| Concern | Suggestion |
|---------|------------|
| Compute | ECS Fargate or EKS for `backend` JAR; CloudFront + S3 or ECS for `web` |
| DB | RDS MySQL 8 (Multi-AZ), Flyway on boot or migration task |
| Cache | ElastiCache Redis |
| Messaging | Amazon MSK (Kafka) or migrate consumers to SQS+SNS if simplifying |
| Secrets | Secrets Manager / SSM for `JWT_SECRET`, DB, Redis |
| Tenancy | Keep shared DB + `tenant_id`; optional Aurora read replicas for analytics |
| Observability | CloudWatch + OpenTelemetry (`actuator` already exposed) |
| Files | S3 for resume PDFs (parser already accepts text/PDF upload path) |
| CI/CD | GitHub Actions → ECR → ECS rolling deploy |

Local `docker compose` mirrors MySQL + Redis + Kafka so the same config shape ports cleanly.

## Interview prep

See [`docs/RESUME_AND_INTERVIEW.md`](docs/RESUME_AND_INTERVIEW.md) for impact-style resume bullets and ~10 design Q&As (idempotency, DLQ, multi-tenancy, ranking, rate limiting, scaling).

## License

MIT — portfolio / educational use.
