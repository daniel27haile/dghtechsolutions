import express from 'express';
import { body } from 'express-validator';
import { login, getMe, changePassword, updateProfile } from '../controllers/authController';
import { protect } from '../middleware/auth';
import { loginLimiter } from '../middleware/rateLimiter';

const router = express.Router();

router.post(
  '/login',
  loginLimiter,
  [
    body('email').notEmpty().withMessage('Email is required').trim(),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  login
);

router.get('/me', protect, getMe);
router.put('/change-password', protect, changePassword);
router.patch('/profile', protect, updateProfile);

export default router;
