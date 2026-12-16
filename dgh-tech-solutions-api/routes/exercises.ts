import express from 'express';
import { protect, requireAdmin } from '../middleware/auth';
import { protectUser, optionalUserAuth } from '../middleware/userAuth';
import {
  getExercises, getExercise, getSolution, saveProgress, getMySummary, getMyEarlyQuestions, searchExercises, unlockExercise,
  adminGetExercises, adminGetExercise, adminCreateExercise, adminUpdateExercise, adminDeleteExercise,
} from '../controllers/exerciseController';
import {
  getFolders, getFolder,
  adminGetFolders, adminGetFolder, adminCreateFolder, adminUpdateFolder, adminDeleteFolder, adminReorderFolder,
} from '../controllers/exerciseFolderController';

const router = express.Router();

// ── Admin (before /:slug) ────────────────────────────────────────────────────
router.get('/admin/folders',             protect, requireAdmin, adminGetFolders);
router.post('/admin/folders',            protect, requireAdmin, adminCreateFolder);
router.get('/admin/folders/:id',         protect, requireAdmin, adminGetFolder);
router.put('/admin/folders/:id',         protect, requireAdmin, adminUpdateFolder);
router.put('/admin/folders/:id/order',   protect, requireAdmin, adminReorderFolder);
router.delete('/admin/folders/:id',      protect, requireAdmin, adminDeleteFolder);
router.get('/admin',              protect, requireAdmin, adminGetExercises);
router.post('/admin',             protect, requireAdmin, adminCreateExercise);
router.get('/admin/:id',          protect, requireAdmin, adminGetExercise);
router.put('/admin/:id',          protect, requireAdmin, adminUpdateExercise);
router.delete('/admin/:id',       protect, requireAdmin, adminDeleteExercise);

// ── Learner ──────────────────────────────────────────────────────────────────
router.get('/me/summary',         protectUser, getMySummary);
router.get('/me/early',           protectUser, getMyEarlyQuestions);
router.get('/:slug/solution',     protectUser, getSolution);
router.put('/:slug/progress',     protectUser, saveProgress);
router.post('/:slug/unlock',      protectUser, unlockExercise);

// ── Public ───────────────────────────────────────────────────────────────────
router.get('/search',             optionalUserAuth, searchExercises);
router.get('/folders',            optionalUserAuth, getFolders);
router.get('/folders/:slug',      optionalUserAuth, getFolder);
router.get('/',                   optionalUserAuth, getExercises);
router.get('/:slug',              optionalUserAuth, getExercise);

export default router;
