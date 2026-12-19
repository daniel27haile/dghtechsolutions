import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import JobApplication, { ASKED_QUESTION_LIMITS } from '../models/JobApplication';
import {
  APPLICATION_STAGES, ROUND_STATUSES, ROUND_TYPES, fillRoundStatuses, inferRoundStatus, sortRounds, stageAfterRoundChange, toClient,
} from '../services/applicationStages';
import { IUserDocument } from '../models/User';

const ownerId = (req: Request) => (req.user as IUserDocument)._id;

// ── Applications ──────────────────────────────────────────────────────────────

export const getApplications = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const apps = await JobApplication.find({ userId: ownerId(req) }).sort({ createdAt: -1 });
    res.json({ success: true, data: apps.map(toClient), count: apps.length });
  } catch (err) { next(err); }
};

export const createApplication = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { company, jobTitle, jobId, description, applicationDate, status, notes } = req.body;
    if (!company?.trim() || !jobTitle?.trim()) {
      res.status(400).json({ success: false, message: 'Company and job title are required.' });
      return;
    }
    if (status !== undefined && !(APPLICATION_STAGES as readonly string[]).includes(status)) {
      res.status(400).json({ success: false, message: 'Unknown status.' });
      return;
    }
    const app = await JobApplication.create({
      userId: ownerId(req),
      company: company.trim(),
      jobTitle: jobTitle.trim(),
      jobId: jobId?.trim() || undefined,
      description,
      applicationDate: applicationDate || undefined,
      status,
      notes,
    });
    res.status(201).json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

export const getApplication = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    res.json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

export const updateApplication = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    const { company, jobTitle, jobId, description, applicationDate, status, notes } = req.body;
    if (company !== undefined) app.company = company.trim();
    if (jobTitle !== undefined) app.jobTitle = jobTitle.trim();
    if (jobId !== undefined) app.jobId = jobId?.trim() || undefined;
    if (description !== undefined) app.description = description;
    if (applicationDate !== undefined) app.applicationDate = applicationDate || undefined;
    if (status !== undefined) {
      if (!(APPLICATION_STAGES as readonly string[]).includes(status)) { res.status(400).json({ success: false, message: 'Unknown status.' }); return; }
      app.status = status;
    }
    if (notes !== undefined) app.notes = notes;
    await app.save();
    res.json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

export const deleteApplication = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOneAndDelete({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    res.json({ success: true, message: 'Application deleted.' });
  } catch (err) { next(err); }
};

// ── Interview Rounds ──────────────────────────────────────────────────────────

/**
 * A round's question list from a request body: blank questions are dropped, answers are
 * optional. Returns an error message instead when the list is malformed or too long.
 */
export function askedQuestionList(raw: unknown): { _id?: string; question: string; answer?: string }[] | string {
  if (!Array.isArray(raw)) return 'Questions must be a list.';
  const L = ASKED_QUESTION_LIMITS;
  const out: { _id?: string; question: string; answer?: string }[] = [];
  for (const item of raw) {
    const question = typeof item?.question === 'string' ? item.question.trim() : '';
    const answer = typeof item?.answer === 'string' ? item.answer.trim() : '';
    if (!question) continue;
    if (question.length > L.question) return `Keep each question under ${L.question} characters.`;
    if (answer.length > L.answer) return `Keep each answer under ${L.answer} characters.`;
    out.push({
      ...(typeof item._id === 'string' && mongoose.isValidObjectId(item._id) ? { _id: item._id } : {}),
      question,
      ...(answer ? { answer } : {}),
    });
  }
  if (out.length > L.count) return `A round can hold up to ${L.count} questions.`;
  return out;
}

/** Validated round fields from a request body (only the ones present). */
function roundFields(body: any): { fields: Record<string, unknown>; error?: string } {
  const f: Record<string, unknown> = {};
  const { date, time, type, status, difficulty, questions, askedQuestions, outcome, lessonsLearned } = body ?? {};
  if (date !== undefined) {
    if (!date || Number.isNaN(new Date(date).getTime())) return { fields: {}, error: 'A valid date is required.' };
    f.date = date;
  }
  if (time !== undefined) {
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { fields: {}, error: 'Time must look like 14:30.' };
    f.time = time || undefined;
  }
  if (type !== undefined) {
    if (type && !(ROUND_TYPES as readonly string[]).includes(type)) return { fields: {}, error: 'Unknown interview type.' };
    f.type = type || undefined;
  }
  if (status !== undefined) {
    if (!(ROUND_STATUSES as readonly string[]).includes(status)) return { fields: {}, error: 'Unknown round status.' };
    f.status = status;
  }
  if (difficulty !== undefined) {
    if (difficulty && !['Easy', 'Medium', 'Hard'].includes(difficulty)) return { fields: {}, error: 'Unknown difficulty.' };
    f.difficulty = difficulty || undefined;
  }
  if (questions !== undefined) f.questions = typeof questions === 'string' ? questions.trim() : '';
  if (askedQuestions !== undefined) {
    const parsed = askedQuestionList(askedQuestions);
    if (typeof parsed === 'string') return { fields: {}, error: parsed };
    f.askedQuestions = parsed;
  }
  if (outcome !== undefined) f.outcome = typeof outcome === 'string' ? outcome.trim() : undefined;
  if (lessonsLearned !== undefined) f.lessonsLearned = typeof lessonsLearned === 'string' ? lessonsLearned.trim() : undefined;
  return { fields: f };
}

/** After any round change: give older rounds a status, keep rounds in date order, move the stage along. */
function afterRoundChange(app: any): void {
  fillRoundStatuses(app.interviewRounds);
  sortRounds(app.interviewRounds);
  app.status = stageAfterRoundChange(app.status, app.interviewRounds);
}

export const addInterviewRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    if (!req.body?.date) { res.status(400).json({ success: false, message: 'Date is required.' }); return; }
    const parsed = roundFields(req.body);
    if (parsed.error) { res.status(400).json({ success: false, message: parsed.error }); return; }
    const fields = parsed.fields;
    if (!fields.status) fields.status = inferRoundStatus(fields.date as string);
    if (fields.questions === undefined) fields.questions = '';
    app.interviewRounds.push(fields as any);
    afterRoundChange(app);
    await app.save();
    res.status(201).json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

export const updateInterviewRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    const round = app.interviewRounds.id(req.params.rid);
    if (!round) { res.status(404).json({ success: false, message: 'Interview round not found.' }); return; }
    const parsed = roundFields(req.body);
    if (parsed.error) { res.status(400).json({ success: false, message: parsed.error }); return; }
    round.set(parsed.fields);
    afterRoundChange(app);
    await app.save();
    res.json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

export const deleteInterviewRound = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    const round = app.interviewRounds.id(req.params.rid);
    if (!round) { res.status(404).json({ success: false, message: 'Interview round not found.' }); return; }
    round.deleteOne();
    afterRoundChange(app);
    await app.save();
    res.json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

// ── Follow-Ups ───────────────────────────────────────────────────────────────

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/**
 * Recruiter email and phone from a request body, checked: only the ones present, trimmed;
 * an empty string means "clear it". Returns an error message instead when one is malformed.
 */
type FollowUpContact = { recruiterEmail?: string; recruiterPhone?: string; recruiterLinkedIn?: string };

/** A linkedin.com link as https://www.linkedin.com/<path>, or null when it is not one. */
export function linkedinUrl(raw: string): string | null {
  let v = raw.trim();
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
  let u: URL;
  try { u = new URL(v); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null;
  const path = u.pathname.replace(/\/+$/, '');
  if (!path) return null;
  const out = `https://${host === 'linkedin.com' ? 'www.linkedin.com' : host}${path}`;
  return out.length <= 300 ? out : null;
}

export function followUpContact(body: any): FollowUpContact | string {
  const out: FollowUpContact = {};
  const { recruiterEmail, recruiterPhone, recruiterLinkedIn } = body ?? {};
  if (recruiterEmail !== undefined && recruiterEmail !== null) {
    const v = String(recruiterEmail).trim();
    if (v && (!EMAIL.test(v) || v.length > 200)) return 'Enter a valid recruiter email address.';
    out.recruiterEmail = v;
  }
  if (recruiterPhone !== undefined && recruiterPhone !== null) {
    const v = String(recruiterPhone).trim();
    const digits = v.replace(/\D/g, '').length;
    if (v && (!/^\+?[\d\s().-]+$/.test(v) || digits < 7 || digits > 15 || v.length > 40)) return 'Enter a valid recruiter phone number.';
    out.recruiterPhone = v;
  }
  if (recruiterLinkedIn !== undefined && recruiterLinkedIn !== null) {
    const v = String(recruiterLinkedIn).trim();
    const clean = v ? linkedinUrl(v) : '';
    if (clean === null) return 'Enter a LinkedIn profile link, like linkedin.com/in/jane-doe.';
    out.recruiterLinkedIn = clean;
  }
  return out;
}

const stripEmpty = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));

export const addFollowUp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    const { recruiterName, contactMethod, date, notes, futureFollowUpDate } = req.body;
    if (!date) {
      res.status(400).json({ success: false, message: 'Date is required.' });
      return;
    }
    const contact = followUpContact(req.body);
    if (typeof contact === 'string') { res.status(400).json({ success: false, message: contact }); return; }
    app.followUps.push({ recruiterName, contactMethod, date, notes, futureFollowUpDate, ...stripEmpty(contact) } as any);
    await app.save();
    res.status(201).json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

export const updateFollowUp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    const fu = app.followUps.id(req.params.fid);
    if (!fu) { res.status(404).json({ success: false, message: 'Follow-up not found.' }); return; }
    const { recruiterName, contactMethod, date, notes, futureFollowUpDate } = req.body;
    const contact = followUpContact(req.body);
    if (typeof contact === 'string') { res.status(400).json({ success: false, message: contact }); return; }
    if (recruiterName !== undefined) fu.recruiterName = recruiterName;
    // An empty string clears a field (the learner switched to a method that does not use it).
    if (contact.recruiterEmail !== undefined) fu.recruiterEmail = contact.recruiterEmail || undefined;
    if (contact.recruiterPhone !== undefined) fu.recruiterPhone = contact.recruiterPhone || undefined;
    if (contact.recruiterLinkedIn !== undefined) fu.recruiterLinkedIn = contact.recruiterLinkedIn || undefined;
    if (contactMethod !== undefined) fu.contactMethod = contactMethod;
    if (date !== undefined) fu.date = date;
    if (notes !== undefined) fu.notes = notes;
    if (futureFollowUpDate !== undefined) fu.futureFollowUpDate = futureFollowUpDate;
    await app.save();
    res.json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};

export const deleteFollowUp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const app = await JobApplication.findOne({ _id: req.params.id, userId: ownerId(req) });
    if (!app) { res.status(404).json({ success: false, message: 'Application not found.' }); return; }
    const fu = app.followUps.id(req.params.fid);
    if (!fu) { res.status(404).json({ success: false, message: 'Follow-up not found.' }); return; }
    fu.deleteOne();
    await app.save();
    res.json({ success: true, data: toClient(app) });
  } catch (err) { next(err); }
};
