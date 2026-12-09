import express from 'express';
import { protect, requireAdminOrPublisher } from '../middleware/auth';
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
router.get('/admin/all', protect, requireAdminOrPublisher, getAll);

router.put('/admin/questions/:qid',    protect, requireAdminOrPublisher, updateQuestion);
router.delete('/admin/questions/:qid', protect, requireAdminOrPublisher, deleteQuestion);
router.put('/admin/cards/:cid',        protect, requireAdminOrPublisher, updateCard);
router.delete('/admin/cards/:cid',     protect, requireAdminOrPublisher, deleteCard);

router.post('/admin', protect, requireAdminOrPublisher, create);

router.get('/admin/:id',          protect, requireAdminOrPublisher, getAdminById);
router.put('/admin/:id',          protect, requireAdminOrPublisher, update);
router.delete('/admin/:id',       protect, requireAdminOrPublisher, remove);
router.patch('/admin/:id/publish', protect, requireAdminOrPublisher, togglePublish);

router.get('/admin/:id/questions',  protect, requireAdminOrPublisher, getAllQuestions);
router.post('/admin/:id/questions', protect, requireAdminOrPublisher, addQuestion);
router.get('/admin/:id/cards',      protect, requireAdminOrPublisher, getAllCards);
router.post('/admin/:id/cards',     protect, requireAdminOrPublisher, addCard);

export default router;
