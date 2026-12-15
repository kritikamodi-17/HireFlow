# HireFlow web (hosted / embedded demo)

Next.js App Router UI + API with PGlite (local) or Postgres (`DATABASE_URL`).

```bash
npm install
npm run dev
```

Demo login emails: `recruiter@acme.com` / `admin@acme.com`.  
Password is **runtime-generated** and shown on the login page after seed (`GET /api/v1/auth/demo-info`).

This is the Grok Build / embedded data-plane fallback. The full Spring + Kafka + MySQL + Redis stack lives in `../backend` and `docker-compose.yml`.
