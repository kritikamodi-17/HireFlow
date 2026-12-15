# HireFlow Web (Next.js demo)

Polished App Router demo of the HireFlow recruiting product. This is the **hosted / Grok Build** surface with an embedded data plane so it runs without Docker.

## Run locally

```bash
cd web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Demo credentials (also shown on `/login`):

- `recruiter@acme.com` / `Demo@12345`
- `admin@acme.com` / `Demo@12345`

Public careers: `/careers/acme`

Optional seed check:

```bash
npm run seed
```

## Embedded fallback vs Spring docker-compose

| Concern | This Next.js app (`web/`) | Full stack (docker-compose) |
| --- | --- | --- |
| API | Next.js Route Handlers under `/api/v1/...` | Spring Boot services |
| Database | **PGlite** when `DATABASE_URL` is unset; **Postgres** when set (Grok Build / publish-app) | MySQL via compose |
| Events | In-memory `EventBus` (message-requested → mock send → message-sent; follow-ups) | Kafka |
| Rate limiting | In-memory map | Redis |
| Messaging | Mock SMS/email rows in `message_logs` | External providers |
| Matching | Local TF-IDF / feature-hashing vectors + cosine similarity | Same product idea; service-side implementation |

On first authenticated/public API request, the app migrates (PGlite) and **seeds** if empty: 3 tenants (`acme`, `brightlabs`, `novahire`), ~20 jobs, ~500 candidates, applications across pipeline stages, and sample messages.

Trigger follow-ups immediately for demos:

```bash
curl -X POST http://localhost:3000/api/v1/internal/run-followups
```

## Build

```bash
npm run build
```

`cursor-app.json` declares `{ "database": "postgres" }` for publish-app. Migrations live in `migrations/` and also run via `scripts/migrate.mjs` when `DATABASE_URL` is present.
