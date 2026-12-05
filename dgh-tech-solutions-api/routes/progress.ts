import express from 'express';
import { protect, requireAdmin } from '../middleware/auth';
import { protectUser } from '../middleware/userAuth';
import { getAllProgress, getProgressForResource, getProgress, updateProgress, resetProgress } from '../controllers/progressController';

const router = express.Router();

// Admin routes — MUST appear before /:resourceId to prevent "admin" being matched as a resource ID
router.get('/admin/all',                  protect, requireAdmin,     getAllProgress);
router.get('/admin/resource/:resourceId', protect, requireAdmin,     getProgressForResource);

// User routes
router.get('/:resourceId',                protectUser, getProgress);
router.put('/:resourceId',                protectUser, updateProgress);
router.post('/:resourceId/reset',         protectUser, resetProgress);

export default router;
