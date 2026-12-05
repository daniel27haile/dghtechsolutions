import express from 'express';
import { getInsights } from '../controllers/workspaceInsightsController';
import { protectUser } from '../middleware/userAuth';

const router = express.Router();

router.get('/insights', protectUser, getInsights);

export default router;
