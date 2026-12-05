import express from 'express';
import { getContentByKey, getAllContent, upsertContent } from '../controllers/siteContentController';
import { protect, requireAdmin } from '../middleware/auth';

const router = express.Router();

router.get('/',           getAllContent);
router.get('/:key',       getContentByKey);
router.put('/admin/:key', protect, requireAdmin, upsertContent);

export default router;
