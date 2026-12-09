import express from 'express';
import { protect, requireAdmin, requireAdminOrPublisher, requireAffiliate } from '../middleware/auth';
import {
  listAffiliates, createAffiliate, getAffiliate, updateAffiliate,
  createAffiliateCoupon, updateAffiliateCoupon, reverseCommission,
  recordPayment, voidPayment, respondToDispute, resolveRequest,
  getMyAffiliate, getMyProducts, createMyRequest, confirmMyPayment, disputeMyPayment,
  getDirectory,
} from '../controllers/affiliateController';

const router = express.Router();
router.use(protect);

// Affiliate: own data only. Declared before /:id so "me" is never read as an id.
router.get('/me',                              requireAffiliate, getMyAffiliate);
router.get('/me/products',                     requireAffiliate, getMyProducts);
router.post('/me/requests',                    requireAffiliate, createMyRequest);
router.post('/me/payments/:paymentId/confirm', requireAffiliate, confirmMyPayment);
router.post('/me/payments/:paymentId/dispute', requireAffiliate, disputeMyPayment);

// Publishers pick affiliates for their resources (names only).
router.get('/directory', requireAdminOrPublisher, getDirectory);

// Admin
router.get('/',                                     requireAdmin, listAffiliates);
router.post('/',                                    requireAdmin, createAffiliate);
router.patch('/commissions/:commissionId/reverse',  requireAdmin, reverseCommission);
router.post('/payments/:paymentId/void',            requireAdmin, voidPayment);
router.post('/payments/:paymentId/respond',         requireAdmin, respondToDispute);
router.patch('/requests/:requestId',                requireAdmin, resolveRequest);
router.get('/:id',                                  requireAdmin, getAffiliate);
router.put('/:id',                                  requireAdmin, updateAffiliate);
router.post('/:id/coupons',                         requireAdmin, createAffiliateCoupon);
router.put('/:id/coupons/:couponId',                requireAdmin, updateAffiliateCoupon);
router.post('/:id/payments',                        requireAdmin, recordPayment);

export default router;
