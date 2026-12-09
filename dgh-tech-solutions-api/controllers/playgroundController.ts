import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import Playground, { MAX_PLAYGROUNDS_PER_USER, MAX_QUESTIONS_PER_PLAYGROUND } from '../models/Playground';

type FileIn = { name: string; content: string };

const cleanFiles = (v: unknown): FileIn[] | undefined =>
  Array.isArray(v)
    ? v.filter((f: any) => f && typeof f.name === 'string' && typeof f.content === 'string').map((f: any) => ({ name: f.name, content: f.content }))
    : undefined;

/** Only the question fields a learner may set. */
function pickQuestion(body: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof body?.title === 'string') out.title = body.title;
  if (typeof body?.notes === 'string') out.notes = body.notes;
  if (typeof body?.done === 'boolean') out.done = body.done;
  const files = cleanFiles(body?.files);
  if (files) out.files = files;
  return out;
}

const listView = (p: any) => {
  const qs: { done?: boolean }[] = p.questions ?? [];
  return {
    _id: p._id, title: p.title, runtime: p.runtime, updatedAt: p.updatedAt, createdAt: p.createdAt,
    questionCount: qs.length || 1, doneCount: qs.filter(q => q.done).length,
  };
};

async function findOwn(req: Request) {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  return Playground.findOne({ _id: req.params.id, userId: req.user!._id });
}

/** Move a pre-questions playground's code into "Question 1". Returns true if it changed. */
function ensureQuestions(p: any): boolean {
  if (p.questions.length) return false;
  p.questions.push({ title: 'Question 1', notes: p.notes ?? '', files: p.files ?? [], done: false });
  p.files = [];
  p.notes = '';
  return true;
}

const notFound = (res: Response, what = 'Playground') => res.status(404).json({ success: false, message: `${what} not found.` });
const limitReached = (res: Response) =>
  res.status(409).json({ success: false, code: 'PLAYGROUND_LIMIT', message: `You can keep up to ${MAX_PLAYGROUNDS_PER_USER} playgrounds. Delete one to save a new one.` });

export const listPlaygrounds = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const rows = await Playground.find({ userId: req.user!._id }).select('title runtime updatedAt createdAt questions.done').sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: rows.map(listView) });
  } catch (err) { next(err); }
};

export const getPlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    if (ensureQuestions(p)) await p.save({ timestamps: false });
    res.json({ success: true, data: p });
  } catch (err) { next(err); }
};

// POST /api/playgrounds  { title?, runtime, questions?: [{ title, notes, files }] } — or legacy { files, notes }
export const createPlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const count = await Playground.countDocuments({ userId: req.user!._id });
    if (count >= MAX_PLAYGROUNDS_PER_USER) { limitReached(res); return; }
    const b = req.body ?? {};
    const questions = Array.isArray(b.questions) && b.questions.length
      ? b.questions.slice(0, MAX_QUESTIONS_PER_PLAYGROUND).map(pickQuestion)
      : [{ title: 'Question 1', notes: typeof b.notes === 'string' ? b.notes : '', files: cleanFiles(b.files) ?? [] }];
    const p = await Playground.create({
      userId: req.user!._id,
      runtime: b.runtime,
      ...(typeof b.title === 'string' ? { title: b.title } : {}),
      questions,
    });
    res.status(201).json({ success: true, data: p });
  } catch (err) { next(err); }
};

// PUT /api/playgrounds/:id  { title? }  (legacy { files, notes } go to the first question)
export const updatePlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    ensureQuestions(p);
    const b = req.body ?? {};
    if (typeof b.title === 'string') p.title = b.title;
    const legacy = pickQuestion({ files: b.files, notes: b.notes });
    if (Object.keys(legacy).length) p.questions[0].set(legacy);
    await p.save();
    res.json({ success: true, data: listView(p) });
  } catch (err) { next(err); }
};

export const deletePlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    await p.deleteOne();
    res.json({ success: true });
  } catch (err) { next(err); }
};

// POST /api/playgrounds/:id/duplicate
export const duplicatePlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    const count = await Playground.countDocuments({ userId: req.user!._id });
    if (count >= MAX_PLAYGROUNDS_PER_USER) { limitReached(res); return; }
    ensureQuestions(p);
    const copy = await Playground.create({
      userId: req.user!._id,
      runtime: p.runtime,
      title: `${p.title} (copy)`.slice(0, 100),
      questions: p.questions.map(q => ({ title: q.title, notes: q.notes, files: q.files.map(f => ({ name: f.name, content: f.content })), done: q.done })),
    });
    res.status(201).json({ success: true, data: listView(copy) });
  } catch (err) { next(err); }
};

// ── Questions ────────────────────────────────────────────────────────────────

// POST /api/playgrounds/:id/questions  { title?, notes?, files? }
export const addQuestion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    ensureQuestions(p);
    if (p.questions.length >= MAX_QUESTIONS_PER_PLAYGROUND) {
      res.status(409).json({ success: false, code: 'QUESTION_LIMIT', message: `A playground can hold up to ${MAX_QUESTIONS_PER_PLAYGROUND} questions. Start a new playground for more.` });
      return;
    }
    p.questions.push({ title: `Question ${p.questions.length + 1}`, ...pickQuestion(req.body), done: false });
    await p.save();
    res.status(201).json({ success: true, data: p.questions[p.questions.length - 1] });
  } catch (err) { next(err); }
};

// PUT /api/playgrounds/:id/questions/:qid  { title?, notes?, files?, done? }
export const updateQuestion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    ensureQuestions(p);
    const q = mongoose.isValidObjectId(req.params.qid) ? p.questions.id(req.params.qid) : null;
    if (!q) { notFound(res, 'Question'); return; }
    q.set(pickQuestion(req.body));
    await p.save();
    res.json({ success: true, data: { _id: q._id, title: q.title, done: q.done } });
  } catch (err) { next(err); }
};

// DELETE /api/playgrounds/:id/questions/:qid
export const deleteQuestion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    ensureQuestions(p);
    const q = mongoose.isValidObjectId(req.params.qid) ? p.questions.id(req.params.qid) : null;
    if (!q) { notFound(res, 'Question'); return; }
    if (p.questions.length === 1) {
      res.status(409).json({ success: false, message: 'A playground needs at least one question. Delete the playground instead.' });
      return;
    }
    q.deleteOne();
    await p.save();
    res.json({ success: true });
  } catch (err) { next(err); }
};

// PUT /api/playgrounds/:id/questions-order  { ids: string[] } — every question id, in the new order
export const reorderQuestions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { notFound(res); return; }
    ensureQuestions(p);
    const ids: unknown = req.body?.ids;
    const current = p.questions.map(q => String(q._id));
    if (!Array.isArray(ids) || ids.length !== current.length || new Set(ids).size !== ids.length || ids.some(id => !current.includes(String(id)))) {
      res.status(400).json({ success: false, message: 'Send every question id once, in the new order.' });
      return;
    }
    const byId = new Map(p.questions.map(q => [String(q._id), q.toObject()]));
    p.set('questions', ids.map(id => byId.get(String(id))));
    await p.save();
    res.json({ success: true, data: p.questions.map(q => q._id) });
  } catch (err) { next(err); }
};
