# HireFlow

[![CI](https://github.com/kritikamodi-17/HireFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/kritikamodi-17/HireFlow/actions/workflows/ci.yml)


**Multi-tenant AI recruiting & talent-engagement platform** — a portfolio-grade mini Sense (sensehq.com) for a backend SDE I (Java / Spring Boot) role.

HireFlow demonstrates the systems Sense job posts ask for: Spring modular services, multi-tenancy, Kafka event pipelines, MySQL + Redis, semantic candidate–job ranking, AI screening, outreach automation, and AWS-ready packaging — all free/local with simulated messaging (no paid APIs).

---

## Features

### Recruiter workspace
- JWT login with role-based access (`ADMIN`, `RECRUITER`)
- Multi-tenant isolation (every business table scoped by `tenant_id`)
- Jobs CRUD with skills, experience, location, description
- Ranked matched candidates with score + human-readable explanation (e.g. `4/5 skills match, 3 yrs exp`)
- Pipeline board with drag-and-drop stages: Applied → Contacted → Screened → Interview → Hired / Rejected
- Outreach campaigns over **SMS, Email, and WhatsApp** (mock providers) with per-channel templates (`{{firstName}}`, `{{jobTitle}}`, `{{company}}`)
- Automatic follow-ups when there is no reply
- **Talent rediscovery** on new jobs — past candidates ranked and one-click re-engagement campaign
- **Simulated AI voice screening** from the pipeline (transcript + score persisted on the candidate)
- **Realtime recruiter notifications** (SSE) for new applicants, replies, and booked interviews
- Analytics: response rate, time to hire, funnel drop-off
- **ATS-style CSV import** of candidates + **HMAC-signed outbound webhooks** for stage changes (with retries)

### Candidate experience
- Public careers page per tenant (`/careers/acme`)
- Apply with resume upload (PDF/text) — skills and years parsed locally
- AI screening chat (4–5 scored questions) protected by per-application access token
- Interview slot booking (no double booking) + reminders

### Backend showcase (Spring Boot)
- Modular monolith: jobs/candidates, matching, campaigns/messaging, scheduling, voice, rediscovery, webhooks, notifications
- Kafka (docker) with outbox, idempotent consumers, DLQ-oriented config; embedded event bus fallback
- MySQL + Flyway / H2 embedded; Redis / in-memory cache & rate limiting
- Pluggable local embeddings (hashing / TF-IDF-style) + cosine ranking
- Mock SMS / Email / WhatsApp providers that log messages into the UI
- Audit logs, validation, global errors, OpenAPI/Swagger

---

## Architecture

```mermaid
flowchart TB
  subgraph clients [Clients]
    RecruiterUI[Recruiter web UI]
    Careers[Public careers pages]
  end

  subgraph api [API]
    Spring[Spring Boot modular monolith]
    NextAPI[Next.js API - hosted / embedded fallback]
  end

  subgraph domain [Domain]
    Auth[Auth JWT RBAC]
    Jobs[Jobs + Rediscovery]
    Match[Matching embeddings]
    Pipe[Pipeline]
    Camp[Campaigns SMS Email WhatsApp]
    Voice[Voice screening]
    Msg[Mock messaging]
    Screen[Chat screening]
    Sched[Interview scheduling]
    Hooks[HMAC webhooks]
    Notify[SSE notifications]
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
  Spring --> Auth & Jobs & Match & Pipe & Camp & Voice & Msg & Screen & Sched & Hooks & Notify & Analytics
  NextAPI --> Auth & Jobs & Match & Pipe & Camp & Voice & Msg & Screen & Sched & Hooks & Notify & Analytics
  Spring --> MySQL
  Spring --> Redis
  Spring --> Outbox --> Kafka
  NextAPI --> MySQL
```

### Kafka event flow (docker profile)

```mermaid
sequenceDiagram
  participant API as API
  participant DB as MySQL
  participant OB as Outbox poller
  participant K as Kafka
  participant C as Idempotent consumer
  participant Mock as Mock SMS/Email/WhatsApp

  API->>DB: Business write + outbox row same TX
  OB->>DB: Claim pending outbox
  OB->>K: Publish event
  K->>C: At-least-once delivery
  C->>DB: INSERT processed_events UNIQUE
  alt first delivery
    C->>Mock: Send / side effects
  else duplicate
    C-->>C: Skip
  end
```

### Matching
Pluggable `EmbeddingProvider` (default local feature hashing) → cosine similarity blended with skill overlap and experience fit → explanation like `4/5 skills match, 4 yrs exp`.

### Multi-tenancy
Shared schema, `tenant_id` on every business table, JWT claim + interceptor/filters. Public careers resolve tenant by slug.

---

## Quick start

### Full stack (MySQL + Redis + Kafka)

```bash
docker compose up --build
# UI   http://localhost:3000
# API  http://localhost:8080  (Swagger: /swagger-ui.html)
```

### Spring Boot only (embedded H2 + in-memory bus)

```bash
cd backend
mvn spring-boot:run
# defaults to embedded profile — no Docker required
```

### Hosted-style Next.js demo (PGlite + in-memory bus)

```bash
cd web
npm install
npm run dev
# http://localhost:3000
# Demo password is runtime-generated — shown on the login page after seed
```

| Mode | Database | Events | Cache / rate limit |
|------|----------|--------|--------------------|
| `docker compose` | MySQL + Flyway | Kafka + outbox + DLT | Redis |
| Spring `embedded` | H2 | In-memory EventBus | Caffeine |
| `web/` demo | PGlite / Postgres | In-memory EventBus | In-memory |

---

## Demo credentials

**Spring Boot / docker-compose seed**

| Email | Password | Role |
|-------|----------|------|
| `recruiter@acme.com` | `Demo@12345` | RECRUITER |
| `admin@acme.com` | `Demo@12345` | ADMIN |
| `recruiter@brightlabs.com` | `Demo@12345` | RECRUITER |

Public careers: `/careers/acme`

**Next.js hosted demo:** accounts are the same emails; the password is generated at seed time and displayed on the login page (not hardcoded in source).

Seed size: **3 tenants**, **~20 jobs**, **~500 candidates**.

---

## Screenshots

![Login](docs/screenshots/01-login.png)

![Dashboard](docs/screenshots/02-dashboard.png)

![Jobs](docs/screenshots/03-jobs.png)

![Ranked matches](docs/screenshots/04-matches.png)

![Pipeline board](docs/screenshots/05-pipeline.png)

![Campaigns](docs/screenshots/06-campaigns.png)

![Analytics](docs/screenshots/07-analytics.png)

![Public careers](docs/screenshots/08-careers.png)

![AI screening](docs/screenshots/09-screening.png)

![Interview booking](docs/screenshots/10-interview.png)

---

## Deploy on Vercel (free Hobby demo)

The public demo is the Next.js app in `web/`. It runs on Vercel serverless with either **Neon Postgres** (recommended) or **PGlite under `/tmp`** (no DB env required).

### Dashboard settings

| Setting | Value |
|---------|--------|
| Framework Preset | **Next.js** |
| Root Directory | **`web`** |
| Install Command | `npm ci` (default from `web/vercel.json`) |
| Build Command | `npm run build` |
| Output | Next.js default (do not set a static output directory) |

Import https://github.com/kritikamodi-17/HireFlow → set Root Directory to `web` → Deploy.

### Environment variables

| Name | Required? | Purpose |
|------|-----------|---------|
| `DATABASE_URL` or `POSTGRES_URL` | Optional | Managed Postgres (Neon / Vercel Storage). Either name works. |
| `DATABASE_URL_UNPOOLED` or `POSTGRES_URL_NON_POOLING` | Optional | Prefer for migrations (Neon non-pooling). |
| `HIREFLOW_JWT_SECRET` or `JWT_SECRET` | Optional | JWT signing (≥16 chars). If unset, a key is generated and stored in `app_settings`. |
| `HIREFLOW_DEMO_PASSWORD` | Optional | Stable demo password (≥8 chars). If unset, generated at seed and shown on `/login`. |
| `HIREFLOW_SEED_CANDIDATES` | Optional | Override seed size (default 500 with Postgres; 80 on Vercel PGlite). |
| `PGLITE_DATA_DIR` | Optional | Override PGlite path (default `/tmp/hireflow-pglite` on Vercel). |

**No env vars are required for a working demo.** Without a DB URL the app uses PGlite on `/tmp`, migrates + seeds on cold start, and shows demo credentials on the login page (one-click login).

### Neon (recommended for a shared public demo)

1. In the Vercel project: **Storage → Create Database → Neon Postgres** (Hobby).
2. Vercel injects `DATABASE_URL` / `POSTGRES_URL` (and often unpooled variants).
3. Redeploy. On first request the app applies SQL migrations and seeds demo data idempotently (`schema_migrations` + empty-`tenants` gate).

### Behavior notes

- Build does **not** require a live database (migrate is best-effort in `postbuild` and retries at runtime).
- JWT / demo password secrets are generated at runtime when not provided via env (never commit `.env`).
- PGlite `/tmp` data is **per serverless instance** and ephemeral — seed uses **deterministic UUID v5 IDs** so JWTs from one isolate still see jobs/candidates on another; writes may still reset. Use Neon for durable shared data.
- Login page always shows demo emails + runtime password and a **One-click demo login** button.

---

## Tests & CI

```bash
cd backend && mvn -B test
cd web && npm run lint && npm test && npm run build
```

GitHub Actions runs two jobs on every push/PR to `main`:

| Job | What it runs |
|-----|----------------|
| **Backend (Maven)** | `mvn test` + package (Java 21, embedded profile) |
| **Web demo (Next.js)** | `npm ci`, `npm run lint`, `npm run build` |

The UI lives in `web/` (Next.js). There is no separate Vite frontend.

---

## AWS deployment notes

| Concern | Suggestion |
|---------|------------|
| Compute | ECS Fargate / EKS for the Spring JAR; CloudFront + S3 or ECS for the web UI |
| DB | RDS MySQL 8 (Multi-AZ), Flyway on boot |
| Cache | ElastiCache Redis |
| Messaging | Amazon MSK (Kafka) |
| Secrets | Secrets Manager / SSM for JWT and DB |
| Files | S3 for resume PDFs |
| Observability | CloudWatch + OpenTelemetry (`/actuator`) |

---

## Interview prep

See [`docs/RESUME_AND_INTERVIEW.md`](docs/RESUME_AND_INTERVIEW.md) for impact-style resume bullets and design Q&As (Kafka idempotency, DLQ, multi-tenancy, ranking, rate limiting, webhooks, scaling).

## License

MIT — portfolio / educational use.
