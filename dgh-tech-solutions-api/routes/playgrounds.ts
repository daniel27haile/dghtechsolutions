import express from 'express';
import { protectUser } from '../middleware/userAuth';
import {
  listPlaygrounds, getPlayground, createPlayground, updatePlayground, deletePlayground, duplicatePlayground,
  addQuestion, updateQuestion, deleteQuestion, reorderQuestions,
} from '../controllers/playgroundController';

// A learner's own playgrounds — every route is scoped to the signed-in user.
const router = express.Router();

router.get('/',       protectUser, listPlaygrounds);
router.post('/',      protectUser, createPlayground);
router.get('/:id',    protectUser, getPlayground);
router.put('/:id',    protectUser, updatePlayground);
router.delete('/:id', protectUser, deletePlayground);
router.post('/:id/duplicate', protectUser, duplicatePlayground);

router.post('/:id/questions',        protectUser, addQuestion);
router.put('/:id/questions-order',   protectUser, reorderQuestions);
router.put('/:id/questions/:qid',    protectUser, updateQuestion);
router.delete('/:id/questions/:qid', protectUser, deleteQuestion);

export default router;
