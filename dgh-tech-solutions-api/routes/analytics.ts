import express from 'express';
import { trackVisit, getSummary } from '../controllers/analyticsController';
import { protect, requireAdmin } from '../middleware/auth';

const router = express.Router();

// Already covered by the global /api limiter (applying it twice double-counted every page view).
router.post('/track', trackVisit);
router.get('/summary', protect, requireAdmin, getSummary);
router.get('/admin/summary', protect, requireAdmin, getSummary);

export default router;
