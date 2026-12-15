# Frontend

The primary UI lives in [`../web`](../web) (Next.js App Router).

That app:
- Runs standalone with an embedded PGlite/Postgres data plane for the hosted demo
- Can proxy to the Spring Boot API when `NEXT_PUBLIC_API_BASE_URL` / `HIREFLOW_USE_SPRING_API` is set in docker-compose

This folder is reserved for an optional Vite SPA if you prefer a static UI talking only to Spring Boot.
