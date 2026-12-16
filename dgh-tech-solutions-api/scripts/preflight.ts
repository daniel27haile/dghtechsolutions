/**
 * Production preflight — verifies the live configuration end to end.
 *
 *   docker compose exec backend node dist/scripts/preflight.js        (on the server)
 *   npm run build && npm run preflight                    (locally, with a filled .env)
 *
 * Read-only apart from one temporary S3 object, which is deleted again:
 *  - MongoDB:  connects and pings.
 *  - Stripe:   key is valid, live vs test mode, a webhook endpoint exists for
 *              <FRONTEND_URL>/api/payments/webhook with the required events.
 *  - S3:       uploads a small file, reads it back through a pre-signed URL (checks
 *              the content type), confirms the bucket is NOT publicly readable, deletes it.
 * Exits with code 1 if any check fails. Never prints secret values.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import StripeLib from 'stripe';
import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getS3 } from '../middleware/upload';
import { signedUrl } from '../services/storage';

type Status = 'PASS' | 'WARN' | 'FAIL';
const results: { status: Status; area: string; message: string }[] = [];
const report = (status: Status, area: string, message: string) => results.push({ status, area, message });

const REQUIRED_WEBHOOK_EVENTS = ['checkout.session.completed', 'charge.refunded'];

async function checkEnv(): Promise<void> {
  const env = process.env;
  if (env.NODE_ENV !== 'production') report('WARN', 'env', `NODE_ENV is "${env.NODE_ENV ?? ''}" (expected "production" on the server).`);
  for (const k of ['MONGO_URI', 'JWT_SECRET', 'FRONTEND_URL']) if (!env[k]) report('FAIL', 'env', `${k} is not set.`);
  if ((env.JWT_SECRET ?? '').length < 32) report('FAIL', 'env', 'JWT_SECRET is shorter than 32 characters.');
  if (env.FRONTEND_URL && !env.FRONTEND_URL.startsWith('https://')) report('WARN', 'env', 'FRONTEND_URL is not https://.');
  if (env.FRONTEND_URL?.endsWith('/')) report('WARN', 'env', 'FRONTEND_URL should not end with a slash.');
  if (!results.some(r => r.area === 'env')) report('PASS', 'env', 'Required variables are set.');
}

async function checkMongo(): Promise<void> {
  try {
    await mongoose.connect(process.env.MONGO_URI as string, { serverSelectionTimeoutMS: 8000 });
    await mongoose.connection.db!.admin().ping();
    report('PASS', 'mongodb', `Connected to "${mongoose.connection.name}" on ${mongoose.connection.host}.`);
  } catch (err: any) {
    report('FAIL', 'mongodb', `Cannot connect: ${err.message}`);
  } finally {
    await mongoose.disconnect().catch(() => undefined);
  }
}

async function checkStripe(): Promise<void> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) { report('WARN', 'stripe', 'STRIPE_SECRET_KEY is not set — paid checkout is disabled.'); return; }
  const live = key.startsWith('sk_live_') || key.startsWith('rk_live_');
  report(live ? 'PASS' : 'WARN', 'stripe', live ? 'Using a live-mode key.' : 'Using a TEST-mode key — real cards will not be charged.');

  const stripe = new (StripeLib as any)(key) as StripeLib;
  try {
    await stripe.balance.retrieve();
    report('PASS', 'stripe', 'Secret key is valid.');
  } catch (err: any) {
    report('FAIL', 'stripe', `Secret key rejected by Stripe: ${err.message}`);
    return;
  }

  const expectedUrl = `${(process.env.FRONTEND_URL ?? '').replace(/\/$/, '')}/api/payments/webhook`;
  try {
    const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
    const ep = endpoints.data.find(e => e.url === expectedUrl);
    if (!ep) {
      report('FAIL', 'stripe', `No webhook endpoint for ${expectedUrl} in this Stripe account/mode.`);
    } else {
      if (ep.status !== 'enabled') report('FAIL', 'stripe', `Webhook endpoint is ${ep.status}.`);
      const events = ep.enabled_events ?? [];
      const missing = events.includes('*') ? [] : REQUIRED_WEBHOOK_EVENTS.filter(e => !events.includes(e));
      if (missing.length) report('FAIL', 'stripe', `Webhook endpoint is missing events: ${missing.join(', ')}.`);
      else if (ep.status === 'enabled') report('PASS', 'stripe', `Webhook endpoint ${expectedUrl} is enabled with the required events.`);
    }
  } catch (err: any) {
    report('WARN', 'stripe', `Could not list webhook endpoints (restricted key?): ${err.message}`);
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? '';
  if (!secret) report('FAIL', 'stripe', 'STRIPE_WEBHOOK_SECRET is not set — webhooks will be rejected.');
  else if (!secret.startsWith('whsec_')) report('FAIL', 'stripe', 'STRIPE_WEBHOOK_SECRET does not start with whsec_.');
  else report('PASS', 'stripe', 'Webhook signing secret is set (its value can only be confirmed by a delivered event).');
}

async function checkS3(): Promise<void> {
  const keys = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'AWS_S3_BUCKET'];
  const missing = keys.filter(k => !process.env[k]);
  if (missing.length === keys.length) { report('WARN', 's3', 'S3 is not configured — uploads are disabled.'); return; }
  if (missing.length) { report('FAIL', 's3', `Missing ${missing.join(', ')}.`); return; }

  const bucket = process.env.AWS_S3_BUCKET as string;
  const key = `preflight/${Date.now()}-${Math.random().toString(36).slice(2)}.txt`;
  const body = `dgh preflight ${new Date().toISOString()}`;
  try {
    await getS3().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: 'text/plain' }));
    report('PASS', 's3', `Upload to bucket "${bucket}" works.`);
  } catch (err: any) {
    report('FAIL', 's3', `Upload failed (check credentials, region and the IAM policy): ${err.name}: ${err.message}`);
    return;
  }
  try {
    const url = await signedUrl(key, 120);
    const res = await fetch(url);
    const text = await res.text();
    if (res.ok && text === body && (res.headers.get('content-type') ?? '').startsWith('text/plain')) {
      report('PASS', 's3', 'Pre-signed URL download works and returns the stored content type.');
    } else {
      report('FAIL', 's3', `Pre-signed URL download returned HTTP ${res.status}.`);
    }
    const publicUrl = url.split('?')[0];
    const anon = await fetch(publicUrl);
    if (anon.ok) report('FAIL', 's3', 'Objects are publicly readable without a signature — turn on "Block all public access".');
    else report('PASS', 's3', `Bucket is private (unsigned request → HTTP ${anon.status}).`);
  } catch (err: any) {
    report('FAIL', 's3', `Pre-signed URL check failed: ${err.message}`);
  } finally {
    await getS3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch((err: any) =>
      report('WARN', 's3', `Could not delete the test object ${key}: ${err.message}`));
  }
}

(async () => {
  await checkEnv();
  await checkMongo();
  await checkStripe();
  await checkS3();
  const icon: Record<Status, string> = { PASS: '✔', WARN: '!', FAIL: '✖' };
  for (const r of results) console.log(`${icon[r.status]} ${r.status.padEnd(4)}  ${r.area.padEnd(8)} ${r.message}`);
  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log(`\n${failed ? `${failed} check(s) failed.` : 'All required checks passed.'}`);
  process.exit(failed ? 1 : 0);
})();
