import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import Playground, { MAX_PLAYGROUNDS_PER_USER } from '../models/Playground';

/** Only the fields a learner may set. `runtime` is fixed after creation. */
function pick(body: any, allowRuntime: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof body?.title === 'string') out.title = body.title;
  if (typeof body?.notes === 'string') out.notes = body.notes;
  if (Array.isArray(body?.files)) {
    out.files = body.files
      .filter((f: any) => f && typeof f.name === 'string' && typeof f.content === 'string')
      .map((f: any) => ({ name: f.name, content: f.content }));
  }
  if (allowRuntime && typeof body?.runtime === 'string') out.runtime = body.runtime;
  return out;
}

const listView = (p: any) => ({ _id: p._id, title: p.title, runtime: p.runtime, updatedAt: p.updatedAt, createdAt: p.createdAt });

async function findOwn(req: Request) {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  return Playground.findOne({ _id: req.params.id, userId: req.user!._id });
}

export const listPlaygrounds = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const rows = await Playground.find({ userId: req.user!._id }).select('title runtime updatedAt createdAt').sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: rows.map(listView) });
  } catch (err) { next(err); }
};

export const getPlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { res.status(404).json({ success: false, message: 'Playground not found.' }); return; }
    res.json({ success: true, data: p });
  } catch (err) { next(err); }
};

export const createPlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const count = await Playground.countDocuments({ userId: req.user!._id });
    if (count >= MAX_PLAYGROUNDS_PER_USER) {
      res.status(409).json({ success: false, code: 'PLAYGROUND_LIMIT', message: `You can keep up to ${MAX_PLAYGROUNDS_PER_USER} playgrounds. Delete one to save a new one.` });
      return;
    }
    const p = await Playground.create({ ...pick(req.body, true), userId: req.user!._id });
    res.status(201).json({ success: true, data: p });
  } catch (err) { next(err); }
};

export const updatePlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { res.status(404).json({ success: false, message: 'Playground not found.' }); return; }
    p.set(pick(req.body, false));
    await p.save();
    res.json({ success: true, data: listView(p) });
  } catch (err) { next(err); }
};

export const deletePlayground = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const p = await findOwn(req);
    if (!p) { res.status(404).json({ success: false, message: 'Playground not found.' }); return; }
    await p.deleteOne();
    res.json({ success: true });
  } catch (err) { next(err); }
};
