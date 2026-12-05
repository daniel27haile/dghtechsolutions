import express from 'express';
import { protectUser } from '../middleware/userAuth';
import {
  stripeWebhook,
  createCartCheckoutSession,
  createCheckoutSession,
  checkAccess,
  verifySession,
  getMyLibrary,
  saveResource,
  unsaveResource,
} from '../controllers/paymentController';

const router = express.Router();

// Stripe webhook — must receive raw body (mounted before JSON body parser in server.ts)
router.post('/webhook', stripeWebhook);

// Cart checkout must come BEFORE /:resourceId to avoid Express matching 'cart' as a resourceId
router.post('/checkout/cart',             protectUser, createCartCheckoutSession);
router.post('/checkout/:resourceId',      protectUser, createCheckoutSession);
router.get('/access/:resourceId',         protectUser, checkAccess);
router.get('/verify-session/:sessionId',  protectUser, verifySession);
router.get('/my-library',                 protectUser, getMyLibrary);

router.post('/save/:resourceId',   protectUser, saveResource);
router.delete('/save/:resourceId', protectUser, unsaveResource);

export default router;
