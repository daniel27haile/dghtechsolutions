import express from 'express';
import { trackVisit, getSummary, getUserGrowth } from '../controllers/analyticsController';
import { protect, requireAdmin } from '../middleware/auth';

const router = express.Router();

// Already covered by the global /api limiter (applying it twice double-counted every page view).
router.post('/track', trackVisit);
router.get('/summary', protect, requireAdmin, getSummary);
router.get('/admin/summary', protect, requireAdmin, getSummary);
// Learner sign-ups by day/week/month/year (admin dashboard). Admins only: not for publishers.
router.get('/users', protect, requireAdmin, getUserGrowth);

export default router;
