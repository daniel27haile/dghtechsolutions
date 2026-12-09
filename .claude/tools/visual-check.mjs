#!/usr/bin/env node
/**
 * Visual check for the DGH client: serves a built client, proxies /api to a scratch API,
 * opens each page in headless Chrome at each width, and saves full-page screenshots plus a
 * report of console errors, failed requests and horizontal overflow.
 *
 * Needs Node 22+ (global fetch/WebSocket) and Google Chrome. No npm dependencies.
 *
 *   node .claude/tools/visual-check.mjs \
 *     --dist dgh-tech-solutions-client/dist/dgh-tech-solutions-client/browser \
 *     --api  http://127.0.0.1:8100 \
 *     --paths /,/workspace/insights --widths 1440,390 \
 *     --out  /path/to/scratch/shots [--signup]
 *
 * --login email,password  signs the pages in as an existing learner, e.g. the demo learner
 *                         from .claude/tools/seed-demo.mjs.
 * --admin email,password  signs the pages in as an admin (POST /api/auth/login), for /admin/* pages.
 *                         Can be combined with --login.
 * --signup registers a throwaway learner on the scratch API and signs the pages in as them.
 * --wait   extra settle time per page in ms (default 1500).
 * --click  CSS selectors (separated by ;) to click in order after the page settles, e.g. to
 *          screenshot an open menu: --click ".lp__btn". Missing selectors are reported, not fatal.
 * --touch  emulate a touch screen (pointer: coarse) at every width, e.g. phones in landscape.
 * --height viewport height in px (default 844 up to 640px wide, otherwise 900). A --widths entry
 *          can also set its own height: --widths 1440,844x390.
 * --eval   a JS expression evaluated after the clicks; its JSON result is printed per page/width.
 * Never point --api at production: --signup creates a real account there.
 */
import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));

const dist = args.dist && resolve(args.dist);
const api = (args.api || 'http://127.0.0.1:8100').replace(/\/$/, '');
const out = resolve(args.out || 'visual-check');
const paths = String(args.paths || '/').split(',');
// Each entry is a width, or WIDTHxHEIGHT (e.g. 844x390 for a phone in landscape).
const sizes = String(args.widths || '1440,390').split(',').map(v => v.split('x').map(Number));
const settle = Number(args.wait || 1500);
const chromeBin = args.chrome || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

if (!dist || !existsSync(join(dist, 'index.html'))) {
  console.error(`--dist must point at a built client folder containing index.html (got ${dist}).`);
  process.exit(2);
}
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(new URL(api).hostname)) {
  console.error('Refusing to run against a non-local API: --login/--signup would sign in or create accounts there.');
  process.exit(2);
}

const watchdog = setTimeout(() => { console.error('Timed out after 180s.'); process.exit(1); }, 180_000);

// ---- static server + /api proxy ------------------------------------------------------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.data': 'application/octet-stream', '.zip': 'application/zip', '.txt': 'text/plain' };

const server = createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = { ...req.headers }; delete headers.host;
      const r = await fetch(api + req.url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
      res.writeHead(r.status, Object.fromEntries([...r.headers].filter(([k]) => !['content-encoding', 'content-length', 'transfer-encoding'].includes(k))));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    let file = join(dist, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(dist) || !(await stat(file).catch(() => null))?.isFile()) file = join(dist, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch (e) {
    res.writeHead(502); res.end(String(e));
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// ---- optional throwaway learner ------------------------------------------------------
let session = null;
if (args.login) {
  const [email, ...rest] = String(args.login).split(',');
  const r = await fetch(`${api}/api/users/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: rest.join(',') }) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.token) { console.error(`Login failed (${r.status}): ${body.message || ''}`); process.exit(1); }
  session = { token: body.token, user: body.data };
} else if (args.signup) {
  const email = `visual-${Date.now()}@example.test`;
  const r = await fetch(`${api}/api/users/register`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Visual Check', email, password: 'visual-check-pass-123' }) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.token) { console.error(`Sign-up failed (${r.status}): ${body.message || ''}`); process.exit(1); }
  session = { token: body.token, user: body.data };
}

// ---- optional admin session ---------------------------------------------------------
let adminSession = null;
if (args.admin) {
  const [email, ...rest] = String(args.admin).split(',');
  const r = await fetch(`${api}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: rest.join(',') }) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.token) { console.error(`Admin login failed (${r.status}): ${body.message || ''}`); process.exit(1); }
  adminSession = { token: body.token, admin: body.admin };
}

// ---- Chrome over CDP -----------------------------------------------------------------
const profile = await mkdtemp(join(tmpdir(), 'dgh-visual-'));
const chrome = spawn(chromeBin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

let port;
for (let i = 0; i < 100 && !port; i++) {
  await new Promise(r => setTimeout(r, 100));
  port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0];
}
if (!port) { console.error('Chrome did not start.'); process.exit(1); }

const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map(); const listeners = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) { const { r, j } = pending.get(m.id); pending.delete(m.id); m.error ? j(new Error(m.error.message)) : r(m.result); }
  else if (m.method) listeners.forEach(fn => fn(m));
};
const send = (method, params = {}) => new Promise((r, j) => { const id = ++seq; pending.set(id, { r, j }); ws.send(JSON.stringify({ id, method, params })); });

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
if (session) {
  await send('Page.addScriptToEvaluateOnNewDocument', { source:
    `localStorage.setItem('dgh_user_token', ${JSON.stringify(session.token)});` +
    `localStorage.setItem('dgh_user', ${JSON.stringify(JSON.stringify(session.user))});` });
}

if (adminSession) {
  await send('Page.addScriptToEvaluateOnNewDocument', { source:
    `localStorage.setItem('dgh_token', ${JSON.stringify(adminSession.token)});` +
    `localStorage.setItem('dgh_admin', ${JSON.stringify(JSON.stringify(adminSession.admin))});` });
}

let issues = [];
listeners.push(m => {
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
    issues.push('console: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
  if (m.method === 'Runtime.exceptionThrown') issues.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400)
    issues.push(`http ${m.params.response.status}: ${m.params.response.url.replace(base, '')}`);
  if (m.method === 'Network.loadingFailed' && !m.params.canceled) issues.push(`request failed: ${m.params.errorText}`);
});

await mkdir(out, { recursive: true });
const report = [];
for (const [width, h] of sizes) {
  const height = h || Number(args.height) || (width <= 640 ? 844 : 900);
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 640 || !!args.touch });
  await send('Emulation.setTouchEmulationEnabled', { enabled: !!args.touch, maxTouchPoints: args.touch ? 5 : 1 });
  for (const path of paths) {
    issues = [];
    const loaded = new Promise(r => { const fn = m => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } }; listeners.push(fn); });
    await send('Page.navigate', { url: base + path });
    await Promise.race([loaded, new Promise(r => setTimeout(r, 15_000))]);
    await new Promise(r => setTimeout(r, settle));
    for (const sel of args.click ? String(args.click).split(';').map(x => x.trim()).filter(Boolean) : []) {
      const { result: c } = await send('Runtime.evaluate', { returnByValue: true, expression:
        `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; })()` });
      if (!c.value) issues.push(`click: no element matches ${sel}`);
      await new Promise(r => setTimeout(r, 600));
    }
    if (args.eval) {
      const { result: ev } = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: String(args.eval) });
      console.log(`   eval @${width}: ${JSON.stringify(ev.value ?? ev.description)}`);
    }
    const { result } = await send('Runtime.evaluate', { returnByValue: true, expression:
      `({ overflow: document.documentElement.scrollWidth - window.innerWidth, height: document.documentElement.scrollHeight, url: location.pathname + location.search })` });
    const { overflow, height: pageHeight, url } = result.value;
    const shotH = Math.min(pageHeight, 12_000);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: shotH, scale: 1 } });
    const name = `${(path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home')}@${width}${h ? 'x' + h : ''}.png`;
    await writeFile(join(out, name), Buffer.from(shot.data, 'base64'));
    const entry = { path, width, landedOn: url, file: join(out, name), pageHeight, overflowPx: overflow, issues: [...new Set(issues)] };
    report.push(entry);
    console.log(`${overflow > 0 || entry.issues.length ? '!!' : 'ok'} ${path} @${width} → ${name}` +
      (url !== path ? ` (landed on ${url})` : '') + (overflow > 0 ? ` · overflows by ${overflow}px` : '') +
      entry.issues.map(i => `\n     ${i}`).join(''));
  }
}
await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`\nReport: ${join(out, 'report.json')}`);

clearTimeout(watchdog);
ws.close(); chrome.kill(); server.close();
await rm(profile, { recursive: true, force: true }).catch(() => {});
process.exit(0);
