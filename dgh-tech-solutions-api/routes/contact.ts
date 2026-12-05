import express from 'express';
import { body } from 'express-validator';
import { submitContact, getMessages, updateStatus, markAsRead, deleteMessage } from '../controllers/contactController';
import { protect, requireAdmin } from '../middleware/auth';
import { contactLimiter } from '../middleware/rateLimiter';
import { optionalUserAuth } from '../middleware/userAuth';
import {
  INQUIRY_TYPES, COURSE_FORMATS, BUDGETS, TIMELINES, TEAM_SIZES, SUPPORT_TOPICS, MESSAGE_MIN, MESSAGE_MAX,
} from '../validation/contactOptions';

const router = express.Router();

const optionalIn = (field: string, values: readonly string[]) =>
  body(field).optional({ values: 'falsy' }).isString().trim().isIn(values as string[]).withMessage('Please choose a valid option.');

const contactValidation = [
  // Names/companies are stored as plain text (Angular escapes on display), so no HTML-escaping here.
  body('name').isString().withMessage('Name is required.').trim()
    .isLength({ min: 2, max: 100 }).withMessage('Please enter your name (2–100 characters).'),
  body('email').isString().withMessage('A valid email is required.').trim().toLowerCase()
    .isEmail().withMessage('Please enter a valid email address.').isLength({ max: 254 }),
  body('message').isString().withMessage('Message is required.').trim()
    .isLength({ min: MESSAGE_MIN, max: MESSAGE_MAX }).withMessage(`Please write between ${MESSAGE_MIN} and ${MESSAGE_MAX} characters.`),
  body('phone').optional({ values: 'falsy' }).isString().trim()
    .matches(/^[\d\s()+.-]{7,20}$/).withMessage('Please enter a valid phone number.'),
  body('company').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
  body('serviceInterest').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  optionalIn('inquiryType', INQUIRY_TYPES),
  body('details').optional().isObject().withMessage('Invalid details.'),
  body('details.service').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
  body('details.courseId').optional({ values: 'falsy' }).isMongoId().withMessage('Please choose a course from the list.'),
  optionalIn('details.courseFormat', COURSE_FORMATS),
  optionalIn('details.budget', BUDGETS),
  optionalIn('details.timeline', TIMELINES),
  optionalIn('details.teamSize', TEAM_SIZES),
  optionalIn('details.supportTopic', SUPPORT_TOPICS),
  body('website').optional().isString().isLength({ max: 200 }), // honeypot
];

router.post('/', contactLimiter, optionalUserAuth, contactValidation, submitContact);

router.get('/messages', protect, requireAdmin, getMessages);
router.put('/messages/:id/status', protect, requireAdmin, updateStatus);
router.patch('/messages/:id/status', protect, requireAdmin, updateStatus);
router.delete('/messages/:id', protect, requireAdmin, deleteMessage);
router.get('/admin/messages', protect, requireAdmin, getMessages);
router.patch('/admin/messages/:id/read', protect, requireAdmin, markAsRead);
router.delete('/admin/messages/:id', protect, requireAdmin, deleteMessage);

export default router;
