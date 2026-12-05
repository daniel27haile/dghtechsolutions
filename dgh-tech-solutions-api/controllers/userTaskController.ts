import { Request, Response, NextFunction } from 'express';
import UserTask from '../models/UserTask';
import { IUserDocument } from '../models/User';

const ownerId = (req: Request) => (req.user as IUserDocument)._id;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** '' / null clear the time; anything else must be "HH:mm". Returns false when invalid. */
function parseTime(v: unknown): string | undefined | false {
  if (v === undefined || v === null || v === '') return undefined;
  return typeof v === 'string' && TIME.test(v) ? v : false;
}

export const getTasks = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const tasks = await UserTask.find({ userId: ownerId(req) })
      .sort({ completed: 1, dueDate: 1, createdAt: -1 });
    res.json({ success: true, data: tasks, count: tasks.length });
  } catch (err) { next(err); }
};

export const createTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { title, details, dueDate, dueTime, jobApplicationId } = req.body;
    if (!title?.trim()) {
      res.status(400).json({ success: false, message: 'Title is required.' });
      return;
    }
    const time = parseTime(dueTime);
    if (time === false) { res.status(400).json({ success: false, message: 'Time must be HH:mm.' }); return; }
    const task = await UserTask.create({
      userId: ownerId(req),
      title: title.trim(),
      details,
      dueDate: dueDate || undefined,
      // A time only means something on a dated task.
      dueTime: dueDate ? time : undefined,
      jobApplicationId: jobApplicationId || undefined,
    });
    res.status(201).json({ success: true, data: task });
  } catch (err) { next(err); }
};

export const updateTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const task = await UserTask.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!task) {
      res.status(404).json({ success: false, message: 'Task not found.' });
      return;
    }
    const { title, details, dueDate, dueTime, completed, jobApplicationId } = req.body;
    const time = parseTime(dueTime);
    if (dueTime !== undefined && time === false) { res.status(400).json({ success: false, message: 'Time must be HH:mm.' }); return; }
    if (title !== undefined) task.title = title.trim();
    if (details !== undefined) task.details = details;
    if (dueDate !== undefined) task.dueDate = dueDate || undefined;
    if (dueTime !== undefined) task.dueTime = time || undefined;
    if (!task.dueDate) task.dueTime = undefined;
    if (completed !== undefined) {
      task.completed = completed;
      if (completed && !task.completedAt) task.completedAt = new Date();
      if (!completed) task.completedAt = undefined;
    }
    if (jobApplicationId !== undefined) task.jobApplicationId = jobApplicationId || undefined;
    await task.save();
    res.json({ success: true, data: task });
  } catch (err) { next(err); }
};

export const deleteTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const task = await UserTask.findOneAndDelete({ _id: req.params.id, userId: ownerId(req) });
    if (!task) {
      res.status(404).json({ success: false, message: 'Task not found.' });
      return;
    }
    res.json({ success: true, message: 'Task deleted.' });
  } catch (err) { next(err); }
};
