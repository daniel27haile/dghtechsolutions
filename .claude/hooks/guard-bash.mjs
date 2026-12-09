#!/usr/bin/env node
/**
 * DGH safety guard: a Claude Code PreToolUse hook for the Bash tool.
 * Reads the hook JSON on stdin; exit 0 allows the command, exit 2 blocks it (stderr explains).
 *
 * Blocks:
 *  1. Anything that could connect to a hosted MongoDB (Atlas). Commands that only show text
 *     (grep, cat, sed, git log, …) may mention an address.
 *  2. API servers, scripts, tests and seeds run without a safe local database setup. The
 *     API loads `.env` via `import 'dotenv/config'` (dotenv 16): DOTENV_CONFIG_PATH picks the
 *     file, real env vars win unless DOTENV_CONFIG_OVERRIDE is set. So a run must set
 *     DOTENV_CONFIG_PATH=/dev/null (no .env: no Atlas URI, no live Stripe/S3 keys) and a
 *     literal local MONGO_URI (TEST_MONGO_URI for tests, database name containing "test").
 *  3. git push to main: plain push while on main (or tracking main), refspecs targeting main,
 *     --all/--mirror, force pushes to main. Pushes to other branches are allowed.
 *  4. Stopping the owner's servers: kill/pkill/killall/fuser/kill-port aimed at ports
 *     8000 or 4200, or at a PID that (or whose child) is listening on them.
 *  5. Commands it cannot classify safely (piping into a shell, non-literal values, unreadable
 *     scripts): it fails closed and says why.
 *
 * Limits: it only sees the command line (plus script files it can read). Code that builds a
 * connection string at runtime, imports another file that connects, or is run by a tool
 * other than Bash is not inspected.
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, isAbsolute, basename } from 'node:path';
import { homedir } from 'node:os';

const PROTECTED_PORTS = ['8000', '4200'];
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);
const HOSTED_RE = /mongodb\+srv:\/\/|\.mongodb\.net\b|mongodb-api\.com|cloud\.mongodb\.com/i;
// Patterns are written so this file does not match itself when scanned.
const DB_CODE_RE = /\bdot[e]nv\b|mongoose\.connect\(|Mongo[C]lient|from\s+['"]mongo[d]b['"]|require\(\s*['"]mongo[d]b['"]|py[m]ongo|mo[t]or\.motor/;
const API_DIR = 'dgh-tech-solutions-api';

const TEXT_TOOLS = new Set(['grep', 'egrep', 'fgrep', 'rg', 'ag', 'cat', 'bat', 'head', 'tail', 'less', 'more', 'wc',
  'sort', 'uniq', 'cut', 'tr', 'diff', 'ls', 'find', 'echo', 'printf', 'jq', 'sed', 'file', 'stat', 'true', 'false',
  'test', '[', 'cd', 'pwd', 'which', 'type', 'tee', 'column', 'nl', 'fold', 'strings', 'xxd', 'od', 'md5', 'shasum']);
const GIT_READ = new Set(['grep', 'log', 'diff', 'show', 'status', 'blame', 'ls-files', 'cat-file', 'shortlog']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'fish']);
const INTERPRETERS = new Set(['node', 'python', 'python3', 'ts-node', 'tsx', 'bun', 'deno', 'ruby', 'perl']);
const MONGO_TOOLS = new Set(['mongosh', 'mongo', 'mongodump', 'mongorestore', 'mongoimport', 'mongoexport', 'mongofiles', 'mongostat', 'mongotop']);
const KILLERS = new Set(['kill', 'pkill', 'killall', 'fuser', 'kill-port']);
const PREFIXES = new Set(['sudo', 'nohup', 'time', 'exec', 'command', 'nice', 'caffeinate', 'stdbuf', 'builtin']);

class Block extends Error {}
const block = (msg) => { throw new Block(msg); };

// ---- shell lexing ----------------------------------------------------------------------

/** Pull heredoc bodies out of the text so their lines are not read as commands. */
function splitHeredocs(src) {
  const lines = src.split('\n'); const out = []; const docs = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]; out.push(line);
    const re = /<<(-?)\s*(['"]?)([A-Za-z_][\w.-]*)\2/g; let m; const pending = [];
    while ((m = re.exec(line))) { if (line[m.index - 1] !== '<' && line[m.index + 2] !== '<') pending.push({ delim: m[3], dash: m[1] === '-' }); }
    for (const p of pending) {
      const body = []; i++;
      while (i < lines.length && (p.dash ? lines[i].replace(/^\t+/, '') : lines[i]).trim() !== p.delim) { body.push(lines[i]); i++; }
      docs.push({ line, body: body.join('\n') });
    }
  }
  return { text: out.join('\n'), docs };
}

/**
 * Split into simple commands. Tokens carry `dyn` when they contain an expansion ($ or `).
 * Command substitutions and subshells become their own segments (so they are checked too),
 * and the segments around them are flagged `subst`.
 */
function lex(src) {
  const segs = []; let tokens = []; let cur = ''; let has = false; let dyn = false; let q = null; let subst = false;
  const pushTok = () => { if (has) tokens.push({ t: cur, dyn }); cur = ''; has = false; dyn = false; };
  const endSeg = (sep) => { pushTok(); if (tokens.length) segs.push({ tokens, sep, subst }); tokens = []; subst = false; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q === "'") { if (c === "'") q = null; else cur += c; continue; }
    if (q === '"') {
      if (c === '"') { q = null; continue; }
      if (c === '\\' && i + 1 < src.length) { cur += src[++i]; continue; }
      if (c === '`' || (c === '$' && src[i + 1] === '(')) { // substitution inside double quotes
        dyn = true; const close = c === '`' ? '`' : ')'; let depth = 0; let j = i + (c === '$' ? 2 : 1); let inner = '';
        for (; j < src.length; j++) { const d = src[j]; if (close === ')' && d === '(') depth++; if (d === close) { if (depth === 0) break; depth--; } inner += d; }
        segs.push(...lex(inner).map(s => ({ ...s, subst: true }))); subst = true; i = j; continue;
      }
      if (c === '$') dyn = true;
      cur += c; continue;
    }
    if (c === "'" || c === '"') { q = c; has = true; continue; }
    if (c === '\\') { if (src[i + 1] === '\n') { i++; continue; } cur += src[++i] ?? ''; has = true; continue; }
    if (c === '#' && !has && (i === 0 || /\s/.test(src[i - 1]))) { while (i < src.length && src[i] !== '\n') i++; i--; continue; }
    if (c === '\n' || c === ';') { endSeg(c); continue; }
    if (c === '&') {
      if (src[i + 1] === '&') { i++; endSeg('&&'); }
      else if (src[i - 1] === '>' || src[i + 1] === '>') { cur += c; has = true; }
      else endSeg('&');
      continue;
    }
    if (c === '|') { if (src[i + 1] === '|') { i++; endSeg('||'); } else endSeg('|'); continue; }
    if (c === '`' || c === '(' || c === ')') {
      if (c === '(' && cur.endsWith('$')) cur = cur.slice(0, -1);
      if (c === '(' && cur.endsWith('<')) { cur = cur.slice(0, -1); } // process substitution <( … )
      subst = true; endSeg(c); subst = true; continue; // flag the commands on both sides
    }
    if (/\s/.test(c)) { pushTok(); continue; }
    if (c === '$') dyn = true;
    cur += c; has = true;
  }
  endSeg('end');
  return segs;
}

const REDIRECT_OP = /^\d*(>>?|<<?<?|&>>?|>&|<&)$/;
function words(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].t;
    if (REDIRECT_OP.test(t)) { i++; continue; }        // operator + target
    if (/^\d*(>>?|<<?|&>>?)\S/.test(t)) continue;       // operator glued to target (>file, 2>&1, <<EOF)
    out.push(tokens[i]);
  }
  return out;
}

/** Leading assignments, prefixes (sudo, env, timeout…) stripped; the real program and args. */
function parseSeg(seg) {
  const w = words(seg.tokens); const assigns = {}; let i = 0;
  while (i < w.length) {
    const t = w[i].t;
    if (['{', '}', '!', '[[', ']]'].includes(t)) { i++; continue; }
    const m = /^([A-Za-z_]\w*)=(.*)$/s.exec(t);
    if (m) { assigns[m[1]] = { v: m[2], dyn: w[i].dyn }; i++; continue; }
    if (PREFIXES.has(t)) { i++; while (i < w.length && w[i].t.startsWith('-')) i++; continue; }
    if (t === 'timeout' || t === 'gtimeout') { i++; while (i < w.length && w[i].t.startsWith('-')) i++; i++; continue; }
    if (t === 'env') {
      i++;
      while (i < w.length && w[i].t.startsWith('-')) { if (['-u', '--unset', '-C', '--chdir'].includes(w[i].t)) i++; i++; }
      continue;
    }
    break;
  }
  const argv = w.slice(i);
  return { assigns, argv, prog: argv[0]?.t ?? '', base: basename(argv[0]?.t ?? ''), args: argv.slice(1), sep: seg.sep, subst: seg.subst };
}

// ---- helpers ---------------------------------------------------------------------------

function sh(cmd, args, cwd) {
  return execFileSync(cmd, args, { cwd: cwd || undefined, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000 });
}
function expandPath(p, dir) {
  if (p.startsWith('~')) p = homedir() + p.slice(1);
  return isAbsolute(p) ? p : resolve(dir || process.cwd(), p);
}
function readScript(path, dir) {
  const full = expandPath(path, dir);
  if (!existsSync(full) || !statSync(full).isFile()) return null;
  if (statSync(full).size > 512 * 1024) block(`script ${path} is too large for the guard to inspect.`);
  return readFileSync(full, 'utf8');
}
function mongoHosts(uri) {
  const m = /^mongodb(\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)/i.exec(uri);
  if (!m) return null;
  return { srv: !!m[1], hosts: m[2].split(',').map(h => h.replace(/:\d+$/, '').toLowerCase()) };
}
const isLocalMongo = (uri) => { const h = mongoHosts(uri); return !!h && !h.srv && h.hosts.every(x => LOCAL_HOSTS.has(x)); };
const dbName = (uri) => (/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/i.exec(uri) || [])[1] || '';

function inApi(dir, p) {
  if (dir === null) return true; // unknown directory: assume the worst
  if (dir.includes(`/${API_DIR}`)) return true;
  return p.argv.some(a => a.t.includes(API_DIR));
}

/** Requires a safe, local, literal database configuration for code that may connect. */
function requireSafeDb(env, kind, label) {
  const problems = [];
  const dcp = env.DOTENV_CONFIG_PATH;
  if (!dcp || dcp.dyn || dcp.v !== '/dev/null') problems.push('set DOTENV_CONFIG_PATH=/dev/null so .env (Atlas URI, live Stripe/S3 keys) is not loaded');
  if (env.DOTENV_CONFIG_OVERRIDE && !['', 'false', '0'].includes(env.DOTENV_CONFIG_OVERRIDE.v)) problems.push('remove DOTENV_CONFIG_OVERRIDE');
  if (env.SEED_ALLOW_REMOTE?.v) problems.push('remove SEED_ALLOW_REMOTE');
  const need = kind === 'test' ? 'TEST_MONGO_URI' : 'MONGO_URI';
  if (!env[need]) problems.push(`set ${need} to a local database, e.g. ${need}=mongodb://127.0.0.1:27099/dgh_test_local`);
  for (const [k, val] of Object.entries(env)) {
    const looksDb = /MONGO|DATABASE_URL/.test(k) || /^mongodb(\+srv)?:/i.test(val.v || '');
    if (!looksDb) continue;
    if (val.dyn) problems.push(`${k} must be a literal value (no $ expansion) so the guard can check it`);
    else if (val.v && !isLocalMongo(val.v)) problems.push(`${k} must point at localhost/127.0.0.1`);
  }
  if (kind === 'test' && env.TEST_MONGO_URI && !env.TEST_MONGO_URI.dyn && !/test/i.test(dbName(env.TEST_MONGO_URI.v))) problems.push('the TEST_MONGO_URI database name must contain "test"');
  if (problems.length) block(`${label} could reach a non-local database. To run it: ${problems.join('; ')}.`);
}

/** Does this program run API code that can connect to MongoDB? Returns 'test', 'run' or null. */
function apiRunKind(p) {
  const b = p.base; const a = p.args.map(x => x.t);
  const positional = (list, valued) => { const out = []; for (let i = 0; i < list.length; i++) { if (valued.includes(list[i])) { i++; continue; } if (!list[i].startsWith('-')) out.push(list[i]); } return out; };
  if (['npm', 'pnpm', 'yarn'].includes(b)) {
    const pos = positional(a, ['--prefix', '-C', '--workspace', '-w', '--filter', '--cwd']);
    const sub = pos[0];
    if (!sub) return null;
    if (['ci', 'install', 'i', 'add', 'uninstall', 'remove', 'rm', 'audit', 'ls', 'list', 'outdated', 'view', 'info', 'help',
      'why', 'explain', 'pkg', 'config', 'cache', 'doctor', 'version', 'prune', 'dedupe'].includes(sub)) return null;
    if (sub === 'dlx' || sub === 'exec' || sub === 'x') return 'run';
    const script = sub === 'run' || sub === 'run-script' ? pos[1] : sub === 'test' || sub === 't' ? 'test' : sub;
    if (!script) return null;
    if (['build', 'lint', 'typecheck', 'format'].includes(script)) return null;
    return /test/.test(script) ? 'test' : 'run';
  }
  if (b === 'npx' || b === 'pnpx') {
    const tool = positional(a, ['-p', '--package'])[0];
    if (['tsc', 'eslint', 'prettier', 'ng'].includes(tool)) return null;
    return a.some(x => /(^|\/)tests?\//.test(x)) ? 'test' : 'run';
  }
  if (['node', 'ts-node', 'tsx', 'nodemon', 'bun', 'deno'].includes(b)) {
    if (b === 'node' && a.length && a.every(x => ['-v', '--version', '-h', '--help'].includes(x))) return null;
    return a.includes('--test') || a.some(x => /(^|\/)tests?\//.test(x)) ? 'test' : 'run';
  }
  return null;
}

// ---- rules -----------------------------------------------------------------------------

function checkGitPush(p, dir) {
  let i = 0; const a = p.args.map(x => x.t); let gitDir = dir;
  while (i < a.length && a[i].startsWith('-')) { if (a[i] === '-C') { gitDir = expandPath(a[i + 1] ?? '', dir); i++; } else if (a[i] === '-c') i++; i++; }
  if (a[i] !== 'push') return;
  const rest = a.slice(i + 1); const pos = [];
  for (let j = 0; j < rest.length; j++) {
    const t = rest[j];
    if (['--all', '--mirror'].includes(t)) block('git push --all/--mirror would push main. Push a feature branch instead.');
    if (['--repo', '-o', '--push-option', '--receive-pack', '--exec'].includes(t)) { j++; continue; }
    if (t.startsWith('-')) continue;
    pos.push(t);
  }
  if (p.argv.some(x => x.dyn) || p.subst) block('git push with an expanded value ($…) cannot be checked. Write the branch name literally.');
  let current = null;
  const branch = () => {
    if (current !== null) return current;
    try { current = sh('git', ['symbolic-ref', '--short', '-q', 'HEAD'], gitDir).trim(); }
    catch { block('git push: could not determine the current branch (detached HEAD or not a repository). Name the branch explicitly, e.g. git push origin my-branch.'); }
    return current;
  };
  const refspecs = pos.slice(1);
  if (refspecs.length === 0) {
    if (branch() === 'main') block('Pushing main is blocked: a push to main deploys production. Create a branch (git switch -c my-change) and push that.');
    let upstream = '';
    try { upstream = sh('git', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], gitDir).trim(); } catch { /* no upstream: git will refuse or use the same name */ }
    if (/(^|\/)main$/.test(upstream)) block(`This branch tracks ${upstream}; a plain push would update main. Push with an explicit branch name.`);
    return;
  }
  for (const spec of refspecs) {
    if (spec === '--tags') continue;
    const s = spec.replace(/^\+/, ''); const [src, dst] = s.includes(':') ? s.split(':') : [s, undefined];
    let target = dst ?? src;
    if (target === 'HEAD' || target === '@') target = branch();
    target = target.replace(/^refs\/heads\//, '');
    if (target === 'main') block(`Pushing to main (refspec "${spec}") is blocked: it deploys production. Push a feature branch instead.`);
  }
}

function listeningPorts(pid) {
  const ports = new Set(); const seen = new Set(); const queue = [String(pid)];
  while (queue.length) {
    const cur = queue.shift(); if (seen.has(cur)) continue; seen.add(cur);
    try { for (const l of sh('lsof', ['-nP', '-a', '-p', cur, '-iTCP', '-sTCP:LISTEN', '-Fn']).split('\n')) if (l.startsWith('n')) ports.add(l.split(':').pop()); }
    catch (e) { if (e.status !== 1) block('could not check which ports the target process uses (lsof failed); not stopping it.'); }
    try { queue.push(...sh('pgrep', ['-P', cur]).split('\n').filter(Boolean)); } catch { /* no children */ }
  }
  return ports;
}
function guardPids(pids, how) {
  for (const pid of pids) {
    const hit = [...listeningPorts(pid)].find(port => PROTECTED_PORTS.includes(port));
    if (hit) block(`${how} would stop process ${pid}, which serves port ${hit} (the owner's ${hit === '8000' ? 'API' : 'ng serve'}). Stop only processes you started.`);
  }
}

function checkKill(p, raw) {
  const b = p.base; const a = p.args.map(x => x.t);
  const portRe = new RegExp(`(^|[^\\d])(${PROTECTED_PORTS.join('|')})([^\\d]|$)`);
  if (portRe.test(raw)) block(`stopping processes in a command that mentions port ${PROTECTED_PORTS.join(' or ')} is blocked; those are the owner's API and ng serve.`);
  const literalOnly = !p.subst && !p.argv.some(x => x.dyn);
  const lsofPortsOk = /\blsof\b/.test(raw) && /-\w*i\s*(tcp)?:?\d+/i.test(raw);
  if (b === 'kill') {
    const targets = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-s' || x === '-n') { i++; continue; }
      if (x === '-l' || x === '-L') return;                         // just lists signals
      if (x === '--' || /^-[A-Za-z]+$/.test(x)) continue;           // -KILL, -TERM, …
      if (/^-\d+$/.test(x) && targets.length === 0 && i < a.length - 1 && a[i - 1] !== '--') continue; // -9 signal number
      targets.push(x);
    }
    if (!literalOnly || targets.length === 0) { if (lsofPortsOk) return; block('kill with PIDs from an expansion cannot be checked. Use literal PIDs (e.g. kill 12345) so the guard can confirm they are not the owner\'s servers.'); }
    for (const t of targets) {
      if (/^%\d*$/.test(t)) continue;
      if (!/^\d+$/.test(t)) block(`kill target "${t}" is not a plain PID (process groups and -1 are blocked).`);
    }
    guardPids(targets.filter(t => /^\d+$/.test(t)), 'kill');
    return;
  }
  if (b === 'pkill' || b === 'killall') {
    if (!literalOnly) block(`${b} with expanded values cannot be checked.`);
    let pgArgs;
    if (b === 'pkill') pgArgs = a.filter((x, i) => !/^-(\d+|[A-Z]+|SIG[A-Z]+)$/.test(x) && x !== '--signal' && a[i - 1] !== '--signal');
    else { const names = a.filter(x => !x.startsWith('-')); if (names.length !== 1) block('killall: name exactly one process so the guard can check it.'); pgArgs = ['-x', names[0]]; }
    let pids = [];
    try { pids = sh('pgrep', pgArgs).split('\n').filter(Boolean); } catch (e) { if (e.status === 1) return; block(`could not resolve which processes ${b} would match.`); }
    guardPids(pids.filter(x => x !== String(process.pid)), b);
    return;
  }
  // fuser -k / kill-port with other ports are fine (protected ports were checked above).
}

function checkDocker(p) {
  const a = p.args.map(x => x.t);
  const compose = p.base === 'docker-compose' || a[0] === 'compose';
  const sub = compose ? (p.base === 'docker-compose' ? a : a.slice(1)).find(x => !x.startsWith('-')) : a[0];
  if (compose && ['up', 'run', 'start', 'restart', 'create', 'exec'].includes(sub)) block('docker compose would start the production stack config (hosted MongoDB, live keys). Use the scratch API on port 8100 instead.');
  if (!compose && sub === 'run' && a.some(x => /dgh-backend|--env-file|stack\.env|\.env\b/.test(x))) block('docker run with the backend image or an env file could connect to the hosted database. Use the scratch API instead.');
}

// ---- analysis --------------------------------------------------------------------------

function analyze(command, ctx) {
  if (ctx.depth > 4) block('the command nests shells too deeply for the guard to inspect.');
  const { text, docs } = splitHeredocs(command);
  const segs = lex(text);
  let prevSep = null;
  for (const seg of segs) {
    const p = parseSeg(seg);
    const segPrevSep = prevSep; prevSep = seg.sep;
    if (!p.prog) { // bare assignments update already-exported variables only
      for (const [k, v] of Object.entries(p.assigns)) if (k in ctx.env) ctx.env[k] = v;
      continue;
    }
    ctx.progs.push(p);
    const env = { ...ctx.env, ...p.assigns };
    const b = p.base; const a = p.args.map(x => x.t);

    if (b === 'export') { for (const x of p.args) { const m = /^([A-Za-z_]\w*)=(.*)$/s.exec(x.t); if (m) ctx.env[m[1]] = { v: m[2], dyn: x.dyn }; } continue; }
    if (b === 'unset') { for (const x of a) delete ctx.env[x]; continue; }
    if (b === 'cd' || b === 'pushd') {
      const target = a.find(x => !x.startsWith('-'));
      ctx.dir = !target ? homedir() : p.args.some(x => x.dyn) || target === '-' ? null : expandPath(target, ctx.dir ?? process.cwd());
      continue;
    }
    if (b === 'atlas') block('the Atlas CLI talks to the hosted database account.');

    // Indirection: analyse what will actually run, or refuse.
    if (SHELLS.has(b)) {
      const ci = a.indexOf('-c');
      if (ci > -1) { if (p.args[ci + 1]?.dyn) block(`${b} -c with an expanded command cannot be checked.`); analyze(a[ci + 1] ?? '', { ...ctx, env: { ...env }, depth: ctx.depth + 1 }); continue; }
      const file = a.find(x => !x.startsWith('-'));
      if (file) { const code = readScript(file, ctx.dir); if (code === null) block(`cannot read script ${file} to check it.`); analyze(code, { ...ctx, env: { ...env }, depth: ctx.depth + 1 }); continue; }
      if (segPrevSep === '|') block(`piping into ${b} cannot be checked. Save the script to a file and run it, so the guard can read it.`);
      continue; // heredoc-fed shells are analysed below
    }
    if (b === 'eval') { if (p.args.some(x => x.dyn)) block('eval with expanded values cannot be checked.'); analyze(a.join(' '), { ...ctx, env: { ...env }, depth: ctx.depth + 1 }); continue; }
    if (b === 'source' || b === '.') { const code = readScript(a[0] ?? '', ctx.dir); if (code === null) block(`cannot read ${a[0]} to check it.`); analyze(code, { ...ctx, depth: ctx.depth + 1 }); continue; }
    if (/\.(sh|bash|zsh)$/.test(p.prog) || (p.prog.startsWith('./') && !INTERPRETERS.has(b))) {
      const code = readScript(p.prog, ctx.dir); if (code === null) block(`cannot read ${p.prog} to check it.`);
      analyze(code, { ...ctx, env: { ...env }, depth: ctx.depth + 1 }); continue;
    }
    if (b === 'xargs' || b === 'find') {
      let inner = null;
      if (b === 'xargs') { let i = 0; while (i < a.length && a[i].startsWith('-')) { if (['-I', '-n', '-P', '-L', '-d', '-E', '-s'].includes(a[i])) i++; i++; } inner = p.args.slice(i); }
      else { const e = a.findIndex(x => ['-exec', '-execdir', '-ok', '-okdir'].includes(x)); if (e > -1) inner = p.args.slice(e + 1).filter(x => x.t !== ';' && x.t !== '+' && x.t !== '{}'); }
      if (inner?.length) {
        const sub = { ...parseSeg({ tokens: inner, sep: seg.sep, subst: true }) };
        ctx.progs.push(sub);
        checkProgram(sub, env, ctx, command);
      }
      continue;
    }
    checkProgram(p, env, ctx, command);
  }

  for (const doc of docs) {
    const lineSegs = lex(doc.line);
    const rawOwner = lineSegs.find(sg => sg.tokens.some(t => t.t.startsWith('<<'))) ?? lineSegs[0];
    const ownerSeg = rawOwner ? parseSeg(rawOwner) : null;
    const owner = ownerSeg?.base ?? '';
    ctx.progs.push(ownerSeg ?? { base: '?', args: [] });
    if (SHELLS.has(owner)) analyze(doc.body, { ...ctx, env: { ...ctx.env, ...(ownerSeg?.assigns ?? {}) }, depth: ctx.depth + 1 });
    else if (INTERPRETERS.has(owner) || MONGO_TOOLS.has(owner)) scanCode(doc.body, { ...ctx.env, ...(ownerSeg?.assigns ?? {}) }, `${owner} heredoc`, ctx);
  }
}

function scanCode(code, env, label, ctx) {
  if (HOSTED_RE.test(code)) block(`${label} contains a hosted MongoDB address.`);
  if (DB_CODE_RE.test(code)) requireSafeDb(env, 'run', label);
}

function checkProgram(p, env, ctx, raw) {
  const b = p.base; const a = p.args.map(x => x.t);
  if (b === 'git') return checkGitPush(p, ctx.dir);
  if (KILLERS.has(b) || (b === 'npx' && a.includes('kill-port'))) return checkKill(p, raw);
  if (b === 'docker' || b === 'docker-compose') return checkDocker(p);
  if (MONGO_TOOLS.has(b)) {
    for (let i = 0; i < a.length; i++) {
      const v = a[i].replace(/^--(uri|host)=/, '');
      if (/^mongodb/i.test(v) && !isLocalMongo(v)) block(`${b} is pointed at a non-local database.`);
      if ((a[i] === '--host' || a[i] === '-h') && a[i + 1] && !LOCAL_HOSTS.has(a[i + 1].split(':')[0])) block(`${b} is pointed at a non-local host.`);
    }
    if (p.argv.some(x => x.dyn)) block(`${b} with expanded values cannot be checked.`);
    const file = a.find(x => /\.(js|mjs)$/.test(x)); if (file) { const code = readScript(file, ctx.dir); if (code) scanCode(code, env, file, ctx); }
    return;
  }
  const kind = apiRunKind(p);
  if (kind && inApi(ctx.dir, p)) return requireSafeDb(env, kind, `"${[p.prog, ...a].join(' ').slice(0, 80)}" (API code)`);
  if (INTERPRETERS.has(b)) {
    const ei = a.findIndex(x => ['-e', '-p', '--eval', '--print', '-c'].includes(x));
    if (ei > -1) { if (p.args[ei + 1]?.dyn) block(`${b} with expanded inline code cannot be checked.`); return scanCode(a[ei + 1] ?? '', env, `${b} inline code`, ctx); }
    const file = a.find(x => !x.startsWith('-') && /\.(m?[jt]s|cjs|py|rb|pl)$/.test(x));
    if (file) { const code = readScript(file, ctx.dir); if (code !== null) scanCode(code, env, file, ctx); }
  }
}

// ---- entry -----------------------------------------------------------------------------

function initialEnv() {
  const env = {};
  for (const k of ['DOTENV_CONFIG_PATH', 'DOTENV_CONFIG_OVERRIDE', 'MONGO_URI', 'TEST_MONGO_URI', 'SEED_ALLOW_REMOTE']) {
    if (process.env[k] !== undefined) env[k] = { v: process.env[k], dyn: false };
  }
  return env;
}

export function evaluate(command, cwd) {
  const ctx = { dir: cwd || process.cwd(), env: initialEnv(), progs: [], depth: 0 };
  analyze(command, ctx);
  if (HOSTED_RE.test(command)) {
    const textOnly = ctx.progs.every(p => {
      const a = (p.args ?? []).map(x => x.t);
      if (p.base === 'git') { const sub = a.find(x => !x.startsWith('-')); return GIT_READ.has(sub); }
      if (p.base === 'find' && a.some(x => /^-(exec|execdir|ok|okdir|delete)$/.test(x))) return false;
      return TEXT_TOOLS.has(p.base);
    });
    if (!textOnly) block('this command mentions a hosted MongoDB (Atlas) address and runs something that could connect to it. Only text tools (grep, cat, sed, git log…) may mention it. Use a local database such as mongodb://127.0.0.1:27099/dgh_test_local.');
  }
}

const isMain = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('guard-bash.mjs');
if (isMain) {
  let input = '';
  try { input = readFileSync(0, 'utf8'); } catch { /* empty */ }
  try {
    const data = JSON.parse(input || '{}');
    if (data.tool_name && data.tool_name !== 'Bash') process.exit(0);
    const command = data.tool_input?.command;
    if (typeof command !== 'string') process.exit(0);
    evaluate(command, data.cwd);
    process.exit(0);
  } catch (e) {
    const reason = e instanceof Block ? e.message : `the guard could not parse this command safely (${e.message}).`;
    process.stderr.write(`DGH safety guard blocked this command: ${reason}\n`);
    process.exit(2);
  }
}
