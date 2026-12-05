import express from 'express';
import { protectUser } from '../middleware/userAuth';
import {
  listPlaygrounds, getPlayground, createPlayground, updatePlayground, deletePlayground,
} from '../controllers/playgroundController';

// A learner's own playgrounds — every route is scoped to the signed-in user.
const router = express.Router();

router.get('/',       protectUser, listPlaygrounds);
router.post('/',      protectUser, createPlayground);
router.get('/:id',    protectUser, getPlayground);
router.put('/:id',    protectUser, updatePlayground);
router.delete('/:id', protectUser, deletePlayground);

export default router;
