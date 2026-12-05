import crypto from 'crypto';
import { validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';
import ContactMessage from '../models/ContactMessage';
import Course from '../models/Course';
import { INQUIRY_LABELS, InquiryType } from '../validation/contactOptions';
import { audit } from '../services/auditLog';

const MESSAGE_STATUSES = ['new', 'read', 'replied', 'archived'];

const hashValue =(value: string): string =>
  crypto.createHash('sha256').update(value || '').digest('hex').slice(0, 16);

type FieldError = { path: string; msg: string };

/**
 * Accepts a contact/inquiry message. The inquiry type decides which details are
 * required; anything not relevant to the type is ignored. Legacy payloads
 * (name/email/message/serviceInterest only) are still accepted.
 */
export const submitContact = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields.',
        errors: errors.array().map((e: any) => ({ path: e.path, msg: e.msg })),
      });
      return;
    }

    const { name, email, message, phone, company, serviceInterest, website } = req.body;

    // Honeypot: real users never see this field. Respond as if accepted, store nothing.
    if (typeof website === 'string' && website.trim()) {
      console.warn('[contact] honeypot triggered — submission discarded');
      res.status(201).json({ success: true, message: 'Your message has been received. We will get back to you shortly.' });
      return;
    }

    const inquiryType: InquiryType = req.body.inquiryType || (serviceInterest ? 'project' : 'general');
    const d = (req.body.details ?? {}) as Record<string, string | undefined>;
    const fieldErrors: FieldError[] = [];
    const details: Record<string, unknown> = {};
    let topicLabel = '';

    switch (inquiryType) {
      case 'course': {
        if (d.courseId) {
          const course = await Course.findOne({ _id: d.courseId, isPublished: true }).select('title');
          if (!course) fieldErrors.push({ path: 'details.courseId', msg: 'That course is no longer available. Please choose another.' });
          else { details.courseId = course._id; details.courseTitle = course.title; topicLabel = course.title; }
        }
        if (d.courseFormat) details.courseFormat = d.courseFormat;
        break;
      }
      case 'project': {
        const service = (d.service || serviceInterest || '').trim();
        if (!service) fieldErrors.push({ path: 'details.service', msg: 'Please choose the service you need.' });
        details.service = service;
        if (d.budget) details.budget = d.budget;
        if (d.timeline) details.timeline = d.timeline;
        topicLabel = service;
        break;
      }
      case 'training': {
        if (!company?.trim()) fieldErrors.push({ path: 'company', msg: 'Please enter your company or organization.' });
        if (!d.teamSize) fieldErrors.push({ path: 'details.teamSize', msg: 'Please choose your team size.' });
        else details.teamSize = d.teamSize;
        if (d.courseId) {
          const course = await Course.findOne({ _id: d.courseId, isPublished: true }).select('title');
          if (course) { details.courseId = course._id; details.courseTitle = course.title; }
        }
        // Subject shows what is being asked for: the course, or else the organization.
        topicLabel = details.courseTitle || company?.trim() || '';
        break;
      }
      case 'support': {
        if (!d.supportTopic) fieldErrors.push({ path: 'details.supportTopic', msg: 'Please choose what you need help with.' });
        else { details.supportTopic = d.supportTopic; topicLabel = d.supportTopic; }
        break;
      }
      default:
        break;
    }

    if (fieldErrors.length) {
      res.status(400).json({ success: false, message: 'Please correct the highlighted fields.', errors: fieldErrors });
      return;
    }

    const label = INQUIRY_LABELS[inquiryType];
    const ip = req.ip || (req.socket as any)?.remoteAddress || '';
    const contactMessage = await ContactMessage.create({
      name,
      email,
      subject: (topicLabel ? `${label}: ${topicLabel}` : label).slice(0, 200),
      message,
      phone: phone || '',
      company: company || '',
      // Kept for the existing admin inbox/dashboard which display serviceInterest.
      serviceInterest: (
        inquiryType === 'support' ? `Support: ${topicLabel}`
        : inquiryType === 'training' ? 'Team training'
        : topicLabel || serviceInterest || ''
      ).slice(0, 200),
      inquiryType,
      details,
      userId: req.user?._id ?? null,
      ipHash: hashValue(ip),
    });

    res.status(201).json({
      success: true,
      message: 'Your message has been received. We will get back to you shortly.',
      id: contactMessage._id,
    });
  } catch (error) {
    next(error);
  }
};

export const getMessages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const page  = Math.max(1, Math.floor(Number(req.query.page)) || 1);
    const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit)) || 20));
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const filter: any = {};
    if (status) {
      if (!MESSAGE_STATUSES.includes(status)) {
        res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${MESSAGE_STATUSES.join(', ')}` });
        return;
      }
      filter.status = status;
    }

    const [messages, total, byStatus] = await Promise.all([
      ContactMessage.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select('-__v'),
      ContactMessage.countDocuments(filter),
      ContactMessage.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ]);

    // Inbox-wide totals per status (independent of the current page/filter) for badges and the dashboard.
    const counts: Record<string, number> = { all: 0, new: 0, read: 0, replied: 0, archived: 0 };
    for (const r of byStatus) { counts[r._id] = r.n; counts.all += r.n; }

    res.status(200).json({
      success: true,
      data: messages,
      counts,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status } = req.body;
    if (!MESSAGE_STATUSES.includes(status)) {
      res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${MESSAGE_STATUSES.join(', ')}` });
      return;
    }
    const message = await ContactMessage.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!message) { res.status(404).json({ success: false, message: 'Message not found' }); return; }
    res.status(200).json({ success: true, data: message });
  } catch (error) {
    next(error);
  }
};

/** PATCH /admin/messages/:id/read — marks a message read (no body required). */
export const markAsRead = (req: Request, res: Response, next: NextFunction): Promise<void> => {
  req.body = { ...(req.body ?? {}), status: 'read' };
  return updateStatus(req, res, next);
};

export const deleteMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const message = await ContactMessage.findByIdAndDelete(req.params.id);
    if (!message) { res.status(404).json({ success: false, message: 'Message not found' }); return; }
    audit(req, 'message.delete', String(req.params.id));
    res.status(200).json({ success: true, message: 'Message deleted' });
  } catch (error) {
    next(error);
  }
};
