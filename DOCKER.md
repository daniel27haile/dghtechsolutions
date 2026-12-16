# Docker — DGH Tech Solutions

> **Production deployment (DigitalOcean, HTTPS, Stripe, S3, CI/CD): see [DEPLOYMENT.md](DEPLOYMENT.md).**
> This page covers running the same Docker stack on your own machine.

## Architecture

```
Browser ─▶ caddy :443 (HTTPS) ─▶ frontend/nginx :80 ─┬─ /api/*, /q/* ─▶ backend :8000 (internal)
                                                    └─ /*            ─▶ Angular app (index.html)
```

MongoDB is external (Atlas, or a local `mongod`). No database container is included.

## Prerequisites

- Docker Engine 24+ with the Compose plugin (`docker compose`, not `docker-compose`)
- `dgh-tech-solutions-api/.env` — copy from `dgh-tech-solutions-api/.env.example` and fill it in.
  For local Docker use `FRONTEND_URL=https://localhost`. Use a **development/test database**, never production.

## Run locally

```bash
docker compose up --build          # first run / after code changes
docker compose up -d               # start in the background
```

Open **https://localhost**. Caddy serves `localhost` with its own locally-trusted certificate; your
browser may ask you to accept it the first time (or run `docker compose exec caddy caddy trust`).

## Everyday commands

```bash
docker compose ps                      # status and health
docker compose logs -f backend         # API logs (also: frontend, caddy)
docker compose up -d --force-recreate backend   # after editing dgh-tech-solutions-api/.env
                                       # (`restart` keeps the old environment: it doesn't re-read .env)
docker compose up -d --build frontend  # rebuild one service
docker compose down                    # stop everything
curl -k https://localhost/api/health   # → {"success":true,"db":"connected",...}
docker compose exec backend node dist/scripts/preflight.js   # verify MongoDB / Stripe / S3 configuration
```

## Images

| Service | Image | Notes |
|---|---|---|
| backend | `${DOCKERHUB_USERNAME}/dgh-backend:${IMAGE_TAG}` | Node 22 Alpine, runs as the non-root `node` user, health check on `/api/health`. `.env` is never baked in. |
| frontend | `${DOCKERHUB_USERNAME}/dgh-frontend:${IMAGE_TAG}` | Multi-stage: Angular build on Node 22 → nginx 1.27 Alpine. |
| caddy | `caddy:2.8-alpine` | HTTPS, HTTP/3, `www` → apex redirect, HSTS. Config: `deploy/Caddyfile`. |

`IMAGE_TAG` defaults to `latest`; CI tags every image with the commit SHA as well (used for rollbacks).

## Local development without Docker

```bash
cd dgh-tech-solutions-api && npm run dev       # API on :8000
cd dgh-tech-solutions-client && npm start      # Angular on :4200 (talks to http://localhost:8000/api)
```
