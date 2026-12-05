# DGH Tech Solutions — Production Deployment Guide

Deploying to a **DigitalOcean Droplet** with Docker, automatic HTTPS, GitHub Actions CI/CD,
**Stripe** payments and **AWS S3** file storage.

> Values in `<angle brackets>` are yours to fill in. Never commit real secrets to Git.

---

## Contents

1. [Architecture](#1-architecture)
2. [Before you start — release blockers](#2-before-you-start--release-blockers)
3. [DigitalOcean Droplet](#3-digitalocean-droplet)
4. [Domain & DNS](#4-domain--dns)
5. [MongoDB Atlas](#5-mongodb-atlas)
6. [Stripe guide](#6-stripe-guide)
7. [AWS S3 guide](#7-aws-s3-guide)
8. [Environment files](#8-environment-files)
9. [GitHub Actions (CI/CD)](#9-github-actions-cicd)
10. [First deployment](#10-first-deployment)
11. [Go-live checklist](#11-go-live-checklist)
12. [Operations: logs, updates, rollback, backups](#12-operations)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Architecture

```
                        ┌──────────────────────── DigitalOcean Droplet (Docker) ────────────────────────┐
 Browser ── HTTPS ──▶   │  caddy :443/:80  ──▶  frontend (nginx :80)  ──┬── /api/*, /q/* ──▶ backend :8000 │
                        │  Let's Encrypt        Angular app (static)    └── everything else → index.html │
                        └─────────────────────────────────────────────────────────────┬─────────────────┘
                                                                                      │
                               MongoDB Atlas ◀────────────────────────────────────────┤
                               AWS S3 (private bucket, pre-signed URLs) ◀─────────────┤
                               Stripe API  ◀── checkout ── / ──▶ webhooks ─────────────┘
```

| Component | What it does |
|---|---|
| **caddy** | Terminates HTTPS, obtains/renews Let's Encrypt certificates automatically, redirects `www` → apex, adds HSTS. |
| **frontend** | nginx serving the Angular build; proxies `/api/` and `/q/` (QR redirects) to the backend. |
| **backend** | Node.js/Express API (port 8000, never exposed to the internet directly). |
| **MongoDB Atlas** | Database (managed, external). |
| **AWS S3** | Uploaded thumbnails and PDFs. The bucket is **private**; files are served through short-lived **pre-signed URLs**. |
| **Stripe** | Checkout for courses and study resources; webhooks confirm payments and refunds. |
| **GitHub Actions** | `CI` builds and tests every push/PR; `Deploy` builds Docker images, pushes them to Docker Hub and restarts the droplet — only after CI passes on `main`. |

---

## 2. Before you start — release blockers

These must be done before the first production deploy:

- [ ] **Commit the TypeScript code and the client lockfile.** The API's `.ts` sources and
      `dgh-tech-solutions-client/package-lock.json` were untracked in Git. CI and the deploy workflow build
      from the repository (`npm ci` needs the lockfile), so uncommitted files break the pipeline.
      In the `dghtechsolutions` folder: review `git status`, then `git add -A && git commit`
      (`.env` and `.env.production` are git-ignored — confirm with `git check-ignore -v dgh-tech-solutions-api/.env`).
- [ ] **Generate a strong `JWT_SECRET`** (it was empty in `.env.production`; the API refuses to start in
      production without one):
      `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`
- [ ] **Rotate the old admin password.** An earlier seed script with a hard-coded admin password is in
      Git history. If any live admin account still uses it, change it (Admin → profile menu → Change password).
- [ ] **Stripe live keys and webhook** — see [§6](#6-stripe-guide).
- [ ] **S3 bucket and IAM user** — see [§7](#7-aws-s3-guide) (optional: without it, uploads are disabled
      and admins paste image/PDF URLs instead).

---

## 3. DigitalOcean Droplet

### 3.1 Create the droplet
- **Image:** Ubuntu 24.04 LTS
- **Size:** Basic, **2 GB RAM / 1 vCPU** minimum (images are built in CI, not on the droplet). 4 GB if you
  expect heavy traffic.
- **Region:** close to your users (and ideally to your Atlas cluster / S3 region).
- **Authentication:** SSH key (not password).
- Enable **Monitoring** and (recommended) **Backups**.

### 3.2 Install Docker and harden the server
SSH in as root, then:

```bash
# Docker Engine + Compose plugin (official convenience script)
curl -fsSL https://get.docker.com | sh

# Deploy user that CI will SSH in as
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
mkdir -p /home/deploy/.ssh && cp ~/.ssh/authorized_keys /home/deploy/.ssh/
chown -R deploy:deploy /home/deploy/.ssh && chmod 700 /home/deploy/.ssh

# Firewall: SSH + HTTP + HTTPS only (the API port is never exposed)
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp
ufw --force enable

# App directory
mkdir -p /opt/dghtechsolutions/deploy /opt/dghtechsolutions/dgh-tech-solutions-api
chown -R deploy:deploy /opt/dghtechsolutions
```

Optional but recommended: disable root SSH login (`PermitRootLogin no` in `/etc/ssh/sshd_config`) and
install unattended security updates (`apt install unattended-upgrades`).

### 3.3 Deploy key for GitHub Actions
On your computer (not the server):

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/dgh_deploy -N ""
ssh-copy-id -i ~/.ssh/dgh_deploy.pub deploy@<droplet-ip>
```

The **private** key (`~/.ssh/dgh_deploy`) becomes the `DO_SSH_KEY` GitHub secret ([§9](#9-github-actions-cicd)).

---

## 4. Domain & DNS

At your DNS provider (or DigitalOcean → Networking → Domains):

| Type | Name | Value |
|---|---|---|
| A | `@` | `<droplet-ip>` |
| A | `www` | `<droplet-ip>` |

Wait until `dig +short dghtechsolutions.com` returns the droplet IP. Caddy requests certificates on first
start, so DNS must resolve and ports 80/443 must be open **before** the first `docker compose up`.

---

## 5. MongoDB Atlas

1. **Network Access** → add the droplet's public IP (avoid `0.0.0.0/0` in production).
2. **Database Access** → a dedicated user with `readWrite` on the application database only.
3. Copy the connection string into `MONGO_URI` ([§8](#8-environment-files)).
4. Turn on **Cloud Backup** (M10+) or at least scheduled exports for the free tier.

---

## 6. Stripe guide

### 6.1 How payments work in this app
| Flow | Stripe objects | Confirmed by |
|---|---|---|
| Paid course enrollment (self-paced or live) | Checkout Session, `metadata.type = course` | `checkout.session.completed` webhook (and the success page as a fallback) |
| Single study resource | Checkout Session, `metadata.resourceId` | `checkout.session.completed` webhook |
| Cart (several resources, optional coupon) | Checkout Session + a one-off Stripe coupon for the discount | `checkout.session.completed` webhook |
| Refund (issued in the Stripe Dashboard) | Charge | `charge.refunded` webhook — **full** refunds revoke access and free live-class seats; partial refunds keep access |

Fulfilment is idempotent: a repeated or retried webhook never grants access or seats twice. If the
database is unavailable while handling an event, the API answers `500` so Stripe retries automatically
(for up to 3 days).

### 6.2 Activate the account
Stripe Dashboard → **Activate payments**: business details, bank account for payouts, and **Settings →
Business → Public details** (business name, support e-mail, statement descriptor). Under **Settings →
Branding** upload your logo/colours — they appear on the Checkout page.

### 6.3 API keys
Developers → **API keys** (live mode toggle **off** for testing first, then **on**):

- `STRIPE_SECRET_KEY` = the **Secret key** (`sk_live_…`). The frontend never needs a Stripe key — Checkout
  is opened by redirect.
- *Optional, more secure:* create a **Restricted key** (`rk_live_…`) with only:
  | Resource | Permission | Used for |
  |---|---|---|
  | Checkout Sessions | **Write** | creating and verifying checkouts |
  | Coupons | **Write** | cart discounts |
  | Balance | Read | preflight check |
  | Webhook Endpoints | Read | preflight check |

### 6.4 Webhook endpoint
Developers → **Webhooks** → **Add endpoint**:

- **Endpoint URL:** `https://<your-domain>/api/payments/webhook` (must match `FRONTEND_URL`; use the apex
  domain, not `www`)
- **Events to send:**
  - `checkout.session.completed`
  - `charge.refunded`
- Save, then **Reveal signing secret** → `STRIPE_WEBHOOK_SECRET` (`whsec_…`).

Test mode and live mode have **separate** keys, endpoints and signing secrets — create the endpoint in
both modes if you test on the server.

### 6.5 Test before going live
Locally, with test keys and the [Stripe CLI](https://docs.stripe.com/stripe-cli):

```bash
stripe login
stripe listen --forward-to localhost:8000/api/payments/webhook   # prints a whsec_… for local .env
```

Test cards (any future expiry, any CVC): `4242 4242 4242 4242` succeeds · `4000 0000 0000 9995` declines ·
`4000 0025 0000 3155` requires 3-D Secure.

Checklist (test mode):
- [ ] Enroll in a paid course → redirected to Stripe → pay → lands on `/enrollment/success`, course shows
      in **My Courses**, admin **Enrollments** shows it Active with the amount.
- [ ] Buy a paid resource and a cart with a coupon → resources appear in **My Library**.
- [ ] Stripe Dashboard → Webhooks → endpoint → recent deliveries show **200** responses.
- [ ] Refund a test payment in full → access removed; a live-class seat is released.

### 6.6 Go live
1. Switch the Dashboard to **live mode**, create the live webhook endpoint ([§6.4](#64-webhook-endpoint)).
2. Put the live `STRIPE_SECRET_KEY` and live `STRIPE_WEBHOOK_SECRET` in the server's API `.env`.
3. `docker compose up -d backend` and run the preflight check ([§10.4](#104-run-the-preflight-check)).
4. Make one real small purchase and refund it.

### 6.7 Day-to-day
- **Refunds:** issue them in the Stripe Dashboard (Payments → payment → Refund). The webhook updates the
  app; you do not change status by hand.
- **Manual enrollments** (bank transfer, scholarships): Admin → Enrollments → Activate.
- **Failed webhook deliveries:** Dashboard → Webhooks → endpoint → *Resend*. Safe to resend.

---

## 7. AWS S3 guide

### 7.1 How storage works in this app
- Admins/publishers upload thumbnails (JPEG/PNG/WebP, ≤ 5 MB) and PDFs (≤ 50 MB). The **API** streams
  them to S3 under `thumbnails/…` and `pdfs/…` with the correct content type.
- The bucket stays **private**. Nothing is ever public-read.
- **Thumbnails** are shown via a stable URL on your own domain, `/api/upload/files/thumbnails/<file>`,
  which redirects to a fresh **pre-signed URL** (valid 1 hour).
- **PDFs** are only returned — as a pre-signed URL — to users who have access (bought it, it's free, or
  it's included in a course they're enrolled in). Lists never expose PDF locations.
- Browsers only read the redirected images/PDFs; there are no direct browser uploads, so **no bucket CORS
  configuration is needed**.

### 7.2 Create the bucket
S3 → **Create bucket**:
- **Name:** e.g. `dghtech-uploads-prod` (globally unique) → `AWS_S3_BUCKET`
- **Region:** e.g. `us-east-1` (or the region closest to the droplet) → `AWS_REGION`
- **Object Ownership:** ACLs disabled (bucket owner enforced)
- **Block all public access:** ✅ **On** (keep all four boxes checked)
- **Bucket Versioning:** optional (recommended: on, with a lifecycle rule to expire old versions after 30 days)
- **Default encryption:** SSE-S3 (default)

Optional lifecycle rule: expire objects under the `preflight/` prefix after 1 day (the preflight check
deletes its test file, this is just a safety net).

### 7.3 IAM user with least privilege
IAM → **Users** → Create user `dgh-api-uploads` (no console access) → **Attach policies directly** →
**Create policy** (JSON) — replace the bucket name:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AppUploads",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::dghtech-uploads-prod/*"
    }
  ]
}
```

Then the user → **Security credentials** → **Create access key** → *Application running outside AWS*:
- Access key ID → `AWS_ACCESS_KEY_ID`
- Secret access key → `AWS_SECRET_ACCESS_KEY` (shown once — store it in a password manager)

Rotate the key yearly (create the new key, update `.env`, restart, delete the old key).

### 7.4 Configure and verify
Add the four `AWS_*` values to the API `.env` ([§8](#8-environment-files)), restart the backend and run
the preflight check ([§10.4](#104-run-the-preflight-check)). It uploads a test file, reads it back through
a pre-signed URL, confirms the bucket is **not** publicly readable, and deletes the file.

Then in the app: Admin → Resources → edit a resource → upload a thumbnail and a PDF → save → open the
resource on the public site (thumbnail visible) and as a buyer (PDF opens in the viewer).

### 7.5 Alternative: DigitalOcean Spaces
Spaces is S3-compatible and lives next to the droplet. Create a Space (Restrict File Listing on, CDN off),
generate a Spaces access key, then set:

```
AWS_REGION=nyc3
AWS_S3_BUCKET=<space-name>
AWS_S3_ENDPOINT=https://nyc3.digitaloceanspaces.com
AWS_ACCESS_KEY_ID=<spaces key>
AWS_SECRET_ACCESS_KEY=<spaces secret>
```

---

## 8. Environment files

Two files live on the droplet under `/opt/dghtechsolutions` (both `chmod 600`, never in Git).

### 8.1 Stack settings — `/opt/dghtechsolutions/.env`
Template: [`deploy/stack.env.example`](deploy/stack.env.example)

| Variable | Example | Notes |
|---|---|---|
| `DOCKERHUB_USERNAME` | `dghtech` | Namespace CI pushes images to. |
| `IMAGE_TAG` | `latest` | Rewritten by each deploy to the commit SHA (enables rollback). |
| `DOMAIN` | `dghtechsolutions.com` | Apex domain, no `www`, no `https://`. |
| `ACME_EMAIL` | `you@example.com` | Let's Encrypt expiry notices. |

### 8.2 Application secrets — `/opt/dghtechsolutions/dgh-tech-solutions-api/.env`
Template: [`dgh-tech-solutions-api/.env.example`](dgh-tech-solutions-api/.env.example)

| Variable | Required | Production value |
|---|---|---|
| `NODE_ENV` | ✅ | `production` (also set by the image) |
| `PORT` | | `8000` |
| `MONGO_URI` | ✅ | Atlas connection string |
| `JWT_SECRET` | ✅ | 64 random bytes (hex). The API refuses to start with < 32 chars. |
| `JWT_EXPIRES_IN` | | `7d` |
| `FRONTEND_URL` | ✅ | `https://dghtechsolutions.com` — no trailing slash. CORS, Stripe redirects, absolute image URLs. |
| `STRIPE_SECRET_KEY` | for payments | `sk_live_…` or restricted `rk_live_…` |
| `STRIPE_WEBHOOK_SECRET` | for payments | `whsec_…` from the live endpoint |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_REGION` / `AWS_S3_BUCKET` | for uploads | All four or none (partial config stops the API at startup). |
| `AWS_S3_ENDPOINT` | | Only for DigitalOcean Spaces / other S3-compatible storage. |
| `TRUST_PROXY` | | Set by docker-compose to `2` (Caddy → nginx). Don't change unless you change the proxy chain. |
| `PUBLIC_API_URL` | | Only if the API is on a different origin than the site (not the case here). |

`SERVER_URL` from older `.env` files is no longer used and can be removed.

The API validates its configuration at startup and logs clear `[config]` errors/warnings (without
printing secrets).

---

## 9. GitHub Actions (CI/CD)

### 9.1 What runs
| Workflow | Trigger | Steps |
|---|---|---|
| **CI** (`.github/workflows/ci.yml`) | every push and PR to `main` | API: `npm ci`, `npm audit` (high), TypeScript build, integration tests against a MongoDB service · Client: `npm ci`, unit tests (headless Chrome), production build · PRs only: build both Docker images |
| **Deploy** (`.github/workflows/deploy.yml`) | CI succeeded for a push to `main` | Build & push `dgh-backend` and `dgh-frontend` images tagged `latest` and `<commit-sha>` → copy `docker-compose.yml` + `deploy/Caddyfile` to the droplet → set `IMAGE_TAG=<sha>` → `docker compose pull && up -d` → wait for the backend health check → optional public HTTPS smoke test |

A failing CI run never deploys; a failed health check fails the deploy and prints the rollback command.

### 9.2 Repository secrets
GitHub → repository → **Settings → Secrets and variables → Actions**:

| Secret | Value |
|---|---|
| `DOCKERHUB_USERNAME` | Docker Hub username |
| `DOCKERHUB_TOKEN` | Docker Hub → Account settings → **Personal access tokens** (Read & Write) |
| `DO_HOST` | Droplet IP (or domain) |
| `DO_USER` | `deploy` |
| `DO_SSH_KEY` | Contents of the private key `~/.ssh/dgh_deploy` |

**Variables** tab: `PUBLIC_URL` = `https://dghtechsolutions.com` (enables the post-deploy smoke test).

### 9.3 Environment protection (recommended)
Settings → **Environments** → `production` → add yourself as a **required reviewer** to approve each
production deploy.

### 9.4 Private images
If the Docker Hub repositories are private, log the droplet in once:
`docker login -u <dockerhub-username>` (as the `deploy` user, with an access token with Read permission).

---

## 10. First deployment

### 10.1 Put the stack config on the droplet
From your computer, in the repository root:

```bash
scp docker-compose.yml deploy@<droplet-ip>:/opt/dghtechsolutions/
scp deploy/Caddyfile   deploy@<droplet-ip>:/opt/dghtechsolutions/deploy/
```

(Later deploys copy these automatically.)

### 10.2 Create the two `.env` files on the droplet
```bash
ssh deploy@<droplet-ip>
cd /opt/dghtechsolutions
nano .env                              # stack settings, §8.1
nano dgh-tech-solutions-api/.env       # application secrets, §8.2
chmod 600 .env dgh-tech-solutions-api/.env
```

### 10.3 Push to `main`
Push (or merge) to `main`. Watch **Actions**: CI → Deploy. The first Caddy start obtains certificates
(takes ~30 s). Then open `https://<your-domain>`.

Manual alternative on the droplet: `docker compose pull && docker compose up -d`.

### 10.4 Run the preflight check
```bash
cd /opt/dghtechsolutions
docker compose exec backend npm run preflight
```

Expected: `✔ PASS` for env, MongoDB, Stripe key + webhook endpoint, S3 upload / pre-signed download /
private bucket. It exits non-zero if anything required fails.

### 10.5 Admin account
The production database already holds your admin account. Do **not** run `npm run seed` against
production — it wipes admin users and site content (it refuses non-local databases unless explicitly
overridden). To add publishers, use Admin → Publishers.

---

## 11. Go-live checklist

- [ ] `https://<domain>` loads with a valid certificate; `http://` and `www.` redirect to `https://<domain>`
- [ ] `https://<domain>/api/health` → `{"success":true,"db":"connected"}`
- [ ] `docker compose exec backend npm run preflight` → all required checks pass
- [ ] Admin login works; dashboard numbers load
- [ ] Upload a thumbnail + PDF; the thumbnail shows publicly; the PDF opens for a buyer only
- [ ] Live Stripe: one real purchase → access granted; webhook delivery **200**; full refund → access removed
- [ ] A QR code link `https://<domain>/q/<slug>` redirects
- [ ] Contact form submission arrives in Admin → Messages
- [ ] Mobile: workspace calendar, course pages, checkout
- [ ] Uptime monitoring on `/api/health` (DigitalOcean Uptime, UptimeRobot, …)

---

## 12. Operations

```bash
cd /opt/dghtechsolutions

docker compose ps                         # status + health
docker compose logs -f backend            # API logs (admin actions are logged as JSON lines with "audit":true)
docker compose logs -f caddy              # certificates / HTTPS
docker compose restart backend            # after editing dgh-tech-solutions-api/.env
docker compose up -d                      # apply compose/.env changes
```

**Rollback** (each deploy records the previous version in `.env`):
```bash
grep IMAGE_TAG .env                       # IMAGE_TAG=<current>, PREVIOUS_IMAGE_TAG=<previous>
sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=<previous-sha>/" .env
docker compose pull && docker compose up -d
```
Every image is also kept on Docker Hub under its commit SHA.

**Certificates** renew automatically (Caddy). Keep the `caddy_data` volume — deleting it forces
re-issuance and can hit Let's Encrypt rate limits.

**Backups:** MongoDB Atlas backups (database), S3 versioning (files), droplet backups (config). The
droplet holds no application data besides the two `.env` files — keep a copy in a password manager.

**Logs** are rotated by Docker (10 MB × 5 files per container).

**Updates:** OS — `apt update && apt upgrade` monthly (or unattended-upgrades). App — merge to `main`.

---

## 13. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Site not reachable, Caddy logs show ACME/challenge errors | DNS not pointing at the droplet yet, or ports 80/443 closed (`ufw status`). Fix, then `docker compose restart caddy`. |
| `502 Bad Gateway` | Backend not running or unhealthy: `docker compose ps`, `docker compose logs backend`. Usually a config error (see `[config] error:` lines) or Atlas IP allow-list. |
| Backend exits with `[config] Refusing to start` | Missing/short `JWT_SECRET`, missing `FRONTEND_URL`, or partial `AWS_*` config. |
| `MongoDB connection error` | Droplet IP not in Atlas Network Access, or wrong credentials in `MONGO_URI`. |
| Payment succeeded but no access | Stripe → Webhooks → endpoint → deliveries: `400` = wrong `STRIPE_WEBHOOK_SECRET` (test vs live?) or wrong URL; `500` = processing error, check backend logs, then *Resend*. |
| Checkout says "Payment is temporarily unavailable" | Invalid/missing `STRIPE_SECRET_KEY` (backend logs `Stripe checkout error`). |
| Upload says "File uploads are not configured" | `AWS_*` variables not set — expected when S3 is intentionally off. |
| Upload fails with `AccessDenied` | IAM policy bucket name/ARN mismatch, or wrong region. Run the preflight check. |
| Thumbnails broken after upload | Check `/api/upload/files/thumbnails/<file>` returns `302`. If `503`, S3 isn't configured on the backend. |
| PDF downloads instead of opening | Files uploaded before this release were stored as `application/octet-stream`; re-upload the PDF. |
| Everyone gets "Too many requests" | `TRUST_PROXY` not matching the proxy chain (must be `2` with Caddy → nginx). |
| Deploy job fails at "Copy stack config" / SSH | `DO_HOST`/`DO_USER`/`DO_SSH_KEY` secrets, or the deploy key isn't in `/home/deploy/.ssh/authorized_keys`. |
| `docker compose pull` → `pull access denied` | Private Docker Hub repos: `docker login` on the droplet ([§9.4](#94-private-images)). |
