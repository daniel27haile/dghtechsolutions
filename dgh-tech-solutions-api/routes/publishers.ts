import express from 'express';
import { protect, requireAdmin, requireAdminOrPublisher } from '../middleware/auth';
import {
  getPublishers, createPublisher, updatePublisher, deactivatePublisher,
  getMyStats, getMySales,
} from '../controllers/publisherController';

const router = express.Router();

router.use(protect);

router.get('/me/stats', requireAdminOrPublisher, getMyStats);
router.get('/me/sales', requireAdminOrPublisher, getMySales);

router.get('/',         requireAdmin, getPublishers);
router.post('/',        requireAdmin, createPublisher);
router.put('/:id',      requireAdmin, updatePublisher);
router.delete('/:id',   requireAdmin, deactivatePublisher);

export default router;
