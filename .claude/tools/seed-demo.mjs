#!/usr/bin/env node
/**
 * Fills a LOCAL scratch API with a demo learner's workspace, so screenshots and reviews
 * show real screens (calendar, applications, insights, bell) instead of empty states.
 *
 *   node .claude/tools/seed-demo.mjs [--api http://127.0.0.1:8100]
 *
 * - API-only: everything goes through the public endpoints (same validation as the app).
 * - Local-only: refuses any API that isn't localhost / 127.0.0.1 / ::1.
 * - Repeatable: one stable demo learner. Each run deletes that learner's demo records
 *   (applications with a DEMO- job id, tasks marked "(demo data)") and recreates them.
 * - Dates are relative to today (local calendar days), so the data always looks current.
 * - Synthetic data only. Prints the demo login; never reads .env files.
 *
 * Courses can't be created through the API without an admin account (admins come from a
 * database script), so the seed only enrolls the learner in a free course that already
 * exists on the scratch API, and otherwise reports that it skipped enrollment.
 */

export const DEMO_LOGIN = { name: 'Demo Learner', email: 'demo.learner@example.test', password: 'demo-learner-pass-2026' };
const DEMO_JOB_ID = /^DEMO-/;
const DEMO_TASK_MARK = '(demo data)';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const api = String(arg('api', 'http://127.0.0.1:8100')).replace(/\/$/, '');

let host;
try { host = new URL(api).hostname; } catch { fail(`--api is not a valid URL: ${api}`); }
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) fail(`Refusing to seed a non-local API (${host}). Use a scratch API on localhost.`);

function fail(msg) { console.error(`seed-demo: ${msg}`); process.exit(1); }

/** Local calendar day `offset` days from today, as YYYY-MM-DD. */
function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let token = '';
async function call(method, path, body) {
  const res = await fetch(`${api}/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, body: json };
}
async function must(method, path, body) {
  const r = await call(method, path, body);
  if (!r.ok) fail(`${method} ${path} → ${r.status} ${r.body?.message ?? ''}`);
  return r.body;
}

// ---- demo data (offsets are days from today; negative = past) -----------------------
const APPLICATIONS = [
  { company: 'Northwind Analytics', jobTitle: 'Frontend Engineer', status: 'Offer', applied: -52,
    rounds: [
      { date: -45, type: 'Phone screen', status: 'completed', difficulty: 'Easy', outcome: 'Moved to technical round' },
      { date: -38, type: 'Technical', status: 'completed', difficulty: 'Medium', questions: 'Build a filterable table in Angular; explain change detection.' },
      { date: -24, type: 'Final', status: 'completed', difficulty: 'Medium', outcome: 'Verbal offer the next day' },
    ],
    followUps: [{ date: -20, recruiterName: 'Priya Shah', contactMethod: 'Email', notes: 'Received the written offer.' }] },
  { company: 'Bluepeak Health', jobTitle: 'Angular Developer', status: 'Applied', applied: -21,
    rounds: [
      { date: -14, type: 'Phone screen', status: 'completed', difficulty: 'Easy' },
      { date: 2, time: '10:30', type: 'Technical', status: 'scheduled' },
    ] },
  { company: 'Harborline Logistics', jobTitle: 'Full-stack Developer', status: 'Applied', applied: -30,
    rounds: [{ date: -2, time: '14:00', type: 'Technical', status: 'scheduled' }] }, // past, not yet logged
  { company: 'Cedar & Stone Bank', jobTitle: 'Software Engineer I', status: 'Applied', applied: -35,
    rounds: [
      { date: -20, type: 'Behavioral', status: 'completed', difficulty: 'Easy' },
      { date: -12, type: 'Onsite', status: 'completed', difficulty: 'Hard', lessonsLearned: 'Practise system design trade-offs out loud.' },
      { date: -8, type: 'HR', status: 'cancelled', outcome: 'Rescheduled by the recruiter' },
    ],
    followUps: [{ date: -5, recruiterName: 'Marcus Lee', contactMethod: 'Email', notes: 'Asked about the timeline.', futureFollowUp: 3 }] },
  { company: 'Lumen Retail', jobTitle: 'Web Developer', status: 'Applied', applied: -6,
    followUps: [{ date: -2, contactMethod: 'LinkedIn', notes: 'Connected with the hiring manager.', futureFollowUp: 0 }] },
  { company: 'Vela Payments', jobTitle: 'Angular Engineer', status: 'Applied', applied: -12,
    followUps: [{ date: -4, recruiterName: 'Dana Okafor', contactMethod: 'Phone', notes: 'Said they would reply this week.', futureFollowUp: -1 }] },
  { company: 'Orbit Learning', jobTitle: 'Junior Developer', status: 'Applied', applied: -3 },
  { company: 'Kestrel Systems', jobTitle: 'Frontend Developer', status: 'Preparing' },
  { company: 'Pinecrest Media', jobTitle: 'React Developer', status: 'Rejected', applied: -80,
    rounds: [{ date: -70, type: 'Phone screen', status: 'completed', difficulty: 'Medium', outcome: 'Not moving forward' }] },
  { company: 'Granite Cloud', jobTitle: 'DevOps Engineer', status: 'Withdrawn', applied: -110,
    rounds: [{ date: -100, type: 'Phone screen', status: 'completed', difficulty: 'Easy' }] },
  { company: 'Riverbend Insurance', jobTitle: 'Software Developer', status: 'No Response', applied: -150 },
  { company: 'Sunfield Energy', jobTitle: 'UI Engineer', status: 'Rejected', applied: -190,
    rounds: [{ date: -175, type: 'Technical', status: 'completed', difficulty: 'Hard' }] },
  { company: 'Maple Street Labs', jobTitle: 'Junior Web Developer', status: 'No Response', applied: -220 },
  { company: 'Quarry Games', jobTitle: 'Frontend Intern', status: 'Rejected', applied: -240 },
];

const TASKS = [
  { title: 'Update resume with the playground project', due: -3 },
  { title: 'Prepare questions for the Bluepeak technical round', due: 0, time: '16:00' },
  { title: 'Mock technical interview with a friend', due: 1, time: '18:30' },
  { title: 'Research the Harborline engineering team', due: 4 },
  { title: 'Send a thank-you note to Cedar & Stone', due: -7, done: true },
  { title: 'Finish the Python practice set', due: -1, done: true },
  { title: 'Read about salary negotiation' },
];

// ---- run ------------------------------------------------------------------------------
const health = await call('GET', '/health').catch(() => null);
if (!health?.ok) fail(`API at ${api} is not reachable or its database is down.`);

// Sign in as the stable demo learner (create it on first run).
let auth = await call('POST', '/users/register', DEMO_LOGIN);
if (auth.status === 409) auth = await call('POST', '/users/login', { email: DEMO_LOGIN.email, password: DEMO_LOGIN.password });
if (auth.status === 429) fail('login rate limit hit (10 per 15 minutes); wait and retry.');
if (!auth.ok || !auth.body.token) fail(`could not sign in the demo learner (${auth.status} ${auth.body?.message ?? ''}).`);
token = auth.body.token;

// Reset: delete only this learner's demo-marked records.
const existingApps = (await must('GET', '/job-applications')).data ?? [];
const existingTasks = (await must('GET', '/tasks')).data ?? [];
let removed = 0;
for (const a of existingApps) if (DEMO_JOB_ID.test(a.jobId ?? '')) { await must('DELETE', `/job-applications/${a._id ?? a.id}`); removed++; }
for (const t of existingTasks) if ((t.details ?? '').includes(DEMO_TASK_MARK)) { await must('DELETE', `/tasks/${t._id ?? t.id}`); removed++; }
const kept = existingApps.length + existingTasks.length - removed;

// Recreate applications. Rounds go in before the final stage is set, because pipeline
// stages follow the rounds automatically; ended stages (Offer, Rejected, …) never change.
let rounds = 0, followUps = 0;
for (const [i, a] of APPLICATIONS.entries()) {
  const created = (await must('POST', '/job-applications', {
    company: a.company, jobTitle: a.jobTitle, jobId: `DEMO-${String(i + 1).padStart(2, '0')}`,
    applicationDate: a.applied === undefined ? undefined : day(a.applied),
    status: a.status === 'Offer' || a.status === 'Rejected' || a.status === 'Withdrawn' || a.status === 'No Response' ? 'Applied' : a.status,
  })).data;
  const id = created._id ?? created.id;
  for (const r of a.rounds ?? []) {
    const { date, ...rest } = r;
    await must('POST', `/job-applications/${id}/interview-rounds`, { ...rest, date: day(date) });
    rounds++;
  }
  for (const f of a.followUps ?? []) {
    const { date, futureFollowUp, ...rest } = f;
    await must('POST', `/job-applications/${id}/follow-ups`, {
      ...rest, date: day(date), futureFollowUpDate: futureFollowUp === undefined ? undefined : day(futureFollowUp),
    });
    followUps++;
  }
  if (['Offer', 'Rejected', 'Withdrawn', 'No Response'].includes(a.status)) {
    await must('PATCH', `/job-applications/${id}`, { status: a.status });
  }
}

// Recreate tasks (the API ignores `completed` on create, so finished ones are patched).
for (const t of TASKS) {
  const created = (await must('POST', '/tasks', {
    title: t.title, details: `Synthetic task for screenshots ${DEMO_TASK_MARK}`,
    dueDate: t.due === undefined ? undefined : day(t.due), dueTime: t.time,
  })).data;
  if (t.done) await must('PATCH', `/tasks/${created._id ?? created.id}`, { completed: true });
}

// Enrollment: only in a free self-paced course that already exists (no admin API access).
let enrollment = 'skipped: no free self-paced course exists on this API (courses need an admin, which only a database script can create)';
const courses = (await call('GET', '/courses')).body?.data ?? [];
const free = courses.find(c => c.selfPaced?.enabled && !(c.selfPaced.price > 0) && !(c.selfPaced.salePrice > 0));
if (free) {
  const r = await call('POST', `/courses/${free._id ?? free.id}/enroll`, { format: 'SELF_PACED' });
  enrollment = r.ok ? `enrolled in "${free.title}"` : `skipped: enroll failed (${r.status} ${r.body?.message ?? ''})`;
}

console.log(`Demo data ready on ${api}
  Login:        ${DEMO_LOGIN.email} / ${DEMO_LOGIN.password}
  Reset:        removed ${removed} demo records${kept ? `, kept ${kept} non-demo records` : ''}
  Applications: ${APPLICATIONS.length} (${rounds} interview rounds, ${followUps} follow-ups)
  Tasks:        ${TASKS.length}
  Course:       ${enrollment}

Screenshots: node .claude/tools/visual-check.mjs --login ${DEMO_LOGIN.email},${DEMO_LOGIN.password} --api ${api} ...`);
