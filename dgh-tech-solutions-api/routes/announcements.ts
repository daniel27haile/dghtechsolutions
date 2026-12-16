import express from 'express';
import { protect, requireAdmin } from '../middleware/auth';
import { getAnnouncements, sendTest, createAnnouncement, resumeAnnouncement } from '../controllers/announcementController';

const router = express.Router();

router.use(protect, requireAdmin);
router.get('/',             getAnnouncements);
router.post('/test',        sendTest);
router.post('/',            createAnnouncement);
router.post('/:id/resume',  resumeAnnouncement);

export default router;
