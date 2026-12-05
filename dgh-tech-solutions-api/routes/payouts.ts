import express from 'express';
import { protect, requireAdmin, requireAdminOrPublisher } from '../middleware/auth';
import { getBalance, requestPayout, getPayouts, approvePayout, rejectPayout, markPaid } from '../controllers/payoutController';

const router = express.Router();

router.use(protect, requireAdminOrPublisher);

router.get('/balance',       getBalance);
router.post('/request',      requestPayout);
router.get('/',              getPayouts);

router.put('/:id/approve',   requireAdmin, approvePayout);
router.put('/:id/reject',    requireAdmin, rejectPayout);
router.put('/:id/mark-paid', requireAdmin, markPaid);

export default router;
