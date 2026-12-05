import { Request, Response, NextFunction } from 'express';
import StudyTrack, { computeProgress } from '../models/StudyTrack';
import { IUserDocument } from '../models/User';
import { Types } from 'mongoose';

const uid = (req: Request): Types.ObjectId =>
  (req.user as IUserDocument)._id as Types.ObjectId;

const notFound = (res: Response): void => {
  res.status(404).json({ success: false, message: 'Not found.' });
};

// ─── Tracks ──────────────────────────────────────────────────────────────────

export const listTracks = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const tracks = await StudyTrack.find({ userId: uid(req) }).sort({ createdAt: -1 });
    res.json({ success: true, data: tracks, count: tracks.length });
  } catch (err) { next(err); }
};

export const createTrack = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, description } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ success: false, message: 'Track name is required.' });
      return;
    }
    const track = await StudyTrack.create({
      userId:      uid(req),
      name:        name.trim(),
      description: description?.trim() || undefined,
    });
    res.status(201).json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const updateTrack = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const { name, description, isActive } = req.body;
    if (name !== undefined) track.name = name.trim();
    if (description !== undefined) track.description = description?.trim() || undefined;

    if (isActive === true) {
      // Deactivate all other tracks for this user
      await StudyTrack.updateMany({ userId: uid(req), _id: { $ne: track._id } }, { isActive: false });
      track.isActive = true;
    } else if (isActive === false) {
      track.isActive = false;
    }

    await track.save();
    res.json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const deleteTrack = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOneAndDelete({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }
    res.json({ success: true, message: 'Track deleted.' });
  } catch (err) { next(err); }
};

// ─── Topics ──────────────────────────────────────────────────────────────────

export const addTopic = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const { title, description } = req.body;
    if (!title?.trim()) {
      res.status(400).json({ success: false, message: 'Topic title is required.' });
      return;
    }
    track.topics.push({ title: title.trim(), description: description?.trim(), progressPct: 0, tasks: [] } as any);
    computeProgress(track);
    await track.save();
    res.status(201).json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const updateTopic = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    const { title, description } = req.body;
    if (title !== undefined) topic.title = title.trim();
    if (description !== undefined) topic.description = description?.trim() || undefined;

    computeProgress(track);
    await track.save();
    res.json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const deleteTopic = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    topic.deleteOne();
    computeProgress(track);
    await track.save();
    res.json({ success: true, data: track });
  } catch (err) { next(err); }
};

// ─── Tasks ───────────────────────────────────────────────────────────────────

export const addTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    const { title, details, dueDate, priority, estimateHours } = req.body;
    if (!title?.trim()) {
      res.status(400).json({ success: false, message: 'Task title is required.' });
      return;
    }
    topic.tasks.push({
      title:         title.trim(),
      details:       details?.trim() || undefined,
      dueDate:       dueDate || undefined,
      priority:      priority || 'medium',
      estimateHours: estimateHours != null ? Number(estimateHours) : undefined,
      completed:     false,
      subtasks:      [],
    } as any);
    computeProgress(track);
    await track.save();
    res.status(201).json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const updateTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    const task = topic.tasks.id(req.params.taskId);
    if (!task) { notFound(res); return; }

    const { title, details, dueDate, priority, estimateHours, completed } = req.body;
    if (title !== undefined)         task.title         = title.trim();
    if (details !== undefined)       task.details       = details?.trim() || undefined;
    if (dueDate !== undefined)       task.dueDate       = dueDate || undefined;
    if (priority !== undefined)      task.priority      = priority;
    if (estimateHours !== undefined) task.estimateHours = estimateHours != null ? Number(estimateHours) : undefined;
    // Only allow direct completed toggle when task has no subtasks
    if (completed !== undefined && task.subtasks.length === 0) task.completed = completed;

    computeProgress(track);
    await track.save();
    res.json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const deleteTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    const task = topic.tasks.id(req.params.taskId);
    if (!task) { notFound(res); return; }

    task.deleteOne();
    computeProgress(track);
    await track.save();
    res.json({ success: true, data: track });
  } catch (err) { next(err); }
};

// ─── Subtasks ─────────────────────────────────────────────────────────────────

export const addSubtask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    const task = topic.tasks.id(req.params.taskId);
    if (!task) { notFound(res); return; }

    const { title, estimateHours } = req.body;
    if (!title?.trim()) {
      res.status(400).json({ success: false, message: 'Subtask title is required.' });
      return;
    }
    task.subtasks.push({
      title:         title.trim(),
      completed:     false,
      estimateHours: estimateHours != null ? Number(estimateHours) : undefined,
    } as any);
    computeProgress(track);
    await track.save();
    res.status(201).json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const updateSubtask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    const task = topic.tasks.id(req.params.taskId);
    if (!task) { notFound(res); return; }

    const sub = task.subtasks.id(req.params.subId);
    if (!sub) { notFound(res); return; }

    const { title, completed, estimateHours } = req.body;
    if (title !== undefined)         sub.title         = title.trim();
    if (completed !== undefined)     sub.completed     = completed;
    if (estimateHours !== undefined) sub.estimateHours = estimateHours != null ? Number(estimateHours) : undefined;

    computeProgress(track);
    await track.save();
    res.json({ success: true, data: track });
  } catch (err) { next(err); }
};

export const deleteSubtask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const track = await StudyTrack.findOne({ _id: req.params.id, userId: uid(req) });
    if (!track) { notFound(res); return; }

    const topic = track.topics.id(req.params.tid);
    if (!topic) { notFound(res); return; }

    const task = topic.tasks.id(req.params.taskId);
    if (!task) { notFound(res); return; }

    const sub = task.subtasks.id(req.params.subId);
    if (!sub) { notFound(res); return; }

    sub.deleteOne();
    computeProgress(track);
    await track.save();
    res.json({ success: true, data: track });
  } catch (err) { next(err); }
};
