import express from 'express';
import { protect } from '../middleware/auth';
import { optionalUserAuth } from '../middleware/userAuth';
import {
  getPublished, getFeatured, getNewReleases, getTopRated, getById,
  getQuestions, getCards, getPdfPreview,
  getAll, getAdminById, create, update, remove, togglePublish,
  getAllQuestions, addQuestion, updateQuestion, deleteQuestion,
  getAllCards, addCard, updateCard, deleteCard,
} from '../controllers/resourceController';

const router = express.Router();

// Public routes — specific paths before parametric
router.get('/',             optionalUserAuth, getPublished);
router.get('/featured',     getFeatured);
router.get('/new-releases', getNewReleases);
router.get('/top-rated',    getTopRated);

// /:id sub-routes
router.get('/:id/preview.pdf', optionalUserAuth, getPdfPreview);
router.get('/:id/questions', optionalUserAuth, getQuestions);
router.get('/:id/cards',     optionalUserAuth, getCards);
router.get('/:id',           optionalUserAuth, getById);

// Admin routes — literal-segment before /:id
router.get('/admin/all', protect, getAll);

router.put('/admin/questions/:qid',    protect, updateQuestion);
router.delete('/admin/questions/:qid', protect, deleteQuestion);
router.put('/admin/cards/:cid',        protect, updateCard);
router.delete('/admin/cards/:cid',     protect, deleteCard);

router.post('/admin', protect, create);

router.get('/admin/:id',          protect, getAdminById);
router.put('/admin/:id',          protect, update);
router.delete('/admin/:id',       protect, remove);
router.patch('/admin/:id/publish', protect, togglePublish);

router.get('/admin/:id/questions',  protect, getAllQuestions);
router.post('/admin/:id/questions', protect, addQuestion);
router.get('/admin/:id/cards',      protect, getAllCards);
router.post('/admin/:id/cards',     protect, addCard);

export default router;
