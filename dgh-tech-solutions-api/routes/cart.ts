import express from 'express';
import { protectUser } from '../middleware/userAuth';
import { getCart, addItem, removeItem, clearCart, applyCoupon, removeCoupon } from '../controllers/cartController';

const router = express.Router();

router.use(protectUser);

router.get('/',                    getCart);
router.post('/items',              addItem);
router.delete('/items/:resourceId', removeItem);
router.delete('/',                 clearCart);
router.post('/coupon',             applyCoupon);
router.delete('/coupon',           removeCoupon);

export default router;
