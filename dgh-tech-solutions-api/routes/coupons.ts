import express from 'express';
import { protect, requireAdminOrPublisher } from '../middleware/auth';
import { getCoupons, createCoupon, updateCoupon, deleteCoupon } from '../controllers/couponController';

const router = express.Router();

router.use(protect, requireAdminOrPublisher);

router.get('/',       getCoupons);
router.post('/',      createCoupon);
router.put('/:id',    updateCoupon);
router.delete('/:id', deleteCoupon);

export default router;
