# DGH Tech Solutions — Production Deployment Guide

One **DigitalOcean Droplet** running Docker (Caddy → nginx → Node API), **MongoDB Atlas**, a private
**AWS S3** bucket, **Stripe**, **Cloudflare** in front, and **GitHub Actions** for CI/CD.
Built to run for **about $13–17 a month** at launch without cutting corners on security or data safety.

> Values in `<angle brackets>` are yours to fill in. Never commit real secrets to Git.
> Prices and free-plan limits were checked in **December 2026**. Providers change them: confirm on
> the linked pricing pages before you rely on a number.

---

## Contents

1. [Architecture](#1-architecture)
2. [Costs: free-first plan](#2-costs-free-first-plan)
3. [Before you start: release blockers](#3-before-you-start-release-blockers)
4. [DigitalOcean Droplet](#4-digitalocean-droplet)
5. [Domain, DNS and Cloudflare](#5-domain-dns-and-cloudflare)
6. [MongoDB Atlas (M0)](#6-mongodb-atlas-m0)
7. [Stripe](#7-stripe)
8. [AWS S3](#8-aws-s3)
9. [Environment files](#9-environment-files)
10. [GitHub Actions (CI/CD)](#10-github-actions-cicd)
11. [First deployment](#11-first-deployment)
12. [Operations: deploys, rollback, updates](#12-operations-deploys-rollback-updates)
13. [Backups and restore](#13-backups-and-restore)
14. [Monitoring (free)](#14-monitoring-free)
15. [Security checklist](#15-security-checklist)
16. [Traffic spikes and capacity](#16-traffic-spikes-and-capacity)
17. [Testing without a staging server](#17-testing-without-a-staging-server)
18. [Disaster recovery](#18-disaster-recovery)
19. [Troubleshooting](#19-troubleshooting)
20. [Checklists: pre-launch and post-launch](#20-checklists-pre-launch-and-post-launch)
21. [Scaling later](#21-scaling-later)

---

## 1. Architecture

```
 Visitor ─ HTTPS ─▶ Cloudflare (free) ─▶ ┌──────────── DigitalOcean Droplet (Docker Compose) ────────────┐
                    CDN, DDoS, TLS       │ caddy :443 ─▶ frontend (nginx :80) ─┬─ /api/*, /q/* ─▶ backend │
                                         │ Let's Encrypt  Angular app (static) └─ else → index.html  :8000 │
                                         └──────────────────────────────────────────────────┬─────────────┘
                                                                                            │
          MongoDB Atlas M0 ◀──────────────────────────────────────────────────────────────┤
          AWS S3, private (uploads via pre-signed URLs; encrypted DB backups) ◀───────────┤
          Stripe (checkout redirect; signed webhooks back to /api/payments/webhook) ◀──────┘

 GitHub Actions: CI (tests, secret scan) → Deploy (build, Trivy scan, push to Docker Hub, SSH deploy,
                 health checks, automatic rollback)
 Cron on the droplet: nightly encrypted mongodump → S3 (pings healthchecks.io)
```

| Component | What it does |
|---|---|
| **Cloudflare** (free) | DNS, CDN for static files, DDoS protection, TLS to visitors. Optional but recommended. |
| **caddy** | HTTPS with automatic Let's Encrypt certificates, `www` → apex redirect, HSTS. Trusts `X-Forwarded-For` only from Cloudflare's IPs. |
| **frontend** | nginx serving the Angular build (long cache for hashed files and `/assets/vendor/`, `no-cache` for `index.html`) and proxying `/api/` and `/q/` to the backend. Security headers and a baseline CSP. |
| **backend** | Node 22 / Express API, runs as the non-root `node` user, never exposed to the internet directly. |
| **MongoDB Atlas** | Database. M0 (free) at launch, see [§6](#6-mongodb-atlas-m0). |
| **AWS S3** | Thumbnails, PDFs and the encrypted database backups. The bucket is private; files are served through short-lived pre-signed URLs. |
| **Stripe** | Checkout for courses and study resources. Webhooks (signature-checked, idempotent) confirm payments and refunds. |
| **In the browser** | Code exercises and playgrounds (JavaScript, TypeScript, Python via Pyodide, PostgreSQL via PGlite, React, HTML/CSS, design canvas) run on the visitor's machine, not the server. The client build downloads the Python data-library wheels (NumPy, pandas, Matplotlib, scikit-learn; about 36 MB, SHA-256 checked) from the Pyodide CDN, so the frontend image is that much larger and the build needs network access. |

---

## 2. Costs: free-first plan

### 2.1 What you pay each month

| Service | Previous guide | Recommended now | Fixed / month | Usage-based charges | Free-plan limits that matter | Upgrade when |
|---|---|---|---|---|---|---|
| [DigitalOcean Droplet](https://www.digitalocean.com/pricing/droplets) | 4 GB / 2 vCPU for launch | **Basic 2 GB / 1 vCPU**; resize to 4 GB / 2 vCPU only around a planned promotion | **≈ $12** (≈ $24 at 4 GB) | Outbound transfer above the plan's allowance, per GB | — | CPU > 70% at busy hours for a week, or memory > 80% ([§21](#21-scaling-later)) |
| DigitalOcean Monitoring | "enable" | Metrics agent + alert policies | $0 | — | — | — |
| DigitalOcean Backups | recommended | **Off** (the droplet holds no data; see [§18.2](#182-the-droplet-is-gone)) | $0 (weekly would be +20%) | — | — | If you start keeping data on the droplet |
| [MongoDB Atlas](https://www.mongodb.com/pricing) | M10+ | **M0 Free** | $0 | — | 512 MB (data + indexes), 500 connections, 100 ops/s, **no Atlas backups** | See [§6.4](#64-when-to-upgrade) |
| [Cloudflare](https://www.cloudflare.com/plans/) | optional | **Free plan** | $0 | — | 100 MB per request (uploads here max 50 MB); 100 s proxy timeout; a limited number of cache rules | Only if you need paid WAF/image features (not now) |
| Caddy + Let's Encrypt | — | as is | $0 | — | Let's Encrypt rate limits (keep the `caddy_data` volume) | — |
| [GitHub Actions](https://docs.github.com/billing/managing-billing-for-github-actions/about-billing-for-github-actions) | — | CI + deploy + Dependabot PRs | $0 | Minutes above the free allowance (private repos only) | Private repo on GitHub Free: 2,000 min/month. A CI + deploy run takes roughly 10–15 min | If you regularly exceed the minutes |
| [Docker Hub](https://www.docker.com/pricing/) Personal | — | **`dgh-backend` private, `dgh-frontend` public** | $0 | — | **1 private repository**; pull rate limits; small private storage quota | If you need more private repos |
| [AWS S3](https://aws.amazon.com/s3/pricing/) | — | as is + lifecycle rules ([§8.5](#85-lifecycle-rules-and-cost-alerts)) | — | $0.023/GB-month storage (us-east-1), requests, transfer out above **100 GB/month free** (all AWS combined) then ~$0.09/GB | — | — |
| [Amazon SES](https://aws.amazon.com/ses/pricing/) | — | Announcement emails to opted-in learners ([§8.7](#87-announcement-emails-amazon-ses)) | $0 | $0.10 per 1,000 emails | Sandbox until production access is approved | — |
| [healthchecks.io](https://healthchecks.io/pricing/) | — | Backup dead-man's switch | $0 | — | Hobbyist: 20 checks | — |
| [UptimeRobot](https://uptimerobot.com/pricing/) | — | Uptime check on `/api/health` | $0 | — | 50 monitors, 5-minute interval. Read the current terms for commercial use (reports conflict) | — |
| [Stripe](https://stripe.com/pricing) | — | as is | $0 | Per successful charge (US cards: 2.9% + 30¢). Processing fees are **not** returned on refunds | — | — |
| Sentry | — | **Not added yet** ([§14.6](#146-error-tracking-sentry-later)) | $0 | — | Developer plan: 5,000 errors/month, 1 user | When you want alerts on front-end errors |

**Estimated total: about $13–17 / month** (droplet ≈ $12 + S3 ≈ $1–5), **≈ $25–29** in a month you run
the 4 GB droplet for a promotion. **Not included:** domain renewal (≈ $10–15 a year), Stripe fees, taxes,
and bandwidth or S3 usage beyond the estimates. None of the usage-based services are "free": they're free
up to a limit, and the alerts in [§8.5](#85-lifecycle-rules-and-cost-alerts) and [§14](#14-monitoring-free)
tell you before you pass it.

### 2.2 What not to buy yet
Atlas M10, Cloudflare Pro, managed Redis, Kubernetes, a second droplet or a load balancer, a staging
droplet, paid monitoring or logging, paid code-execution APIs. The app doesn't need them at launch:
code runs in the browser, public reads are cached in memory, and one droplet handles several hundred
people browsing at the same moment ([§16](#16-traffic-spikes-and-capacity)). Upgrade one service at a
time when its trigger in [§21](#21-scaling-later) fires.

---

## 3. Before you start: release blockers

- [ ] **Commit the code and lockfiles.** CI and deploy build from the repository (`npm ci` needs the
      lockfiles). In `dghtechsolutions`: review `git status`, commit on a branch, merge to `main`.
      `.env`, `backup.env`, backup archives and keys are git-ignored. Confirm with
      `git check-ignore -v dgh-tech-solutions-api/.env`.
- [ ] **Generate a strong `JWT_SECRET`.** It was empty in `.env.production`; the API refuses to start in
      production without 32+ characters:
      `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`
- [ ] **Rotate the old admin password.** An earlier seed script with a hard-coded admin password is in Git
      history. Treat that password as public. If any live admin account still uses it, change it now
      (Admin → profile menu → Change password). If you can't sign in, reset it on the droplet:
      `docker compose exec backend node dist/scripts/reset-admin-password.js <admin-email>`. It changes only
      that account's password, asks for the new one at a hidden prompt and never prints it. Rotating
      `JWT_SECRET` afterwards signs everyone out, which also ends any session opened with the old password.
- [ ] **Docker Hub visibility.** Make `dgh-backend` the private repository (it contains the server code).
      `dgh-frontend` can be public: it only holds the static files every visitor downloads anyway.
- [ ] **Stripe live keys and webhook**: [§7](#7-stripe).
- [ ] **S3 bucket, IAM users and lifecycle rules**: [§8](#8-aws-s3). Without S3, uploads are disabled
      and admins paste image/PDF URLs instead.
- [ ] **Backups configured and one restore tested**: [§13](#13-backups-and-restore). Required with M0, which has no backups of its own.

---

## 4. DigitalOcean Droplet

### 4.1 Create the droplet
- **Image:** Ubuntu 24.04 LTS
- **Size:** Basic **2 GB RAM / 1 vCPU** (≈ $12). Images are built in CI, so the droplet only runs them. The API
  used ~125 MB of memory under load; CPU is what runs out first ([§16](#16-traffic-spikes-and-capacity)).
  Resize to 4 GB / 2 vCPU before a promotion and back afterwards ("CPU and RAM only", so it can be undone).
- **Region:** close to your users and to your Atlas cluster and S3 bucket (same cloud region if you can).
- **Authentication:** SSH key only.
- **Monitoring:** on (free). **Backups:** off (see the cost table).

### 4.2 Install Docker and harden the server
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

# Security updates, backups tool (age) and the app directory
apt update && apt install -y unattended-upgrades age
mkdir -p /opt/dghtechsolutions/deploy/backup /opt/dghtechsolutions/dgh-tech-solutions-api /var/backups/dgh
chown -R deploy:deploy /opt/dghtechsolutions /var/backups/dgh

# Free metrics for the DigitalOcean graphs and alerts (skip if you ticked Monitoring at creation)
curl -sSL https://repos.insights.digitalocean.com/install.sh | bash
```

Then disable root and password SSH logins: in `/etc/ssh/sshd_config` set `PermitRootLogin no` and
`PasswordAuthentication no`, then `systemctl reload ssh`. Test a new SSH session as `deploy` **before**
closing the root one.

**Swap (recommended on 2 GB):** a small swap file prevents the kernel from killing a container during a
short memory spike:
```bash
fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### 4.3 Resource limits already in `docker-compose.yml`
| Container | Memory limit | Why |
|---|---|---|
| backend | 1 GB | Measured ~125 MB plus up to 40 MB of PDF previews; the ceiling only stops a runaway process. |
| frontend (nginx) | 256 MB | Static files. |
| caddy | 256 MB | TLS proxy. |

All three restart automatically (`restart: unless-stopped`), logs rotate at 10 MB × 5 files per container
(≤ 150 MB in total), and the backend has a health check that includes the database connection. Raise the
limits if you resize the droplet; never set them below the measured numbers.

### 4.4 Deploy key for GitHub Actions
On your computer (not the server):

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/dgh_deploy -N ""
ssh-copy-id -i ~/.ssh/dgh_deploy.pub deploy@<droplet-ip>
```

The **private** key (`~/.ssh/dgh_deploy`) becomes the `DO_SSH_KEY` GitHub secret ([§10](#10-github-actions-cicd)).

---

## 5. Domain, DNS and Cloudflare

### 5.1 DNS records
At Cloudflare (recommended) or your DNS provider:

| Type | Name | Value | Cloudflare proxy |
|---|---|---|---|
| A | `@` | `<droplet-ip>` | DNS only (grey) until Caddy has its certificate, then Proxied (orange) |
| A | `www` | `<droplet-ip>` | same |

Caddy requests certificates on first start, so DNS must resolve and ports 80/443 must be open **before**
the first `docker compose up`. Wait until `dig +short dghtechsolutions.com` returns the droplet IP.

### 5.2 Cloudflare Free setup
1. Add the site in Cloudflare (Free plan) and switch the domain's nameservers to Cloudflare's at your registrar.
2. Create the two A records **DNS only**. After `docker compose logs caddy` shows "certificate obtained
   successfully", switch both to **Proxied**.
3. **SSL/TLS → Overview → Full (strict).** Caddy has a real Let's Encrypt certificate, so strict works.
   Never use Flexible: it sends traffic from Cloudflare to the droplet unencrypted.
   Leave **Always Use HTTPS** off: Caddy already redirects to HTTPS, and certificate renewals need plain HTTP to reach it.
4. **Caching → Cache Rules** (the two rules cover separate paths, so their order doesn't matter):
   - *Bypass private and dynamic paths:* URI path starts with `/api/` **or** `/q/` → **Bypass cache**.
     This covers authentication, payments, webhooks, learner data and pre-signed file redirects.
   - *Static assets:* URI path starts with `/assets/` → **Eligible for cache**, edge TTL "Use cache-control
     header if present". Engines (Pyodide `.wasm`/`.data`, PGlite, Monaco) are under `/assets/vendor/` with
     a year-long `immutable` header. By default Cloudflare doesn't cache `.wasm`, `.data` or `.json`, and this rule fixes that.
   - Hashed bundles at the site root (`main-<hash>.js`, `styles-<hash>.css`, fonts) are cached by default
     because of their extensions. `index.html` is sent `no-cache`, so new deploys appear at once.
5. **Security (free features):** leave the free managed rules on and set **Security level** to Medium.
   Leave **Bot Fight Mode off**: on the Free plan it can't be bypassed for specific paths, so it can
   challenge Stripe's webhook calls (customers pay but don't get access until Stripe's retries get
   through) and uptime monitors. Optional: a free rate-limiting rule on `/api/users/login` and
   `/api/auth/login` (the API already limits these to 10 tries per 15 minutes per IP).
6. **Speed:** Brotli compression is on by default. Leave Rocket Loader **off**: it rewrites scripts and breaks Angular.
7. **Check that real visitor IPs reach the API.** Run
   `curl -sI https://<domain>/api/settings | grep -i ratelimit-remaining` from two different networks (laptop
   and phone hotspot). Each should count down separately from about 1000. If they share one count, check
   `TRUST_PROXY` (must be 3) and the Cloudflare list in `deploy/Caddyfile`.
8. Twice a year, compare `trusted_proxies` in `deploy/Caddyfile` with https://www.cloudflare.com/ips/.

**Never cached anywhere:** `/api/*` responses for signed-in users, payment and webhook endpoints, and PDF
pre-signed URLs. The API's in-memory cache only stores anonymous public reads, never signed-in requests
(covered by tests).

---

## 6. MongoDB Atlas (M0)

### 6.1 Why M0 is enough at launch
- **Compatible:** the app uses no transactions, server-side JavaScript, `$out`/`$merge`, change streams or
  Atlas Search, none of which M0 restricts for this app. Text and compound indexes work on M0.
- **Light on the database:** code runs in the browser, and anonymous public reads are served from
  memory for 30 s. Most database work comes from signed-in learners and the one analytics write per page view.
- **Analytics stay small:** page-visit rows no longer store the raw user-agent string (only device and
  browser, which is all the dashboard shows), and a duplicate index was removed. A visit is now roughly
  200–300 bytes with indexes. At 1,000 page views a day that's about 100 MB a year.

### 6.2 M0 limits (December 2026, from MongoDB's docs and third-party summaries)
| Limit | M0 |
|---|---|
| Storage | 512 MB, data **plus indexes** |
| Connections | 500 |
| Throughput | 100 operations per second; above it Atlas throttles |
| Backups | **None** (no snapshots, no point-in-time restore). Use [§13](#13-backups-and-restore). |
| Other | One M0 per project; shared CPU/RAM; network throughput limits; paused after a long period with no connections (irrelevant while the API is running) |

### 6.3 Set it up
1. Create an **M0** cluster in the same cloud region as the droplet (or the nearest one).
2. **Network Access:** add the droplet's public IP. Avoid `0.0.0.0/0`.
3. **Database Access:** two users, each with a long random password:
   - `dgh-app`: `readWrite` on the app database only. Goes into `MONGO_URI` ([§9](#9-environment-files)).
   - `dgh-backup`: built-in `read` on the app database only. Goes into `backup.env` ([§13](#13-backups-and-restore)).
4. **Alerts (free):** Project → Alerts → add alerts for *Logical size > 400 MB* (if your tier offers it)
   and *Connections > 400*, sent by e-mail.
5. **One-time index cleanup** (saves space). An older version created a duplicate timestamp index on page
   visits. In Atlas → Collections → `pagevisits` → Indexes, delete **`timestamp_1`** and keep `timestamp_-1`. The
   app doesn't recreate it. Optional and safe to skip.

Connection pooling: the API opens one Mongoose connection pool per process (default up to 100
connections, opened only as needed). One API container stays far below M0's 500.

### 6.4 When to upgrade
Check **Atlas → Metrics** monthly. Upgrade when any of these holds for a week, not because of a single spike:

| Signal | Move to |
|---|---|
| Data + indexes > **400 MB** (80% of 512 MB) | **Flex** (5 GB included; ≈ $8–30/month, capped at $30) |
| Opcounters regularly near **100/s**, or throttling / slow-request lines in the API logs that trace to the database | Flex |
| You want managed backups instead of (or as well as) the mongodump job | Flex or M10 |
| Flex's limits (500 ops/s hard cap) are reached, or you need point-in-time recovery, dedicated performance or private networking | **M10** (dedicated) |

Upgrading M0 → Flex is done in the Atlas UI (it asks for a payment method). Take a fresh backup first.
Nothing in the app changes: same connection string format. Never upgrade automatically.

---

## 7. Stripe

### 7.1 How payments work in this app
| Flow | Stripe objects | Confirmed by |
|---|---|---|
| Paid course enrollment (self-paced or live) | Checkout Session, `metadata.type = course` | `checkout.session.completed` webhook (and the success page as a fallback) |
| Single study resource | Checkout Session, `metadata.resourceId` | `checkout.session.completed` webhook |
| Cart (several resources, optional coupon) | Checkout Session + a one-off Stripe coupon for the discount | `checkout.session.completed` webhook |
| Refund (issued in the Stripe Dashboard) | Charge | `charge.refunded` webhook. **Full** refunds revoke access and free live-class seats; partial refunds keep access |

Webhooks are signature-verified (`STRIPE_WEBHOOK_SECRET`), and fulfilment is idempotent: a repeated or
retried webhook never grants access or seats twice. If the database is unavailable while handling an
event, the API answers `500` so Stripe retries automatically (for up to 3 days).

### 7.2 Activate the account
Stripe Dashboard → **Activate payments**: business details, bank account for payouts, and **Settings →
Business → Public details** (business name, support e-mail, statement descriptor). Under **Settings →
Branding** upload your logo and colours for the Checkout page.

### 7.3 API keys
Developers → **API keys**. Test mode first; live mode only when going live.

- `STRIPE_SECRET_KEY` = the **Secret key** (`sk_test_…` / `sk_live_…`). The frontend never needs a Stripe
  key: Checkout opens by redirect.
- *More secure:* a **Restricted key** (`rk_live_…`) with only:
  | Resource | Permission | Used for |
  |---|---|---|
  | Checkout Sessions | **Write** | creating and verifying checkouts |
  | Coupons | **Write** | cart discounts |
  | Balance | Read | preflight check |
  | Webhook Endpoints | Read | preflight check |

### 7.4 Webhook endpoint
Developers → **Webhooks** → **Add endpoint**:

- **URL:** `https://<your-domain>/api/payments/webhook` (apex domain, matching `FRONTEND_URL`)
- **Events:** `checkout.session.completed`, `charge.refunded`
- Save, then **Reveal signing secret** → `STRIPE_WEBHOOK_SECRET` (`whsec_…`).
- Make sure the account e-mail is current: Stripe e-mails you when an endpoint keeps failing.

Test mode and live mode have **separate** keys, endpoints and signing secrets.

### 7.5 Test everything in test mode
All payment and refund testing happens in **test mode** (sandbox), locally ([§17](#17-testing-without-a-staging-server))
with the [Stripe CLI](https://docs.stripe.com/stripe-cli):

```bash
stripe login
stripe listen --forward-to localhost:8000/api/payments/webhook   # prints a whsec_… for the local .env
```

Test cards (any future expiry, any CVC): `4242 4242 4242 4242` succeeds · `4000 0000 0000 9995` declines ·
`4000 0025 0000 3155` requires 3-D Secure.

- [ ] Enroll in a paid course → pay → lands on `/enrollment/success`; the course shows in **My Courses**; admin **Enrollments** shows it Active.
- [ ] Buy a paid resource and a cart with a coupon → resources appear in **My Library**.
- [ ] Stripe → Webhooks → endpoint → recent deliveries show **200**.
- [ ] Refund a test payment in full (`stripe` Dashboard, test mode) → access removed; a live-class seat is released.
- [ ] Resend a delivered event → nothing is granted twice.

### 7.6 Go live
1. Switch the Dashboard to **live mode** and create the live webhook endpoint ([§7.4](#74-webhook-endpoint)).
2. Put the live `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in the server's API `.env`.
3. Apply them: `docker compose up -d --force-recreate backend` ([§9.3](#93-applying-changes)), then run the
   preflight check ([§11.4](#114-run-the-preflight-check)). It verifies the key and that the webhook endpoint exists.
4. **Optional live check:** test mode can't prove the *live* key and *live* signing secret are right; only
   a real payment can. If you want that certainty, buy your cheapest item once with your own card and
   refund it. It costs only the processing fee (≈ 30¢ + 2.9%, not returned on refund). Otherwise watch
   the first customer payment's webhook delivery in the Dashboard (it should show **200**).

### 7.7 Day-to-day
- **Refunds:** issue them in the Stripe Dashboard (Payments → payment → Refund). The webhook updates the app.
- **Manual enrollments** (bank transfer, scholarships): Admin → Enrollments → Activate.
- **Failed webhook deliveries:** see [§18.6](#186-stripe-webhooks-failed).

---

## 8. AWS S3

### 8.1 How storage works in this app
- Admins and publishers upload thumbnails (JPEG/PNG/WebP, ≤ 5 MB) and PDFs (≤ 50 MB). The API checks the
  type and size and streams them to S3 under `thumbnails/…` and `pdfs/…` with the correct content type.
- The bucket is **private**. Nothing is ever public-read.
- **Thumbnails** use a stable URL on your domain, `/api/upload/files/thumbnails/<file>`, which redirects
  to a fresh **pre-signed URL** (valid 1 hour).
- **PDFs** are only returned, as a pre-signed URL, to users who have access (bought it, it's free, or it's
  in a course they're enrolled in). The check runs on every request, so a refunded purchase loses access at
  once. Lists never expose PDF locations.
- No direct browser uploads, so **no bucket CORS configuration is needed**.
- Database backups go to the same bucket under `backups/mongo/` with their own write-only key ([§13](#13-backups-and-restore)).

### 8.2 Create the bucket
S3 → **Create bucket**:
- **Name:** e.g. `dghtech-uploads-prod` → `AWS_S3_BUCKET`
- **Region:** the one closest to the droplet → `AWS_REGION`
- **Object Ownership:** ACLs disabled (bucket owner enforced)
- **Block all public access:** ✅ **On**, all four boxes
- **Bucket Versioning:** **On**. Recovers deleted or overwritten files; old versions expire after 30 days ([§8.5](#85-lifecycle-rules-and-cost-alerts))
- **Default encryption:** SSE-S3

### 8.3 IAM user for the app (least privilege)
IAM → **Users** → Create `dgh-api-uploads` (no console access) → **Attach policies directly** → **Create policy**:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AppUploads",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": [
        "arn:aws:s3:::dghtech-uploads-prod/thumbnails/*",
        "arn:aws:s3:::dghtech-uploads-prod/pdfs/*",
        "arn:aws:s3:::dghtech-uploads-prod/preflight/*"
      ]
    }
  ]
}
```

Scoping the app to its three prefixes means it can't read or delete the database backups. If an upload
ever fails with `AccessDenied` after an app update, check whether a new prefix was added.

User → **Security credentials** → **Create access key** → *Application running outside AWS* →
`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (store in your password manager). Rotate yearly: create the new
key, update `.env`, apply ([§9.3](#93-applying-changes)), confirm uploads work, then delete the old key.

### 8.4 IAM user for backups (write-only)
Create `dgh-backup-writer` with only:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Sid": "WriteBackups", "Effect": "Allow", "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::dghtech-uploads-prod/backups/*" }
  ]
}
```

It can add backups but can't read, list or delete anything. Its keys go into `backup.env` only.

### 8.5 Lifecycle rules and cost alerts
S3 → bucket → **Management → Lifecycle rules**. None of these touch current customer or course files:

| Rule | Scope | Action |
|---|---|---|
| `abort-incomplete-uploads` | whole bucket | Delete incomplete multipart uploads after **7 days** |
| `expire-old-versions` | whole bucket | Permanently delete **noncurrent** versions after **30 days** (your recovery window for deleted/overwritten files) |
| `expire-preflight` | prefix `preflight/` | Expire current versions after **1 day** (test files from the preflight check) |
| `expire-backups` | prefix `backups/mongo/` | Expire current versions after **35 days** (about 35 nightly backups) |

**Cost alert:** AWS Billing → **Budgets** → *Create budget* → *Monthly cost budget* of e.g. **$10** with
e-mail alerts at 80% and 100% (actual) and 100% (forecasted). Budgets with alerts are free for the first
two budgets on an account (check the Budgets pricing page).

**What it costs:** a few GB of PDFs and images is cents per month. Backups of a database under 512 MB,
compressed, are a few MB each: 35 of them cost well under $0.10. The real variable is **transfer out**:
every PDF view downloads from S3. AWS gives 100 GB/month of internet transfer free across all services;
beyond that it's about $0.09/GB. At 5 MB per PDF that's ~20,000 PDF views a month before paying.
Don't add CloudFront until transfer is a real cost line.

### 8.6 Verify
Add the four `AWS_*` values to the API `.env`, apply ([§9.3](#93-applying-changes)) and run the preflight
check ([§11.4](#114-run-the-preflight-check)). It uploads a test file, reads it back through a pre-signed URL,
confirms the bucket is **not** publicly readable, and deletes the file. Then upload a thumbnail and a PDF in
Admin → Resources and open them on the public site and as a buyer.

### 8.7 Announcement emails (Amazon SES)
Admin → **Announcements** emails learners who opted in (unticked box at sign-up, a switch in Profile &
Settings, and a one-time question for learners who joined earlier). Every email is sent to one learner,
starts with their first name, and ends with a signed unsubscribe link plus one-click unsubscribe headers,
so Gmail and Apple Mail show their own "Unsubscribe" button. Sending is **off** until the settings below are
in place; the admin page says why.

**Cost:** $0.10 per 1,000 emails (check the SES pricing page). 500 subscribers × 4 announcements a month is
about $0.20.

1. **Verify the domain.** SES (same region as `SES_REGION`) → **Identities → Create identity → Domain**
   `dghtechsolutions.com`, Easy DKIM (RSA 2048). Add the three DKIM `CNAME` records in Cloudflare as
   **DNS only** (grey cloud). Then add a DMARC record, starting in monitor mode:
   `TXT _dmarc  "v=DMARC1; p=none; rua=mailto:<your address>"`. These are DNS changes you make yourself.
2. **Leave the sandbox.** New SES accounts can only send to verified addresses, with a low daily cap.
   SES → **Account dashboard → Request production access**: mail type *Marketing* (announcements are the only email the app sends); describe the
   opt-in (unticked box), the unsubscribe link and the expected volume. Until it's approved, verify your
   own address and send tests to that.
3. **Suppression list.** SES → **Configuration → Suppression list**: make sure the account-level list is
   on for **bounces and complaints**, so SES stops sending to addresses that bounce or report spam.
4. **IAM user for sending.** Create `dgh-api-mail` (no console access) with only:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Sid": "SendAnnouncements", "Effect": "Allow", "Action": "ses:SendEmail",
         "Resource": "arn:aws:ses:<region>:<account-id>:identity/dghtechsolutions.com" }
     ]
   }
   ```

   Its keys go in `SES_ACCESS_KEY_ID` / `SES_SECRET_ACCESS_KEY`, so the upload key from [§8.3](#83-iam-user-for-the-app-least-privilege)
   still can't send mail.
5. **API `.env`** ([§9.2](#92-application-secrets-optdghtechsolutionsdgh-tech-solutions-apienv)), then apply ([§9.3](#93-applying-changes)):

   ```bash
   MAIL_FROM=DGH Tech Solutions <news@dghtechsolutions.com>
   MAIL_POSTAL_ADDRESS=<a real postal address or PO box>   # required by CAN-SPAM; sending stays off without it
   SES_REGION=us-east-1
   SES_ACCESS_KEY_ID=...
   SES_SECRET_ACCESS_KEY=...
   # MAIL_RATE_PER_SEC=10   # keep under your SES maximum send rate
   ```

6. **Test.** Admin → Announcements → write a draft → **Send test to me**. Check it arrives in the inbox
   (not spam), that "Hi <name>," and the footer look right, and that the unsubscribe link opens the
   unsubscribe page. Only then send to subscribers.

**How sending behaves:** one announcement at a time; the admin confirms the exact number of recipients.
The send runs in the background and saves its place after every email: if the API restarts or a deploy
happens mid-send, it carries on from where it stopped, without sending anyone a second copy. After five
failures in a row (wrong keys, sandbox, quota) it stops with the error shown on the page and a **Resume**
button. Learners who unsubscribe during a send are skipped.

**Local testing:** `MAIL_TRANSPORT=console` prints each email in the API log, and
`MAIL_TRANSPORT=file:/tmp/dgh-mail.jsonl` appends them to a file. Neither delivers anything, and the API
refuses both in production. Locally, set `API_PUBLIC_URL=http://localhost:8000/api` so the one-click
header points at your API.

### 8.8 Alternative: DigitalOcean Spaces
S3-compatible, next to the droplet (a flat monthly price with included storage and transfer). Create a Space
(Restrict File Listing on, CDN off), generate a Spaces key, then set `AWS_REGION=nyc3`,
`AWS_S3_BUCKET=<space>`, `AWS_S3_ENDPOINT=https://nyc3.digitaloceanspaces.com` and the key pair.

---

## 9. Environment files

Three files live on the droplet under `/opt/dghtechsolutions`, all `chmod 600`, never in Git. Keep a copy
of each in your password manager: they're the only things on the droplet you can't rebuild from Git.

### 9.1 Stack settings: `/opt/dghtechsolutions/.env`
Template: [`deploy/stack.env.example`](deploy/stack.env.example)

| Variable | Example | Notes |
|---|---|---|
| `DOCKERHUB_USERNAME` | `dghtech` | Namespace CI pushes images to. |
| `IMAGE_TAG` | `latest` | Written by each deploy (commit SHA). |
| `PREVIOUS_IMAGE_TAG` | | Written by each deploy: the rollback target. |
| `DOMAIN` | `dghtechsolutions.com` | Apex domain, no `www`, no `https://`. |
| `ACME_EMAIL` | `you@example.com` | Let's Encrypt expiry notices. |

### 9.2 Application secrets: `/opt/dghtechsolutions/dgh-tech-solutions-api/.env`
Template: [`dgh-tech-solutions-api/.env.example`](dgh-tech-solutions-api/.env.example)

| Variable | Required | Production value |
|---|---|---|
| `NODE_ENV` | ✅ | `production` (also set by the image) |
| `PORT` | | `8000` |
| `MONGO_URI` | ✅ | Atlas connection string for `dgh-app` |
| `JWT_SECRET` | ✅ | 64 random bytes (hex). The API refuses to start with fewer than 32 characters. |
| `JWT_EXPIRES_IN` | | `7d` |
| `FRONTEND_URL` | ✅ | `https://dghtechsolutions.com`, no trailing slash. CORS, Stripe redirects, absolute image URLs. |
| `STRIPE_SECRET_KEY` | for payments | `sk_live_…` or restricted `rk_live_…` |
| `STRIPE_WEBHOOK_SECRET` | for payments | `whsec_…` from the live endpoint |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_REGION` / `AWS_S3_BUCKET` | for uploads | All four or none (partial config stops the API at startup). |
| `AWS_S3_ENDPOINT` | | Only for DigitalOcean Spaces / other S3-compatible storage. |
| `TRUST_PROXY` | | Set by docker-compose to `3` (Cloudflare → Caddy → nginx; also correct without Cloudflare). Don't change unless the proxy chain changes. |
| `PUBLIC_CACHE_TTL_MS` | | Anonymous public reads served from memory for this long. Default `30000`; `0` = off. Admin edits clear it at once. |
| `SLOW_REQUEST_MS` | | Requests slower than this are logged as JSON (all 5xx are too). Default `1000`. |
| `API_RATE_LIMIT_MAX` | | **Leave unset in production** (default 1000 requests / 15 min / IP). Only for local load tests. |
| `PUBLIC_API_URL` | | Only if the API is on a different origin than the site (not the case here). |

The API validates its configuration at startup and logs `[config]` errors/warnings without printing secrets.

### 9.3 Applying changes
`docker compose restart` does **not** apply `.env` changes. It restarts the same container with the
environment it was created with. Recreate the container instead:

```bash
cd /opt/dghtechsolutions
docker compose up -d --force-recreate backend      # after editing dgh-tech-solutions-api/.env
docker compose up -d                               # after editing the stack .env (recreates what changed)
```

Check that a value arrived **without printing it**:

```bash
# Is it set? (prints "set" or "MISSING")
docker compose exec backend sh -c 'test -n "$STRIPE_WEBHOOK_SECRET" && echo set || echo MISSING'
# Is it the value I meant? Compare fingerprints, not values:
docker compose exec backend sh -c 'printf %s "$STRIPE_WEBHOOK_SECRET" | sha256sum | cut -c1-12'
printf %s '<the value from your password manager>' | sha256sum | cut -c1-12   # on your computer
```

Avoid `docker compose config` and `docker inspect` on the server when someone can see your screen: both print the environment.

---

## 10. GitHub Actions (CI/CD)

### 10.1 What runs
| Workflow | Trigger | Steps |
|---|---|---|
| **CI** (`ci.yml`) | push and PR to `main` (not for Markdown-only changes) | Secret scan (gitleaks) · API: `npm ci`, `npm audit` (high), TypeScript build, integration tests against MongoDB · Client: `npm ci`, unit tests, production build · PRs: Docker image builds |
| **Deploy** (`deploy.yml`) | CI succeeded for a push to `main` | Build both images → **Trivy scan** (fails on fixable CRITICAL vulnerabilities, before anything is pushed) → push `latest` + `<commit-sha>` → upload compose/Caddy config to a staging folder → back up the running config → `pull` + `up -d` → **verify** → keep the current and previous images, remove older ones → public smoke test |
| **Dependabot** (`dependabot.yml`) | weekly (Monday) | PRs for npm (API, client), Docker base images and GitHub Actions. Minor/patch updates grouped. Each PR runs CI; nothing merges on its own. |

All workflows run with read-only repository permissions. Deploys queue rather than cancel each other.

**Verify** means, on the droplet: the backend health check passes (database connected), `https://<domain>/api/health`
answers through Caddy and nginx, and `/` serves the Angular app. If that fails within ~2 minutes, the
deploy **rolls back automatically** ([§12.2](#122-rollback)) and the workflow fails.

### 10.2 Repository secrets and variables
GitHub → repository → **Settings → Secrets and variables → Actions**:

| Secret | Value |
|---|---|
| `DOCKERHUB_USERNAME` | Docker Hub username |
| `DOCKERHUB_TOKEN` | Docker Hub → Account settings → **Personal access tokens** (Read & Write) |
| `DO_HOST` | Droplet IP |
| `DO_USER` | `deploy` |
| `DO_SSH_KEY` | Contents of `~/.ssh/dgh_deploy` |

**Variables** tab: `PUBLIC_URL` = `https://dghtechsolutions.com` (enables the public smoke test).

### 10.3 Protection and notifications
- **Environment protection (recommended):** Settings → **Environments** → `production` → add yourself as
  a **required reviewer**. Every deploy then waits for one click.
- **Branch protection:** require the CI checks to pass before merging into `main`.
- **Failure notifications:** GitHub e-mails you when a workflow you triggered fails (Settings →
  Notifications → Actions → "Send notifications for failed workflows only"). A rollback always fails
  the workflow, so you hear about it.
- **Secret scanning on GitHub:** for a public repository, also turn on GitHub's own secret scanning and push
  protection (Settings → Code security). For private repositories that's a paid feature; the gitleaks job covers it.

### 10.4 Private images
The droplet pulls the private `dgh-backend` image, so log it in once as `deploy`:
`docker login -u <dockerhub-username>` with an access token that has **Read** permission only.

---

## 11. First deployment

### 11.1 Put the stack config on the droplet
From the repository root on your computer:

```bash
scp docker-compose.yml                 deploy@<droplet-ip>:/opt/dghtechsolutions/
scp deploy/Caddyfile                   deploy@<droplet-ip>:/opt/dghtechsolutions/deploy/
scp deploy/backup/mongo-backup.sh      deploy@<droplet-ip>:/opt/dghtechsolutions/deploy/backup/
```

Later deploys update `docker-compose.yml` and the Caddyfile automatically. Copy `mongo-backup.sh` again
only when it changes.

### 11.2 Create the env files on the droplet
```bash
ssh deploy@<droplet-ip>
cd /opt/dghtechsolutions
nano .env                              # stack settings, §9.1
nano dgh-tech-solutions-api/.env       # application secrets, §9.2
nano backup.env                        # backups, §13
chmod 600 .env dgh-tech-solutions-api/.env backup.env
```

### 11.3 Push to `main`
Push (or merge) to `main` and watch **Actions**: CI → Deploy. The first Caddy start obtains certificates
(~30 s). The very first deploy has no earlier version, so it can't roll back. If it fails, read the
backend logs in the job output. Then open `https://<your-domain>`.

Manual alternative on the droplet: `docker compose pull && docker compose up -d`.

### 11.4 Run the preflight check
```bash
docker compose exec backend node dist/scripts/preflight.js
```
Expected: `✔ PASS` for env, MongoDB, Stripe key + webhook endpoint, S3 upload / pre-signed download / private
bucket. It exits non-zero if anything required fails.

### 11.5 Admin account
The production database already holds your admin account. Never run `npm run seed` against production:
it wipes admin users and site content (and refuses non-local databases unless explicitly overridden).
Add publishers via Admin → Publishers.

---

## 12. Operations: deploys, rollback, updates

```bash
cd /opt/dghtechsolutions
docker compose ps                             # status + health
docker compose logs -f --tail=100 backend     # API logs
docker compose logs -f caddy                  # certificates / HTTPS
docker compose up -d --force-recreate backend # after editing dgh-tech-solutions-api/.env (§9.3)
docker stats --no-stream                      # CPU / memory per container
df -h /  &&  docker system df                 # disk
```

### 12.1 How a deploy works
CI passes → images are built, scanned and pushed → the new config is uploaded to `.incoming/` → the
running `docker-compose.yml` and Caddyfile are copied to `.rollback/` → the new ones are applied →
`IMAGE_TAG=<sha>`, `PREVIOUS_IMAGE_TAG=<old sha>` → `docker compose pull && up -d` (Caddy is recreated only
if its config changed) → verify ([§10.1](#101-what-runs)) → cleanup.

### 12.2 Rollback
**Automatic:** if verification fails, the deploy restores the previous images **and** the previous
compose/Caddy config, starts them, verifies again, and fails the workflow with one of:
- "Rolled back to `<sha>`, which is healthy." The site is up on the old version. Fix the release and push again.
- "…AND the rollback is not healthy. Manual action needed." Usually Atlas, the network or a `.env` problem rather
  than the code: see [§19](#19-troubleshooting).

What rollback does **not** undo:
- **Database changes.** Deploys never run migrations or seeds, so the database is the same before and
  after. Rule for future changes: a release must keep working with the data the previous release wrote
  (add fields, don't rename or delete them in the same release). Data scripts in `scripts/` are run by
  hand, separately, after a backup ([§13](#13-backups-and-restore)), and are never reversed automatically.
- **`.env` changes.** Secrets aren't versioned by the deploy. If a release needs a new variable, add it to the
  `.env` **before** merging, and keep it compatible with the old release.

**Manual rollback** to any earlier commit (images are kept on Docker Hub under their SHA):
```bash
grep IMAGE_TAG .env                                   # current and previous
sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=<sha>/" .env
docker compose pull && docker compose up -d
curl -fsS https://<domain>/api/health
```
The droplet keeps the current and previous images locally, so rolling back to the previous one needs no download.

### 12.3 Updates
- **OS:** `unattended-upgrades` installs security updates. Monthly: `sudo apt update && sudo apt upgrade`, and
  reboot when `/var/run/reboot-required` exists (the containers come back on their own).
- **App and dependencies:** merge to `main`. Review Dependabot PRs weekly; merge the ones with green CI.
- **Angular 18** is end-of-life and has open advisories. Plan the upgrade to a supported Angular version as its own change.
- **Docker Hub:** every deploy adds a tag. Every few months delete old `dgh-backend` tags in Docker Hub
  (keep the last ~10) so the private-storage quota isn't reached.

### 12.4 Disk
Logs are capped (~150 MB), old images are removed by each deploy, and local backups are kept 7 days.
If disk use passes 80%: `docker system df`, then `docker image prune -a` (removes images no container
uses: it won't touch the running ones, but the next rollback would need to download its image again).

---

## 13. Backups and restore

Atlas M0 has no backups, so the droplet runs a nightly job: **`deploy/backup/mongo-backup.sh`**.

```
mongodump (read-only user) → gzip → age encryption (public key) → /var/backups/dgh → S3 backups/mongo/ (write-only key)
                                                                   └ ping healthchecks.io (start / ok / fail)
```

- **Encrypted on the server with a public key.** Only your private key, kept off the server, can decrypt a
  backup. A compromised droplet can't read old backups.
- **Can't damage anything:** read-only database user, write-only S3 key. The script deletes nothing but
  its own local copies older than 7 days. S3 retention is the lifecycle rule in [§8.5](#85-lifecycle-rules-and-cost-alerts).
- **Off-server:** the S3 copy survives the loss of the droplet.
- **Verifiable:** each backup has a `.manifest` with the document count per collection; the restore script
  compares against it.
- Uses the `mongo:8` and `amazon/aws-cli` Docker images, so nothing else needs installing besides `age`.

### 13.1 Set up (once)
1. **Key pair, on your computer:** `brew install age` (or download it from its GitHub releases), then
   `age-keygen -o dgh-backup-key.txt`. It prints the **public key** (`age1…`). Save the whole
   `dgh-backup-key.txt` in your password manager and delete the local file. **Without it, backups can't be restored.**
2. **Atlas:** create the `dgh-backup` user with the `read` role ([§6.3](#63-set-it-up)).
3. **AWS:** create `dgh-backup-writer` ([§8.4](#84-iam-user-for-backups-write-only)) and the `expire-backups` lifecycle rule.
4. **healthchecks.io (free):** create a check named "DGH backup", period **1 day**, grace **2 hours**; copy its ping URL.
5. **On the droplet:** fill in `backup.env` from [`deploy/backup/backup.env.example`](deploy/backup/backup.env.example)
   and `chmod 600 backup.env`. Copy the script ([§11.1](#111-put-the-stack-config-on-the-droplet)) and `chmod +x` it.
6. **Run it once by hand**, as `deploy`:
   ```bash
   /opt/dghtechsolutions/deploy/backup/mongo-backup.sh
   ```
   Expected: `wrote dgh-mongo-<db>-<time>.archive.gz.age (…, N collections, M documents)` and `uploaded to s3://…`.
   healthchecks.io shows a green ping.
7. **Schedule it:** `crontab -e` as `deploy` and add (03:15 UTC daily):
   ```
   15 3 * * * /opt/dghtechsolutions/deploy/backup/mongo-backup.sh >> /var/backups/dgh/backup.log 2>&1
   ```
   The log grows by a few lines a day. Truncate it once a year if you like.
8. **Test a restore** (below) before launch, then every 3 months.

If a backup fails, or doesn't run at all (cron broken, droplet down), healthchecks.io e-mails you.

### 13.2 Restore test (on your computer, never on production)
Needs `age`, `mongorestore` and `mongosh` (macOS: `brew install age mongodb-database-tools mongosh`) and a
local MongoDB (e.g. `docker run -d --rm -p 27017:27017 mongo:8`).

```bash
# 1. Download a backup and its manifest (with your own AWS credentials, not the write-only key)
aws s3 cp s3://<bucket>/backups/mongo/<file>.archive.gz.age .
aws s3 cp s3://<bucket>/backups/mongo/<file>.archive.gz.age.manifest .
# 2. Put the private key in a temporary file from your password manager
# 3. Restore into a NEW local database and verify
./deploy/backup/mongo-restore.sh --file <file>.archive.gz.age --identity dgh-backup-key.txt \
    --target-uri mongodb://127.0.0.1:27017 --target-db dgh_restore_check
# 4. Delete the key file again
rm dgh-backup-key.txt
```

Expected: a table of collections with matching counts and `VERIFIED`. The script refuses targets that
aren't local, database names without "restore" or "test", databases that already have data, and it never
uses `--drop`. Look at a few documents (`mongosh mongodb://127.0.0.1/dgh_restore_check`), then drop the test database.

To restore into production after a real data loss, see [§18.1](#181-data-was-lost-or-corrupted).

---

## 14. Monitoring (free)

### 14.1 What to set up
| What | Tool | Setting |
|---|---|---|
| Site up? | **UptimeRobot** (free) | HTTP(s) monitor on `https://<domain>/api/health`, 5-minute interval, keyword `"connected"`, e-mail alert |
| Backups ran? | **healthchecks.io** (free) | [§13.1](#131-set-up-once) |
| CPU / memory / disk | **DigitalOcean Monitoring** (free) | Alert policies: CPU > 80% for 10 min · Memory > 90% for 10 min · Disk > 80% |
| Database | **Atlas** (free metrics + alerts) | [§6.3](#63-set-it-up) step 4; check Metrics monthly ([§6.4](#64-when-to-upgrade)) |
| Payments | **Stripe** | Automatic e-mails when a webhook endpoint keeps failing; keep the account e-mail current |
| Deploys | **GitHub** | Failure e-mails ([§10.3](#103-protection-and-notifications)) |
| AWS spend | **AWS Budgets** | [§8.5](#85-lifecycle-rules-and-cost-alerts) |
| Dependencies | **Dependabot** | Weekly PRs ([§10.1](#101-what-runs)) |

### 14.2 Health endpoint
`GET /api/health` returns `200 {"success":true,"db":"connected",…}` or `503` with `"db":"disconnected"`.
It contains only status and a timestamp: no versions, hostnames or configuration (covered by a test). It's
excluded from rate limiting. Docker uses it as the container health check, and deploys use it to decide on rollback.

### 14.3 Logs
- `docker compose logs backend` holds: startup and `[config]` messages, `[error]` lines with stack traces for
  every 5xx (with the request ID), audit lines (`"audit":true`) for admin actions, and **one JSON line per
  slow (> 1 s) or failed request**:
  `{"level":"warn","msg":"slow request","id":"…","method":"GET","path":"/api/courses","status":200,"ms":1840,…}`
- Only paths are logged, never query strings, headers or bodies.
- Every response has an **`X-Request-Id`** header. When a user reports an error, ask for it (browser
  dev tools → Network) and search: `docker compose logs backend | grep <id>`.
- Quick health of the last day: `docker compose logs --since 24h backend | grep -c '"slow request"'`.
- nginx's access log: `docker compose logs frontend`.

### 14.4 Response times
Watch the slow-request lines. A few a day is normal (cold caches, big admin pages); a steady stream means the
droplet or the database is saturated. Check `docker stats` and Atlas Metrics, then [§21](#21-scaling-later).

### 14.5 What counts as an incident
UptimeRobot down for > 5 minutes, a failed backup, a rollback, or a Stripe webhook failure e-mail. Each has
a runbook in [§18](#18-disaster-recovery).

### 14.6 Error tracking (Sentry, later)
Not integrated yet, on purpose: server errors are already logged with stack traces and request IDs, and
UptimeRobot plus the deploy checks catch outages. Add Sentry's free Developer plan (5,000 errors/month,
one user) when you want alerts for **browser-side** errors, which the server never sees. When you do:
put the DSN in an environment variable, scrub e-mail addresses and tokens (`sendDefaultPii: false`), and
lazy-load the SDK so the Angular bundle doesn't grow.

---

## 15. Security checklist

### 15.1 Already in the code (verified December 2026)
| Area | Control |
|---|---|
| Transport | HTTPS everywhere (Caddy + Cloudflare Full strict), HSTS, `www` → apex |
| Headers | Helmet on the API; nginx sends `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and a baseline CSP (`object-src 'none'; base-uri 'self'; frame-ancestors 'self'`) |
| CORS | Production allows only the site's own origins |
| Rate limits | API 1000 / 15 min / IP; login 10 / 15 min; signup 20 / h; contact form 10 / h; QR scans 60 / min. Real client IPs through the proxy chain (`TRUST_PROXY=3`, Caddy trusts only Cloudflare) |
| Input | Query strings parsed as plain values (no Mongo operators), body sanitizer, express-validator, body size limits (10 KB default, 256 KB for code/courses, 50 MB uploads) |
| Auth | bcrypt passwords; JWT with a ≥ 32-char secret (startup check) and 7-day expiry; separate admin and learner tokens; admin-only routes behind `requireAdmin` |
| Paid content | Access checked on every request; PDF locations never in public responses; pre-signed URLs valid 1 hour; full refunds revoke access |
| Payments | Webhook signature verification; idempotent fulfilment; 500 → Stripe retries |
| Uploads | Allowed types (JPEG/PNG/WebP/PDF) and sizes; private bucket; files served from S3's domain, not the site's |
| Code execution | In the browser only. JS/Python run in Web Workers that are terminated on timeout (an infinite loop can't freeze the page); HTML/React previews run in `sandbox` iframes **without** `allow-same-origin`, so learner code can't read the session token or call the API as the user; PostgreSQL runs in the browser (PGlite), fully separate from the production database |
| Containers | Backend runs as non-root; secrets injected at runtime, never baked into images; API port not exposed; memory limits |
| Logs | 5xx details never sent to clients in production; logs contain paths, not query strings, headers or bodies |
| Supply chain | `npm audit` in CI, Dependabot, Trivy image scan before push, gitleaks secret scan, read-only workflow permissions |
| Data | Destructive seed script refuses non-local databases; backups encrypted, write-only upload |

### 15.2 Your manual steps
- [ ] Old admin password rotated ([§3](#3-before-you-start-release-blockers))
- [ ] `JWT_SECRET` strong; all three `.env` files `chmod 600` and saved in your password manager
- [ ] SSH: keys only, root login off, firewall on
- [ ] Atlas: IP allow-list = droplet only; separate `readWrite` app user and `read` backup user
- [ ] S3: Block Public Access on; app key scoped to its prefixes; write-only backup key; lifecycle rules; budget alert
- [ ] Stripe: restricted key (optional), live webhook secret, account e-mail current
- [ ] Docker Hub: `dgh-backend` private; droplet token read-only
- [ ] GitHub: environment approval for `production`, branch protection on `main`
- [ ] Cloudflare: Full (strict), API bypass rule, Bot Fight Mode off (§5.2)
- [ ] One backup restored and verified

### 15.3 Known limits (recommendations, not done)
- **Session tokens live in `localStorage`.** Any successful XSS on the site could read them. Moving to
  `HttpOnly` cookies is a larger change (CSRF protection, Stripe redirects). The sandboxed previews already
  stop learner code from reaching them.
- **No strict `script-src` CSP yet.** Previews use `srcdoc` iframes, which inherit the page's CSP, and learner code
  must run inline scripts. The path: serve previews from a separate origin (e.g. a `sandbox.` subdomain served by
  the same nginx), then add a strict CSP to the main site.
- **Upload contents aren't sniffed** (the type comes from the browser). Risk is low: only admins and publishers upload,
  and files are served from S3, not your domain. Magic-byte checks would need a custom upload stream.
- **Angular 18 is end-of-life** ([§12.3](#123-updates)).

---

## 16. Traffic spikes and capacity

**Already built in**

| What | Effect |
|---|---|
| In-browser code engines (Pyodide, PGlite, Monaco) | Exercises and playgrounds run on the visitor's machine. |
| nginx + Cloudflare caching | Hashed bundles and `/assets/vendor/` are cached for a year; with Cloudflare they're served from its edge. |
| Public read cache (`PUBLIC_CACHE_TTL_MS`) | Anonymous reads of courses, resources, services, content, settings and reviews come from memory for 30 s. Admin edits clear it at once. Signed-in requests always go to the database. |
| PDF preview limits | At most 2 previews build at once (20 more queue); the preview cache is capped at 40 MB. |
| Rate limits | See [§15.1](#151-already-in-the-code-verified-december-2026). |

**Measured capacity** (Dec 12 2026, **local** measurement). The API ran alone in Docker on a laptop, limited to
**1 CPU / 2 GB** like the basic droplet, against a **local** database, with simulated visitors (`deploy/load-test.mjs`):
each opens a page every 1–3 s, and each page view makes 3–7 API calls plus an analytics write.

| Visitors browsing at the same moment | Public cache on (default) | Cache off |
|---|---|---|
| 300 | all OK · ~690 requests/s · 95% within 28 ms | all OK · 95% within 365 ms |
| 600 | all OK · ~1,220 requests/s · 95% within 2.5 s | — |
| 1,000 | 97.6–99.9% OK · 95% within 4–9 s | 94% OK · 95% within 9.3 s |
| 1,500 | 68% OK (overloaded) | — |

**These are upper bounds, not production capacity.** On the droplet, Caddy and nginx share the CPU and Atlas is
across the network. And with **M0**, the database allows ~100 operations per second: signed-in activity and
analytics writes (one per page view) count against that, while cached public reads don't. In practice, plan on
**M0 being the first limit** somewhere around 100+ page views per second sustained. That's thousands of visitors
an hour, far beyond launch traffic. The slow-request log and Atlas Metrics tell you when you get close.

**Before a launch or a promotion**
1. Cloudflare proxied with the cache rules ([§5.2](#52-cloudflare-free-setup)).
2. Resize the droplet to 4 GB / 2 vCPU for the event (≈ $0.04/hour extra; resize back after).
3. If you expect a large spike of **signed-in** activity, move Atlas to Flex for the month ([§6.4](#64-when-to-upgrade)).
4. Uptime monitoring on.

During a spike: `docker stats` (backend CPU pinned at 100% = saturated) and `docker compose logs -f backend`
(slow-request lines). Quick relief: resize the droplet, or raise `PUBLIC_CACHE_TTL_MS` to `120000` and
`docker compose up -d --force-recreate backend` (public pages may then lag up to 2 minutes behind changes
made outside the admin, such as seat counts).

---

## 17. Testing without a staging server

No second droplet: test on your computer with the same Docker images, an isolated database, Stripe test
mode and no access to production data.

### 17.1 Production-like stack locally
1. Start a local database on the Docker network host:
   `docker run -d --name dgh-local-mongo -p 27017:27017 mongo:8`
2. Create a **local-only** env file `dgh-tech-solutions-api/.env.local` (git-ignored) with:
   ```
   NODE_ENV=production
   MONGO_URI=mongodb://host.docker.internal:27017/dgh_local_test
   JWT_SECRET=<any 64 random hex chars, not the production one>
   FRONTEND_URL=https://localhost
   STRIPE_SECRET_KEY=sk_test_…          # TEST mode only
   STRIPE_WEBHOOK_SECRET=whsec_…        # from `stripe listen`
   # AWS_*: leave empty (uploads off) or use a separate test bucket, never the production bucket
   API_RATE_LIMIT_MAX=10000000          # only for load tests
   ```
3. Point compose at it for this run without touching the real `.env`: copy `docker-compose.yml` to
   `docker-compose.local.yml`, change the backend `env_file` to `.env.local`, then
   `docker compose -f docker-compose.local.yml up --build` → https://localhost.
4. Fill it with synthetic data using the opt-in seed scripts. Run them only with the local `MONGO_URI`:
   most refuse remote databases, but `seed-courses.ts` has no such check.
5. Stripe: `stripe listen --forward-to https://localhost/api/payments/webhook --skip-verify` and the test cards in [§7.5](#75-test-everything-in-test-mode).

### 17.2 Rules
- Never run seeds, tests or load tests against production. The API test suite refuses database names without
  "test", the load test and most seed scripts refuse non-local targets unless overridden (don't override
  them), and `seed-courses.ts` doesn't check at all, so mind the `MONGO_URI` you run them with.
- Use Stripe **test mode** for every payment and refund test.
- Use an empty or separate S3 bucket for upload tests.

### 17.3 Load testing
`deploy/load-test.mjs` (Node 22, no dependencies) simulates visitors browsing the public site:

```bash
ulimit -n 10240   # macOS allows only 256 open connections per process by default
node deploy/load-test.mjs --url https://localhost --users 300 --duration 60
```

Increase `--users` step by step (300, 600, 1000). Healthy means no errors and 95% latency under ~500 ms.
Results describe your laptop, not the droplet ([§16](#16-traffic-spikes-and-capacity)). **Never point it at the
live site**: real visitors would feel it, and every simulated page view writes an analytics row. It refuses
anything but localhost unless you pass `--allow-remote`.

---

## 18. Disaster recovery

Keep in your password manager: the three `.env` files, `dgh-backup-key.txt`, the deploy SSH key, and the
Atlas, AWS, Stripe, Cloudflare, Docker Hub and DigitalOcean logins (with 2FA).

### 18.1 Data was lost or corrupted
1. **Stop the damage:** if something is writing bad data, put the site in maintenance by stopping the backend:
   `docker compose stop backend` (the site shows errors; Stripe webhooks retry for 3 days, so no payment is lost).
2. Pick the newest good backup in `s3://<bucket>/backups/mongo/` and **restore it locally first** ([§13.2](#132-restore-test-on-your-computer-never-on-production)) to check it.
3. Choose the smallest fix:
   - *A few documents:* copy them from the local restore into production with `mongosh`/Compass.
   - *A whole collection or database:* create a **new** Atlas database (e.g. `dghtech_restored_<date>`), restore
     into it with `RESTORE_ALLOW_REMOTE=1` and a target name containing "restore", check it, then point
     `MONGO_URI` at it and recreate the backend. The old database stays untouched until you're sure.
4. Anything paid between the backup and now: Stripe → Payments lists them; **resend** their
   `checkout.session.completed` events (Webhooks → endpoint → event → Resend). Fulfilment is idempotent.
5. Start the backend, check `/api/health`, sign in as admin, check recent enrollments.

### 18.2 The droplet is gone
Nothing irreplaceable lives on it. About 30 minutes:
1. Create a new droplet ([§4](#4-digitalocean-droplet)), install Docker, user, firewall.
2. Update the **Atlas IP allow-list** with the new IP, and the DNS A records (or Cloudflare) to the new IP.
3. Update the `DO_HOST` GitHub secret; add the deploy key to the new `authorized_keys`.
4. Restore the three env files from your password manager; `docker login`; copy compose, Caddyfile and backup script ([§11](#11-first-deployment)).
5. `IMAGE_TAG=<last good sha>` in `.env` → `docker compose pull && docker compose up -d` (or re-run the last Deploy workflow).
6. Re-add the backup cron line. Run one backup by hand.

### 18.3 A deploy failed
Usually handled by the automatic rollback ([§12.2](#122-rollback)). Read the job log: the backend's last 150 lines
are in it. Fix and push. If the rollback also failed, check in order: `docker compose ps`, `docker compose logs
backend` (`[config]` errors, `MongoDB connection error`), Atlas status and IP allow-list, disk space (`df -h`).

### 18.4 Files were deleted from S3
With versioning on, a deleted file is only hidden for 30 days. S3 console → bucket → **Show versions** → find the
object → delete the **delete marker** (or download the previous version and upload it again). After 30 days
it's gone, so act quickly.

### 18.5 Lost environment configuration
Restore from your password manager. If a secret is lost or leaked, rotate it at the source and recreate the backend:
- `JWT_SECRET`: generate a new one (signs everyone out).
- Stripe: Developers → API keys → roll key; webhook endpoint → roll signing secret.
- AWS: create a new access key, update, delete the old one.
- Atlas: Database Access → edit user → new password.
Then `docker compose up -d --force-recreate backend` and run the preflight check.

### 18.6 Stripe webhooks failed
Stripe retries for 3 days and e-mails you. Find the cause in Webhooks → endpoint → failed delivery: `400` = wrong
`STRIPE_WEBHOOK_SECRET` (test vs live?) or URL; `500` = the API failed, so look for the event time in `docker compose logs backend`.
Fix it, then **Resend** the failed events. Repeats are safe. A customer who paid without getting access:
resend their event, or Admin → Enrollments → Activate.

### 18.7 Application configuration error
Symptoms: backend restarting, `[config] Refusing to start`, 502s. `docker compose logs --tail=50 backend` names
the problem without printing secrets. Fix the `.env`, then `docker compose up -d --force-recreate backend`.
If a bad Caddyfile broke HTTPS, copy `.rollback/Caddyfile` back to `deploy/Caddyfile` and
`docker compose up -d --force-recreate caddy`.

---

## 19. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Site not reachable, Caddy logs show ACME/challenge errors | DNS not pointing at the droplet yet, ports 80/443 closed (`ufw status`), or Cloudflare proxied before the first certificate ([§5.1](#51-dns-records)). Fix, then `docker compose up -d --force-recreate caddy`. |
| Cloudflare error 525/526 | SSL mode isn't Full (strict) **or** Caddy has no certificate yet. Grey-cloud the records until `docker compose logs caddy` shows the certificate. |
| `502 Bad Gateway` | Backend not running or unhealthy: `docker compose ps`, `docker compose logs backend`. Usually a config error (`[config] error:`) or the Atlas IP allow-list. |
| Backend exits with `[config] Refusing to start` | Missing/short `JWT_SECRET`, missing `FRONTEND_URL`, or partial `AWS_*` config. |
| A changed `.env` value has no effect | The container wasn't recreated: `docker compose up -d --force-recreate backend` ([§9.3](#93-applying-changes)). |
| `MongoDB connection error` | Droplet IP not in Atlas Network Access, wrong credentials, or the M0 cluster was paused (Atlas UI → Resume). |
| Slow pages, many `"slow request"` lines | `docker stats` (CPU) and Atlas Metrics (ops/s near 100 on M0?). See [§21](#21-scaling-later). |
| Payment succeeded but no access | [§18.6](#186-stripe-webhooks-failed). |
| Checkout says "Payment is temporarily unavailable" | Invalid/missing `STRIPE_SECRET_KEY` (backend logs `Stripe checkout error`). |
| Upload says "File uploads are not configured" | `AWS_*` not set: expected when S3 is intentionally off. |
| Upload fails with `AccessDenied` | IAM policy bucket name/prefix mismatch, or wrong region. Run the preflight check. |
| Thumbnails broken after upload | `/api/upload/files/thumbnails/<file>` should return `302`. `503` = S3 not configured on the backend. |
| Everyone gets "Too many requests" | The API sees one shared IP. `TRUST_PROXY` must be `3`, and Caddy's `trusted_proxies` must match https://www.cloudflare.com/ips/. |
| Deploy fails at "Build, scan & push" with Trivy findings | A fixable CRITICAL vulnerability in an image. The log names the package: usually a base-image or npm update (Dependabot PRs) fixes it. Nothing was pushed or deployed. |
| Deploy fails at "Upload stack config" / SSH | `DO_HOST`/`DO_USER`/`DO_SSH_KEY` secrets, or the deploy key isn't in `/home/deploy/.ssh/authorized_keys`. |
| `docker compose pull` → `pull access denied` | Private `dgh-backend`: `docker login` on the droplet ([§10.4](#104-private-images)). |
| CI fails at "Secret scan" | gitleaks found something that looks like a secret in a committed file. If it's real: remove it, **rotate it**, commit. If it's a false positive: add a narrow allowlist entry to `.gitleaks.toml`. |
| Backup ping failed | `tail -50 /var/backups/dgh/backup.log`. Common: wrong `BACKUP_DB`, Atlas user/IP, `age` not installed, S3 key/prefix. |

---

## 20. Checklists: pre-launch and post-launch

### 20.1 Pre-launch
- [ ] Release blockers done ([§3](#3-before-you-start-release-blockers))
- [ ] `https://<domain>` loads with a valid certificate; `http://` and `www.` redirect to `https://<domain>`
- [ ] `https://<domain>/api/health` → `{"success":true,"db":"connected",…}`
- [ ] `docker compose exec backend node dist/scripts/preflight.js` → all required checks pass
- [ ] Admin login works; dashboard numbers load
- [ ] Upload a thumbnail + PDF; the thumbnail shows publicly; the PDF opens for a buyer only, not for a signed-out visitor
- [ ] Stripe test-mode checklist passed locally ([§7.5](#75-test-everything-in-test-mode)); live keys + live webhook in place
- [ ] A QR link `https://<domain>/q/<slug>` redirects; the contact form arrives in Admin → Messages
- [ ] Hands-on: run one exercise each in JavaScript, Python and PostgreSQL (engines load from `/assets/vendor/`)
- [ ] Mobile: workspace calendar, course pages, checkout
- [ ] Cloudflare proxied, Full (strict), cache rules; `curl -sI https://<domain>/assets/vendor/<engine-folder>/<file>` shows `cache-control: public, max-age=31536000, immutable`
- [ ] `curl -sI https://<domain>/api/courses` twice → the second shows `x-cache: HIT`; `/api/*` shows `cf-cache-status: DYNAMIC` or `BYPASS`
- [ ] Backups: one manual run OK, cron installed, one restore VERIFIED ([§13](#13-backups-and-restore))
- [ ] Monitoring: UptimeRobot, healthchecks.io, DigitalOcean alerts, Atlas alerts, AWS budget ([§14](#14-monitoring-free))
- [ ] Manual steps in [§15.2](#152-your-manual-steps) done

### 20.2 Post-launch
- **First day:** watch `docker compose logs -f backend` for `[error]` and slow-request lines; check Stripe webhook deliveries for the first real payments.
- **First week:** UptimeRobot and healthchecks.io green every day; `docker stats` at busy hours.
- **Monthly:** Atlas Metrics (storage, ops/s) against [§6.4](#64-when-to-upgrade); DigitalOcean graphs; AWS bill; merge Dependabot PRs; `apt upgrade`.
- **Every 3 months:** restore test ([§13.2](#132-restore-test-on-your-computer-never-on-production)); delete old Docker Hub tags; compare Cloudflare IPs with the Caddyfile.
- **Yearly:** rotate the S3 keys and the deploy SSH key.

---

## 21. Scaling later

Upgrade one thing at a time, when its signal has held for a week:

| Signal | Step | Extra cost (approx.) |
|---|---|---|
| Atlas storage > 400 MB, ops/s near 100, or you want managed backups | Atlas **M0 → Flex** | + $8–30 / month |
| Droplet CPU > 70% at busy hours, or memory > 80% | Droplet **2 GB → 4 GB / 2 vCPU** (raise the backend memory limit to 2 GB) | + ≈ $12 / month |
| Flex limits (500 ops/s), or need point-in-time restore | Atlas **Flex → M10** | ≈ $55–60 / month instead of Flex (check pricing) |
| Bandwidth or S3 transfer out becomes a real cost line | CloudFront in front of S3, or DigitalOcean Spaces with its included transfer | depends on volume |
| One 4 vCPU droplet saturated | A second API container on the same droplet first (Node uses one core per process); then a second droplet + load balancer | + droplet + ≈ $12 load balancer |
| Many simultaneous signed-in users and the in-memory cache isn't shared | Only then consider Redis | — |

What stays the same at every step: the Docker images, the compose file, the deploy workflow and the backup job.
