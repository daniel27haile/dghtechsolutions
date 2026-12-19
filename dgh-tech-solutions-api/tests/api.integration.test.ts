/**
 * API integration tests for access control and data-exposure rules.
 *
 * Runs the real server against a disposable MongoDB database:
 *   TEST_MONGO_URI=mongodb://127.0.0.1:27017/dgh_test npm test
 *
 * Safety: refuses to run unless the database name contains "test", and the
 * database is dropped at the start of the run. Never point this at production.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import AdminUser from '../models/AdminUser';
import User from '../models/User';
import Resource from '../models/Resource';
import McqQuestion from '../models/McqQuestion';
import PurchaseAccess from '../models/PurchaseAccess';
import Course from '../models/Course';
import ContactMessage from '../models/ContactMessage';

const MONGO = process.env.TEST_MONGO_URI ?? '';
const SECRET = 'integration-test-secret-integration-test-secret-1234';
const PORT = 8300 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}/api`;
let server: ChildProcess;

const skip = !MONGO ? 'TEST_MONGO_URI not set' : !/test/i.test(new URL(MONGO).pathname) ? 'TEST_MONGO_URI database name must contain "test"' : false;

const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
const adminToken = (id: string) => jwt.sign({ id }, SECRET, { expiresIn: '1h' });
const userToken = (id: string) => jwt.sign({ id, type: 'user' }, SECRET, { expiresIn: '1h' });

async function api(method: string, url: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, body: json };
}

before(async () => {
  if (skip) return;
  await mongoose.connect(MONGO);
  await mongoose.connection.db!.dropDatabase();

  const admin = await AdminUser.create({ username: 'admin1', email: 'admin1@test.local', password: 'Password#12345', fullName: 'Admin', role: 'admin' } as any);
  const pubA = await AdminUser.create({ username: 'puba', email: 'puba@test.local', password: 'Password#12345', fullName: 'Pub A', role: 'publisher' } as any);
  const pubB = await AdminUser.create({ username: 'pubb', email: 'pubb@test.local', password: 'Password#12345', fullName: 'Pub B', role: 'publisher' } as any);
  const buyer = await User.create({ name: 'Buyer', email: 'buyer@test.local', password: 'Password#12345' });
  const visitor = await User.create({ name: 'Visitor', email: 'visitor@test.local', password: 'Password#12345' });

  const paidPdf = await Resource.create({ title: 'Paid Guide', description: 'd', category: 'Interview Questions', type: 'PDF', isPaid: true, price: 10, pdfUrl: 'https://files.test/secret.pdf', isPublished: true, ownerId: pubB._id });
  const quiz = await Resource.create({ title: 'Pub B Quiz', description: 'd', category: 'Multiple Choice Practice', type: 'MULTIPLE_CHOICE', isPaid: true, price: 5, isPublished: true, ownerId: pubB._id });
  await McqQuestion.collection.insertOne({ resourceId: quiz._id, question: 'Q?', correctAnswer: 'A', phase: 1, order: 1 });
  await PurchaseAccess.create({ userId: buyer._id, resourceId: paidPdf._id, status: 'PAID', accessType: 'LIFETIME' });

  const course = await Course.create({
    title: 'Free Self Paced', isPublished: true,
    selfPaced: { enabled: true, price: 0 }, live: { enabled: false, price: 0 },
    curriculum: [{ title: 'M1', lessons: [{ title: 'L1', content: 'secret lesson notes', videoUrl: 'https://videos.test/1' }] }],
  });

  Object.assign(ids, { paidPdf: String(paidPdf._id), quiz: String(quiz._id), course: String(course._id), courseSlug: course.slug });
  Object.assign(tokens, {
    admin: adminToken(String(admin._id)), pubA: adminToken(String(pubA._id)), pubB: adminToken(String(pubB._id)),
    buyer: userToken(String(buyer._id)), visitor: userToken(String(visitor._id)),
  });

  server = spawn(process.execPath, ['-r', 'ts-node/register/transpile-only', path.join(__dirname, '..', 'server.ts')], {
    env: { ...process.env, PORT: String(PORT), MONGO_URI: MONGO, JWT_SECRET: SECRET, NODE_ENV: 'test', FRONTEND_URL: 'http://localhost' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) return; } catch { /* starting */ }
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('API did not start');
});

after(async () => {
  server?.kill();
  if (mongoose.connection.readyState === 1) await mongoose.disconnect();
});

test('health endpoint reports database connectivity', { skip }, async () => {
  const r = await api('GET', '/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.db, 'connected');
});

test('paid PDF location is never exposed to visitors or in lists', { skip }, async () => {
  const anon = await api('GET', `/resources/${ids.paidPdf}`);
  assert.equal(anon.status, 200);
  assert.equal(anon.body.data.pdfUrl, undefined);
  assert.equal(anon.body.data.hasPdf, true);

  const loggedInNoPurchase = await api('GET', `/resources/${ids.paidPdf}`, tokens.visitor);
  assert.equal(loggedInNoPurchase.body.data.pdfUrl, undefined);

  const list = await api('GET', '/resources');
  assert.ok(list.body.data.every((r: any) => !r.isPaid || r.pdfUrl === undefined));
});

test('buyers receive the PDF location for resources they own', { skip }, async () => {
  const r = await api('GET', `/resources/${ids.paidPdf}`, tokens.buyer);
  assert.equal(r.body.data.pdfUrl, 'https://files.test/secret.pdf');
});

test('publishers cannot use admin-only endpoints', { skip }, async () => {
  for (const url of ['/courses/admin', '/courses/admin/enrollments', '/contact/admin/messages', '/progress/admin/all']) {
    const r = await api('GET', url, tokens.pubA);
    assert.equal(r.status, 403, `${url} should be forbidden for publishers`);
  }
  const settings = await api('PUT', '/settings', tokens.pubA, { siteName: 'hijacked' });
  assert.equal(settings.status, 403);
  const admin = await api('GET', '/courses/admin', tokens.admin);
  assert.equal(admin.status, 200);
});

test("publishers cannot read or change another publisher's resources", { skip }, async () => {
  assert.equal((await api('GET', `/resources/admin/${ids.quiz}/questions`, tokens.pubA)).status, 403);
  assert.equal((await api('GET', `/resources/admin/${ids.quiz}`, tokens.pubA)).status, 403);
  assert.equal((await api('PATCH', `/resources/admin/${ids.quiz}/publish`, tokens.pubA)).status, 403);
  assert.equal((await api('GET', `/resources/admin/${ids.quiz}/questions`, tokens.pubB)).status, 200);
});

test('course lesson content requires an active enrollment', { skip }, async () => {
  const pub = await api('GET', `/courses/${ids.courseSlug}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.body.data.curriculum[0].lessons[0].content, undefined);

  assert.equal((await api('GET', `/courses/${ids.courseSlug}/learn`, tokens.visitor)).status, 403);
  const enroll = await api('POST', `/courses/${ids.course}/enroll`, tokens.visitor, { format: 'SELF_PACED' });
  assert.equal(enroll.status, 201);
  assert.equal(enroll.body.data.enrollment.status, 'ACTIVE');
  const learn = await api('GET', `/courses/${ids.courseSlug}/learn`, tokens.visitor);
  assert.equal(learn.status, 200);
  assert.equal(learn.body.data.course.curriculum[0].lessons[0].content, 'secret lesson notes');
});

test('NoSQL operator injection in login is rejected', { skip }, async () => {
  const user = await api('POST', '/users/login', undefined, { email: { $ne: null }, password: { $ne: null } });
  assert.equal(user.status, 400);
  const admin = await api('POST', '/auth/login', undefined, { email: { $gt: '' }, password: 'x' });
  assert.ok([400, 401].includes(admin.status));
});

test('learners with access still receive full quiz content (regression)', { skip }, async () => {
  await PurchaseAccess.create({ userId: (await User.findOne({ email: 'buyer@test.local' }))!._id, resourceId: ids.quiz, status: 'PAID', accessType: 'LIFETIME' });
  const r = await api('GET', `/resources/${ids.quiz}/questions`, tokens.buyer);
  assert.equal(r.status, 200);
  assert.notEqual(r.body.isPreview, true);
  const visitor = await api('GET', `/resources/${ids.quiz}/questions`, tokens.visitor);
  assert.equal(visitor.body.isPreview, true);
});

// ── Contact form ─────────────────────────────────────────────────────────────
const MSG = 'Hello, I would like to know more about this, thank you.';
const base = { name: "Ana O'Brien", email: 'Ana.Maria@Gmail.com', message: MSG };

test('contact: legacy payload (serviceInterest only) is still accepted', { skip }, async () => {
  const r = await api('POST', '/contact', undefined, { ...base, serviceInterest: 'Web Application' });
  assert.equal(r.status, 201);
  const doc = await ContactMessage.findById(r.body.id).lean();
  assert.equal(doc!.inquiryType, 'project');
  assert.equal(doc!.serviceInterest, 'Web Application');
});

test('contact: names and email addresses are stored exactly as typed (no escaping, no Gmail dot removal)', { skip }, async () => {
  const r = await api('POST', '/contact', undefined, { ...base, inquiryType: 'general' });
  assert.equal(r.status, 201);
  const doc = await ContactMessage.findById(r.body.id).lean();
  assert.equal(doc!.name, "Ana O'Brien");
  assert.equal(doc!.email, 'ana.maria@gmail.com');
  assert.equal(doc!.subject, 'General question');
});

test('contact: course inquiries resolve the course title on the server', { skip }, async () => {
  const ok = await api('POST', '/contact', undefined, { ...base, inquiryType: 'course', details: { courseId: ids.course, courseFormat: 'Live online', courseTitle: 'spoofed' } });
  assert.equal(ok.status, 201);
  const doc = await ContactMessage.findById(ok.body.id).lean();
  assert.equal(doc!.details.courseTitle, 'Free Self Paced');
  assert.equal(doc!.details.courseFormat, 'Live online');
  assert.match(doc!.subject, /^Courses & enrollment: Free Self Paced$/);

  const missing = await api('POST', '/contact', undefined, { ...base, inquiryType: 'course', details: { courseId: new mongoose.Types.ObjectId().toString() } });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.errors[0].path, 'details.courseId');

  const noCourse = await api('POST', '/contact', undefined, { ...base, inquiryType: 'course' });
  assert.equal(noCourse.status, 201, 'course is optional (general course questions)');
});

test('contact: project requests require a service; budget/timeline must be valid options', { skip }, async () => {
  const noService = await api('POST', '/contact', undefined, { ...base, inquiryType: 'project' });
  assert.equal(noService.status, 400);
  assert.ok(noService.body.errors.some((e: any) => e.path === 'details.service'));

  const badBudget = await api('POST', '/contact', undefined, { ...base, inquiryType: 'project', details: { service: 'Cloud & DevOps', budget: 'a million' } });
  assert.equal(badBudget.status, 400);
  assert.ok(badBudget.body.errors.some((e: any) => e.path === 'details.budget'));

  const ok = await api('POST', '/contact', undefined, { ...base, inquiryType: 'project', company: 'Acme', details: { service: 'Cloud & DevOps', budget: '$5,000 – $10,000', timeline: '1–2 months' } });
  assert.equal(ok.status, 201);
  const doc = await ContactMessage.findById(ok.body.id).lean();
  assert.equal(doc!.serviceInterest, 'Cloud & DevOps');
  assert.equal(doc!.details.budget, '$5,000 – $10,000');
});

test('contact: team training requires company and team size', { skip }, async () => {
  const bad = await api('POST', '/contact', undefined, { ...base, inquiryType: 'training' });
  assert.equal(bad.status, 400);
  const paths = bad.body.errors.map((e: any) => e.path);
  assert.ok(paths.includes('company') && paths.includes('details.teamSize'));

  const ok = await api('POST', '/contact', undefined, { ...base, inquiryType: 'training', company: 'Acme', details: { teamSize: '6–15' } });
  assert.equal(ok.status, 201);
  const doc = await ContactMessage.findById(ok.body.id).lean();
  assert.equal(doc!.subject, 'Team training: Acme');
  assert.equal(doc!.serviceInterest, 'Team training');
});

test('contact: support requires a known topic and links the signed-in account', { skip }, async () => {
  const bad = await api('POST', '/contact', undefined, { ...base, inquiryType: 'support', details: { supportTopic: 'Hacking' } });
  assert.equal(bad.status, 400);

  const ok = await api('POST', '/contact', tokens.buyer, { ...base, inquiryType: 'support', details: { supportTopic: 'Payment & billing' } });
  assert.equal(ok.status, 201);
  const doc = await ContactMessage.findById(ok.body.id).lean();
  assert.ok(doc!.userId, 'userId stored for signed-in sender');
  assert.equal(doc!.serviceInterest, 'Support: Payment & billing');
});

test('contact: shared field validation (message length, email, phone)', { skip }, async () => {
  const short = await api('POST', '/contact', undefined, { ...base, message: 'too short' });
  assert.equal(short.status, 400);
  assert.ok(short.body.errors.some((e: any) => e.path === 'message'));
  const email = await api('POST', '/contact', undefined, { ...base, email: 'not-an-email' });
  assert.ok(email.body.errors.some((e: any) => e.path === 'email'));
  const phone = await api('POST', '/contact', undefined, { ...base, phone: 'call me maybe' });
  assert.ok(phone.body.errors.some((e: any) => e.path === 'phone'));
  const type = await api('POST', '/contact', undefined, { ...base, inquiryType: 'sales' });
  assert.ok(type.body.errors.some((e: any) => e.path === 'inquiryType'));
});

test('contact: honeypot submissions are acknowledged but never stored', { skip }, async () => {
  const before = await ContactMessage.countDocuments();
  const r = await api('POST', '/contact', undefined, { ...base, website: 'http://spam.example' });
  assert.equal(r.status, 201);
  assert.equal(await ContactMessage.countDocuments(), before);
});

test('contact: admin inbox returns inquiry type and details; publishers cannot read it', { skip }, async () => {
  const r = await api('GET', '/contact/messages?limit=50', tokens.admin);
  assert.equal(r.status, 200);
  assert.ok(r.body.data.some((m: any) => m.inquiryType === 'training' && m.details?.teamSize === '6–15'));
  assert.equal((await api('GET', '/contact/messages', tokens.pubA)).status, 403);
});

test('job applications: an upcoming interview can be logged before the questions are known', { skip }, async () => {
  const created = await api('POST', '/job-applications', tokens.visitor, { company: 'Infosys', jobTitle: 'Full Stack Engineer', status: 'Preparing' });
  assert.equal(created.status, 201);
  const id = created.body.data._id;

  const noDate = await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { difficulty: 'Medium' });
  assert.equal(noDate.status, 400, 'a round still needs a date');

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const round = await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: tomorrow, difficulty: 'Medium', questions: '' });
  assert.equal(round.status, 201, JSON.stringify(round.body));
  assert.equal(round.body.data.interviewRounds.length, 1);
  assert.equal(round.body.data.interviewRounds[0].questions, '');

  const list = await api('GET', '/job-applications', tokens.visitor);
  const app = list.body.data.find((a: any) => a._id === id);
  assert.equal(app.interviewRounds[0].date.slice(0, 10), tomorrow, 'the overview reads interview rounds from this list');
});

test('job applications: a logged round keeps its questions as a list, each with an optional answer', { skip }, async () => {
  const a = await api('POST', '/job-applications', tokens.visitor, { company: 'Acme', jobTitle: 'Engineer', status: 'Applied' });
  const id = a.body.data._id;
  const day = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  let r = await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: day, status: 'scheduled', questions: 'System design' });
  const rid = r.body.data.interviewRounds[0]._id;

  r = await api('PATCH', `/job-applications/${id}/interview-rounds/${rid}`, tokens.visitor, {
    status: 'completed', difficulty: 'Medium', questions: '',
    askedQuestions: [
      { question: '  Design a traffic light  ', answer: 'State machine with timers.' },
      { question: '   ' },
      { question: 'switchMap vs mergeMap?', answer: '' },
    ],
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const saved = r.body.data.interviewRounds[0];
  assert.deepEqual(saved.askedQuestions.map((q: any) => [q.question, q.answer]), [
    ['Design a traffic light', 'State machine with timers.'],
    ['switchMap vs mergeMap?', undefined],
  ], 'blank questions are dropped and empty answers are left out');
  assert.equal(saved.questions, '');

  // Editing keeps each question's id, so a reorder or edit does not create new items.
  const firstId = saved.askedQuestions[0]._id;
  r = await api('PATCH', `/job-applications/${id}/interview-rounds/${rid}`, tokens.visitor, {
    askedQuestions: [{ _id: firstId, question: 'Design a traffic light', answer: 'Timers and a state machine.' }],
  });
  assert.equal(r.body.data.interviewRounds[0].askedQuestions[0]._id, firstId);
  assert.equal(r.body.data.interviewRounds[0].askedQuestions.length, 1);

  const tooLong = await api('PATCH', `/job-applications/${id}/interview-rounds/${rid}`, tokens.visitor, { askedQuestions: [{ question: 'Q', answer: 'x'.repeat(5001) }] });
  assert.equal(tooLong.status, 400);
  const tooMany = await api('PATCH', `/job-applications/${id}/interview-rounds/${rid}`, tokens.visitor, { askedQuestions: Array.from({ length: 201 }, (_, i) => ({ question: `Q${i}` })) });
  assert.equal(tooMany.status, 400);
  const notList = await api('PATCH', `/job-applications/${id}/interview-rounds/${rid}`, tokens.visitor, { askedQuestions: 'Q1' });
  assert.equal(notList.status, 400);
});

test('job applications: follow-ups keep a checked recruiter email and phone, and clear the one no longer used', { skip }, async () => {
  const a = await api('POST', '/job-applications', tokens.visitor, { company: 'Contoso', jobTitle: 'Engineer', status: 'Applied' });
  const id = a.body.data._id;
  const day = new Date().toISOString().slice(0, 10);

  const bad = await api('POST', `/job-applications/${id}/follow-ups`, tokens.visitor, { date: day, contactMethod: 'Email', recruiterEmail: 'not-an-email' });
  assert.equal(bad.status, 400);
  const badPhone = await api('POST', `/job-applications/${id}/follow-ups`, tokens.visitor, { date: day, contactMethod: 'Phone', recruiterPhone: '12ab' });
  assert.equal(badPhone.status, 400);

  let r = await api('POST', `/job-applications/${id}/follow-ups`, tokens.visitor,
    { date: day, contactMethod: 'Email and phone', recruiterEmail: ' jane@contoso.com ', recruiterPhone: '(206) 555-0123' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const fu = r.body.data.followUps[0];
  assert.equal(fu.recruiterEmail, 'jane@contoso.com');
  assert.equal(fu.recruiterPhone, '(206) 555-0123');

  r = await api('PATCH', `/job-applications/${id}/follow-ups/${fu._id}`, tokens.visitor, { contactMethod: 'Phone', recruiterEmail: '', recruiterPhone: '+44 20 7946 0958' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.followUps[0].recruiterEmail, undefined, 'the email is cleared');
  assert.equal(r.body.data.followUps[0].recruiterPhone, '+44 20 7946 0958');

  const badLink = await api('PATCH', `/job-applications/${id}/follow-ups/${fu._id}`, tokens.visitor, { contactMethod: 'LinkedIn', recruiterLinkedIn: 'https://evil.example/in/jane' });
  assert.equal(badLink.status, 400);
  r = await api('PATCH', `/job-applications/${id}/follow-ups/${fu._id}`, tokens.visitor,
    { contactMethod: 'LinkedIn', recruiterPhone: '', recruiterLinkedIn: 'linkedin.com/in/jane-doe/?utm_source=share' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.followUps[0].recruiterLinkedIn, 'https://www.linkedin.com/in/jane-doe');
  assert.equal(r.body.data.followUps[0].recruiterPhone, undefined, 'the phone is cleared');
});

test('job applications: interview rounds drive the stage (scheduled → interviewed), Offer is never overridden', { skip }, async () => {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const a = await api('POST', '/job-applications', tokens.visitor, { company: 'Stripe', jobTitle: 'Engineer', status: 'Applied' });
  const id = a.body.data._id;

  // Scheduling a round moves Applied → Interview scheduled.
  let r = await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: day(5), time: '10:00', type: 'Technical' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.data.status, 'Interview scheduled');
  assert.equal(r.body.data.interviewRounds[0].status, 'scheduled');
  assert.equal(r.body.data.interviewRounds[0].difficulty, undefined, 'difficulty is unknown before the interview');

  // An earlier round becomes Round 1 (rounds stay in date order).
  r = await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: day(2), type: 'Phone screen' });
  assert.deepEqual(r.body.data.interviewRounds.map((x: any) => x.type), ['Phone screen', 'Technical']);
  const [screen, tech] = r.body.data.interviewRounds;

  // Logging one round keeps the stage while another is still scheduled.
  r = await api('PATCH', `/job-applications/${id}/interview-rounds/${screen._id}`, tokens.visitor,
    { status: 'completed', difficulty: 'Easy', questions: 'Tell me about yourself', outcome: 'Passed' });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, 'Interview scheduled');
  // Logging the last scheduled round → Interviewed.
  r = await api('PATCH', `/job-applications/${id}/interview-rounds/${tech._id}`, tokens.visitor, { status: 'completed', difficulty: 'Hard', questions: 'Design a cache' });
  assert.equal(r.body.data.status, 'Interviewed');
  assert.equal(r.body.data.interviewRounds[1].difficulty, 'Hard');

  // Scheduling a next round → back to Interview scheduled; cancelling it → Interviewed again.
  r = await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: day(9), type: 'Final' });
  assert.equal(r.body.data.status, 'Interview scheduled');
  const final = r.body.data.interviewRounds[2];
  r = await api('PATCH', `/job-applications/${id}/interview-rounds/${final._id}`, tokens.visitor, { status: 'cancelled' });
  assert.equal(r.body.data.status, 'Interviewed');

  // Offer is the learner's call: scheduling more rounds doesn't change it.
  await api('PATCH', `/job-applications/${id}`, tokens.visitor, { status: 'Offer' });
  r = await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: day(12), type: 'HR' });
  assert.equal(r.body.data.status, 'Offer');

  // Validation
  assert.equal((await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: day(3), time: '25:00' })).status, 400);
  assert.equal((await api('POST', `/job-applications/${id}/interview-rounds`, tokens.visitor, { date: day(3), type: 'Lunch' })).status, 400);
  assert.equal((await api('PATCH', `/job-applications/${id}`, tokens.visitor, { status: 'Interviewing' })).status, 400, 'the old stage is not accepted any more');
});

test('job applications: older "Interviewing" records and status-less rounds read as the new stages', { skip }, async () => {
  const visitorId = (jwt.decode(tokens.visitor) as any).id;
  const past = new Date(Date.now() - 10 * 86_400_000), future = new Date(Date.now() + 4 * 86_400_000);
  const doc = await mongoose.connection.db!.collection('jobapplications').insertOne({
    userId: new mongoose.Types.ObjectId(visitorId), company: 'Legacy Co', jobTitle: 'Dev', status: 'Interviewing',
    interviewRounds: [
      { _id: new mongoose.Types.ObjectId(), date: past, difficulty: 'Medium', questions: 'q' },
      { _id: new mongoose.Types.ObjectId(), date: future, difficulty: 'Medium', questions: '' },
    ],
    followUps: [], createdAt: new Date(), updatedAt: new Date(),
  });
  const list = await api('GET', '/job-applications', tokens.visitor);
  const legacy = list.body.data.find((x: any) => x._id === String(doc.insertedId));
  assert.equal(legacy.status, 'Interview scheduled');
  assert.deepEqual(legacy.interviewRounds.map((r: any) => r.status), ['completed', 'scheduled']);
});

test('course progress follows admin lesson changes on My learning and the admin enrollments list', { skip }, async () => {
  const course = await Course.create({
    title: 'Progress Sync', isPublished: true,
    selfPaced: { enabled: true, price: 0 }, live: { enabled: false, price: 0 },
    curriculum: [{ title: 'M1', lessons: [{ title: 'L1' }, { title: 'L2' }] }],
  });
  const id = String(course._id);
  assert.equal((await api('POST', `/courses/${id}/enroll`, tokens.buyer, { format: 'SELF_PACED' })).status, 201);
  const [l1, l2] = course.curriculum[0].lessons.map((l: any) => String(l._id));
  for (const lessonId of [l1, l2]) {
    assert.equal((await api('PUT', `/courses/${course.slug}/progress`, tokens.buyer, { lessonId, completed: true })).status, 200);
  }
  const mine = async () => (await api('GET', '/courses/me/enrollments', tokens.buyer)).body.data.find((e: any) => e.courseId === id);
  assert.equal((await mine()).progressPercent, 100);

  // Admin adds a lesson → learner is no longer "Completed".
  const admin = (await api('GET', `/courses/admin/${id}`, tokens.admin)).body.data;
  admin.curriculum[0].lessons.push({ title: 'L3' });
  assert.equal((await api('PUT', `/courses/admin/${id}`, tokens.admin, { curriculum: admin.curriculum })).status, 200);
  const after3 = await mine();
  assert.equal(after3.progressPercent, 67);
  assert.equal(after3.completedAt, null);
  const row = (await api('GET', `/courses/admin/enrollments?courseId=${id}`, tokens.admin)).body.data[0];
  assert.equal(row.progressPercent, 67);
  assert.equal(row.completedLessons, 2);
  assert.equal(row.totalLessons, 3);
  assert.equal(row.stripeSessionId, undefined);
  assert.equal((await api('GET', `/courses/${course.slug}`, tokens.buyer)).body.data.myEnrollments[0].progressPercent, 67);

  // Admin removes L2 and L3 → completed ids are trimmed, the last-lesson pointer stays valid.
  const edited = (await api('GET', `/courses/admin/${id}`, tokens.admin)).body.data;
  edited.curriculum[0].lessons = edited.curriculum[0].lessons.filter((l: any) => l._id === l1);
  assert.equal((await api('PUT', `/courses/admin/${id}`, tokens.admin, { curriculum: edited.curriculum })).status, 200);
  const after1 = await mine();
  assert.equal(after1.progressPercent, 100);
  assert.deepEqual(after1.completedLessonIds, [l1]);
  assert.equal(after1.lastLessonId, '');
});

test('My learning: a live class without an end date ends after its advertised weeks', { skip }, async () => {
  const start = new Date(Date.now() - 3 * 86_400_000);
  const course = await Course.create({
    title: 'Live No End', isPublished: true,
    selfPaced: { enabled: false, price: 0 },
    live: { enabled: true, price: 0, durationWeeks: 2, cohorts: [{ label: 'Dec class', startDate: start, status: 'OPEN' }] },
  });
  const cohortId = String((course as any).live.cohorts[0]._id);
  assert.equal((await api('POST', `/courses/${course._id}/enroll`, tokens.buyer, { format: 'LIVE', cohortId })).status, 201);
  const row = (await api('GET', '/courses/me/enrollments', tokens.buyer)).body.data.find((e: any) => e.courseId === String(course._id));
  assert.equal(new Date(row.cohort.endDate).getTime(), start.getTime() + 14 * 86_400_000);
  assert.equal(row.course.curriculum, undefined);
});

test('tasks: an optional time can be set, changed and cleared; it is dropped without a date', { skip }, async () => {
  const created = await api('POST', '/tasks', tokens.visitor, { title: 'Call recruiter', dueDate: '2026-12-10', dueTime: '14:30' });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.dueTime, '14:30');
  const id = created.body.data._id;
  assert.equal((await api('PATCH', `/tasks/${id}`, tokens.visitor, { dueTime: '25:00' })).status, 400);
  assert.equal((await api('PATCH', `/tasks/${id}`, tokens.visitor, { dueTime: '09:05' })).body.data.dueTime, '09:05');
  assert.equal((await api('PATCH', `/tasks/${id}`, tokens.visitor, { dueTime: '' })).body.data.dueTime, undefined);
  const undated = await api('POST', '/tasks', tokens.visitor, { title: 'Someday', dueTime: '10:00' });
  assert.equal(undated.body.data.dueTime, undefined);
});

test('the free preview size is a whole number from 0 to 50', { skip }, async () => {
  for (const bad of [51, -1, 2.5, 'lots']) {
    const r = await api('PUT', `/resources/admin/${ids.quiz}`, tokens.pubB, { previewPageLimit: bad });
    assert.equal(r.status, 400, `previewPageLimit ${bad} should be refused`);
  }
  const create = await api('POST', '/resources/admin', tokens.pubB, { title: 'Too Generous', description: 'd', category: 'Interview Questions', type: 'MULTIPLE_CHOICE', isPaid: true, price: 5, previewPageLimit: 500 });
  assert.equal(create.status, 400);

  const ok = await api('PUT', `/resources/admin/${ids.quiz}`, tokens.pubB, { previewPageLimit: 50 });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.previewPageLimit, 50);
});

test('a preview size stored above 50 still shows at most 50 items', { skip }, async () => {
  const quiz = await Resource.create({ title: 'Big Quiz', description: 'd', category: 'Multiple Choice Practice', type: 'MULTIPLE_CHOICE', isPaid: true, price: 5, isPublished: true, previewPageLimit: 1000 });
  await McqQuestion.collection.insertMany(Array.from({ length: 60 }, (_, i) => ({ resourceId: quiz._id, question: `Q${i}?`, correctAnswer: 'A', phase: 1, order: i })));
  const r = await api('GET', `/resources/${quiz._id}/questions`);
  assert.equal(r.status, 200);
  assert.equal(r.body.isPreview, true);
  assert.equal(r.body.data.length, 50);
});
