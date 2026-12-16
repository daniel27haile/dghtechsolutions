import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import Announcement from '../models/Announcement';
import User from '../models/User';
import { mailStatus } from '../services/mailer';
import { runAnnouncement, sendAnnouncementTo } from '../services/announcements';

const SUBJECT_MAX = 150;
const BODY_MAX = 20000;

function readMessage(req: Request, res: Response): { subject: string; body: string } | null {
  const { subject, body } = req.body ?? {};
  if (typeof subject !== 'string' || !subject.trim() || typeof body !== 'string' || !body.trim()) {
    res.status(400).json({ success: false, message: 'Subject and message are required.' });
    return null;
  }
  if (subject.trim().length > SUBJECT_MAX || /[\r\n]/.test(subject)) {
    res.status(400).json({ success: false, message: `Subject must be one line of at most ${SUBJECT_MAX} characters.` });
    return null;
  }
  if (body.length > BODY_MAX) {
    res.status(400).json({ success: false, message: `Message must be at most ${BODY_MAX.toLocaleString('en-US')} characters.` });
    return null;
  }
  return { subject: subject.trim(), body };
}

function mailOffResponse(res: Response): boolean {
  const status = mailStatus();
  if (status.enabled) return false;
  res.status(503).json({ success: false, message: status.reason });
  return true;
}

/** GET /api/announcements — sending status, audience size and recent announcements. */
export const getAnnouncements = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const [subscribers, learners, items] = await Promise.all([
      User.countDocuments({ announcements: true }),
      User.countDocuments({}),
      Announcement.find().sort({ createdAt: -1 }).limit(50).select('-lastUserId').lean(),
    ]);
    const mail = mailStatus();
    res.json({ success: true, data: { mail: { enabled: mail.enabled, mode: mail.mode, reason: mail.reason }, subscribers, learners, items } });
  } catch (err) { next(err); }
};

/** POST /api/announcements/test — sends the draft to the signed-in admin only. */
export const sendTest = async (req: Request, res: Response): Promise<void> => {
  try {
    const msg = readMessage(req, res);
    if (!msg || mailOffResponse(res)) return;
    const admin = req.admin!;
    // The admin isn't a learner, so the unsubscribe link in a test points nowhere real.
    const preview = new Types.ObjectId().toString();
    await sendAnnouncementTo({ ...msg, subject: `[Test] ${msg.subject}` }, { _id: preview, email: admin.email, name: admin.fullName });
    res.json({ success: true, message: `Test sent to ${admin.email}.` });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sending failed.';
    res.status(502).json({ success: false, message: `The test email couldn't be sent: ${message}` });
  }
};

/**
 * POST /api/announcements — { subject, body, expectedRecipients }. Starts sending in the background
 * and returns 202. expectedRecipients must match the current subscriber count, so the admin confirms
 * the audience they actually saw.
 */
export const createAnnouncement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const msg = readMessage(req, res);
    if (!msg || mailOffResponse(res)) return;

    if (await Announcement.exists({ status: 'sending' })) {
      res.status(409).json({ success: false, message: 'Another announcement is still sending. Wait for it to finish.' });
      return;
    }
    const subscribers = await User.countDocuments({ announcements: true });
    if (subscribers === 0) {
      res.status(400).json({ success: false, message: 'No learners have opted in to announcements yet.' });
      return;
    }
    if (req.body.expectedRecipients !== subscribers) {
      res.status(409).json({ success: false, message: `The number of subscribers is now ${subscribers}. Check it and send again.`, subscribers });
      return;
    }

    const admin = req.admin!;
    const a = await Announcement.create({
      ...msg, status: 'sending', recipientCount: subscribers,
      createdBy: admin._id, createdByName: admin.fullName || admin.username,
    });
    void runAnnouncement(String(a._id));
    res.status(202).json({ success: true, data: a });
  } catch (err) { next(err); }
};

/** POST /api/announcements/:id/resume — continue a send that stopped, from where it stopped. */
export const resumeAnnouncement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!Types.ObjectId.isValid(req.params.id)) { res.status(404).json({ success: false, message: 'Announcement not found.' }); return; }
    if (mailOffResponse(res)) return;
    if (await Announcement.exists({ status: 'sending', _id: { $ne: req.params.id } })) {
      res.status(409).json({ success: false, message: 'Another announcement is still sending. Wait for it to finish.' });
      return;
    }
    const a = await Announcement.findOneAndUpdate(
      { _id: req.params.id, status: 'failed' },
      { $set: { status: 'sending' }, $unset: { lastError: 1, finishedAt: 1 } },
      { new: true },
    );
    if (!a) { res.status(409).json({ success: false, message: 'Only an announcement that stopped can be resumed.' }); return; }
    void runAnnouncement(String(a._id));
    res.status(202).json({ success: true, data: a });
  } catch (err) { next(err); }
};
