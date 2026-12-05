import express from 'express';
import { protect, requireAdmin } from '../middleware/auth';
import { protectUser } from '../middleware/userAuth';
import { getAdminReviews, getReviewSummary, getMyReview, getReviews, createReview } from '../controllers/reviewController';

const router = express.Router();

// Admin routes — literal-segment must precede /:resourceId
router.get('/admin/:resourceId', protect, requireAdmin, getAdminReviews);

// Sub-resource routes — must precede /:resourceId
router.get('/:resourceId/summary', getReviewSummary);
router.get('/:resourceId/mine',    protectUser, getMyReview);

// Base routes
router.get('/:resourceId',  getReviews);
router.post('/:resourceId', protectUser, createReview);

export default router;
