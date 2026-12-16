#!/usr/bin/env node
/**
 * Load test: simulated visitors browsing the public site, to see how much traffic the stack takes
 * before it slows down or fails. No dependencies (Node 22+).
 *
 *   node deploy/load-test.mjs --url http://127.0.0.1:8100 --users 200 --duration 60
 *
 * Each virtual user repeatedly "opens a page" (home, course list, a course, resource list, a
 * resource): it fires that page's API calls at once, like the browser does, records page-view
 * analytics, then pauses 1–3 s before the next page. Users start gradually over --ramp seconds.
 *
 * Point it at a LOCAL or STAGING copy, never the live site:
 *   - real visitors would feel it, and every visit writes an analytics row;
 *   - all requests come from one IP, so the API's general limit (1000 per 15 min per IP) blocks
 *     the test within seconds. On the target, set API_RATE_LIMIT_MAX=10000000 in the API's .env
 *     for the test and remove it afterwards (the API logs a warning while it is raised).
 * The script refuses any host but localhost unless you pass --allow-remote.
 *
 * Options
 *   --url <origin>      site or API origin; requests go to <origin>/api/...   (required)
 *   --users <n>         concurrent visitors at full load                       (default 50)
 *   --duration <s>      seconds at full load, after the ramp                   (default 30)
 *   --ramp <s>          seconds to start all visitors                          (default 10)
 *   --think <ms>        pause between pages: random from <ms> to 3x            (default 1000)
 *   --insecure          accept a self-signed HTTPS certificate (local Caddy)
 *   --allow-remote      allow a host other than localhost (staging only)
 */

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (!a.startsWith('--')) return acc;
    const next = all[i + 1];
    acc.push([a.slice(2), next && !next.startsWith('--') ? next : true]);
    return acc;
  }, []),
);

const fail = (msg) => { console.error(`load-test: ${msg}`); process.exit(1); };
if (!args.url || args.url === true) fail('give --url, e.g. --url http://127.0.0.1:8100');

let origin;
try { origin = new URL(args.url).origin; } catch { fail(`--url is not a valid URL: ${args.url}`); }
const host = new URL(origin).hostname;
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host) && !args['allow-remote']) {
  fail(`${host} is not localhost. Load-test a staging copy, never the live site, and pass --allow-remote to confirm.`);
}
if (args.insecure) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const num = (v, d) => (v === undefined || v === true ? d : Math.max(0, Number(v)) || d);
const USERS = num(args.users, 50);
const DURATION_S = num(args.duration, 30);
const RAMP_S = num(args.ramp, 10);
const THINK_MS = num(args.think, 1000);
const API = `${origin}/api`;

// ── Results ─────────────────────────────────────────────────────────────────
const latencies = [];
const statuses = new Map();
let hits = 0, misses = 0, networkErrors = 0, pages = 0;
const errorSamples = new Map();

async function call(method, path, body) {
  const started = performance.now();
  try {
    const res = await fetch(API + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    await res.arrayBuffer();
    latencies.push(performance.now() - started);
    statuses.set(res.status, (statuses.get(res.status) ?? 0) + 1);
    const cache = res.headers.get('x-cache');
    if (cache === 'HIT') hits++; else if (cache === 'MISS') misses++;
    return res;
  } catch (err) {
    networkErrors++;
    const key = err?.cause?.code ?? err?.name ?? 'error';
    errorSamples.set(key, (errorSamples.get(key) ?? 0) + 1);
    return null;
  }
}

// ── What a visitor's pages request ──────────────────────────────────────────
let courseSlugs = [];
let resourceIds = [];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const shell = ['/settings', '/content'];
const PAGES = {
  home:      () => [...shell, '/services', '/courses', '/resources/featured', '/resources/new-releases', '/resources/top-rated'],
  courses:   () => [...shell, '/courses', '/courses/categories', '/courses/cohorts/upcoming'],
  course:    () => courseSlugs.length ? [...shell, `/courses/${pick(courseSlugs)}`] : PAGES.courses(),
  resources: () => [...shell, '/resources'],
  resource:  () => {
    if (!resourceIds.length) return PAGES.resources();
    const id = pick(resourceIds);
    return [...shell, `/resources/${id}`, `/reviews/${id}`, `/reviews/${id}/summary`];
  },
};
const MIX = ['home', 'home', 'home', 'courses', 'course', 'course', 'resources', 'resource', 'resource'];

async function openPage(sessionId) {
  const name = pick(MIX);
  await Promise.all([
    ...PAGES[name]().map((p) => call('GET', p)),
    call('POST', '/analytics/track', { path: `/${name}`, referrer: '', sessionId }),
  ]);
  pages++;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function visitor(stopAt) {
  const sessionId = `load-${Math.random().toString(36).slice(2, 12)}`;
  while (performance.now() < stopAt) {
    await openPage(sessionId);
    await sleep(THINK_MS + Math.random() * THINK_MS * 2);
  }
}

// ── Run ─────────────────────────────────────────────────────────────────────
async function discover() {
  const health = await call('GET', '/health');
  if (!health) fail(`cannot reach ${API}/health`);
  const list = async (path) => {
    const res = await fetch(API + path).catch(() => null);
    const json = res?.ok ? await res.json().catch(() => null) : null;
    return Array.isArray(json?.data) ? json.data : [];
  };
  courseSlugs = (await list('/courses')).map((c) => c.slug).filter(Boolean);
  resourceIds = (await list('/resources')).map((r) => r._id ?? r.id).filter(Boolean);
  latencies.length = 0; statuses.clear(); hits = misses = 0;
}

function pct(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

function report(elapsedS) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const total = latencies.length + networkErrors;
  const ok = [...statuses].filter(([s]) => s < 400).reduce((n, [, c]) => n + c, 0);
  const limited = statuses.get(429) ?? 0;
  const ms = (v) => `${v.toFixed(0)} ms`;
  console.log('\n── Results ───────────────────────────────────────────');
  console.log(`Target            ${API}`);
  console.log(`Visitors          ${USERS} (ramp ${RAMP_S}s, then ${DURATION_S}s at full load)`);
  console.log(`Page views        ${pages}  (${(pages / elapsedS).toFixed(1)}/s)`);
  console.log(`API requests      ${total}  (${(total / elapsedS).toFixed(1)}/s)`);
  console.log(`Succeeded         ${ok} of ${total} (${total ? ((ok / total) * 100).toFixed(1) : 0}%)`);
  console.log(`Latency           p50 ${ms(pct(sorted, 50))} · p95 ${ms(pct(sorted, 95))} · p99 ${ms(pct(sorted, 99))} · max ${ms(sorted.at(-1) ?? 0)}`);
  if (hits + misses) console.log(`Public cache      ${((hits / (hits + misses)) * 100).toFixed(1)}% of cacheable reads served from memory`);
  console.log(`Status codes      ${[...statuses].sort().map(([s, c]) => `${s}×${c}`).join('  ') || '—'}`);
  if (networkErrors) console.log(`Network errors    ${networkErrors}  (${[...errorSamples].map(([k, c]) => `${k}×${c}`).join(', ')})`);
  if (limited) console.log('\nNote: 429 = rate limited. Set API_RATE_LIMIT_MAX on the target for the test (see the top of this file).');
  if (!courseSlugs.length && !resourceIds.length) console.log('\nNote: the target has no published courses or resources, so detail pages fell back to list pages.');
  console.log('\nRough guide: p95 under ~500 ms with no errors is healthy; rising p95 or 5xx/timeouts means the server is saturated.');
}

await discover();
console.log(`Load test → ${API}: ${courseSlugs.length} courses, ${resourceIds.length} resources found. Ramping to ${USERS} visitors…`);

const start = performance.now();
const stopAt = start + (RAMP_S + DURATION_S) * 1000;
const ticker = setInterval(() => {
  const s = ((performance.now() - start) / 1000).toFixed(0);
  process.stdout.write(`\r  ${s}s · ${pages} page views · ${latencies.length + networkErrors} requests   `);
}, 1000);

const runs = [];
for (let i = 0; i < USERS; i++) {
  runs.push(sleep((RAMP_S * 1000 * i) / USERS).then(() => visitor(stopAt)));
}
await Promise.all(runs);
clearInterval(ticker);
report((performance.now() - start) / 1000);
