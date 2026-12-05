import express from 'express';
import { protect, requireAdmin } from '../middleware/auth';
import { protectUser, optionalUserAuth } from '../middleware/userAuth';
import {
  getExercises, getExercise, getSolution, saveProgress, getMySummary,
  adminGetExercises, adminGetExercise, adminCreateExercise, adminUpdateExercise, adminDeleteExercise,
} from '../controllers/exerciseController';

const router = express.Router();

// ── Admin (before /:slug) ────────────────────────────────────────────────────
router.get('/admin',              protect, requireAdmin, adminGetExercises);
router.post('/admin',             protect, requireAdmin, adminCreateExercise);
router.get('/admin/:id',          protect, requireAdmin, adminGetExercise);
router.put('/admin/:id',          protect, requireAdmin, adminUpdateExercise);
router.delete('/admin/:id',       protect, requireAdmin, adminDeleteExercise);

// ── Learner ──────────────────────────────────────────────────────────────────
router.get('/me/summary',         protectUser, getMySummary);
router.get('/:slug/solution',     protectUser, getSolution);
router.put('/:slug/progress',     protectUser, saveProgress);

// ── Public ───────────────────────────────────────────────────────────────────
router.get('/',                   optionalUserAuth, getExercises);
router.get('/:slug',              optionalUserAuth, getExercise);

export default router;
