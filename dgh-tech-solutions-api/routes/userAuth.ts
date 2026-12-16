import express from 'express';
import { register, login, getMe, updateProfile, changePassword, updatePreferences, unsubscribe } from '../controllers/userAuthController';
import { protectUser } from '../middleware/userAuth';
import { registerLimiter, loginLimiter } from '../middleware/rateLimiter';

const router = express.Router();

router.post('/register',         registerLimiter, register);
router.post('/login',            loginLimiter,    login);
router.get('/me',                protectUser,     getMe);
router.patch('/profile',         protectUser,     updateProfile);
router.put('/change-password',   protectUser,     changePassword);
router.patch('/preferences',     protectUser,     updatePreferences);
router.post('/unsubscribe',                       unsubscribe);   // public: signed link from the email

export default router;
