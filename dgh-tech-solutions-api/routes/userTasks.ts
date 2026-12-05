import express from 'express';
import { getTasks, createTask, updateTask, deleteTask } from '../controllers/userTaskController';
import { protectUser } from '../middleware/userAuth';

const router = express.Router();

router.use(protectUser);

router.get('/',      getTasks);
router.post('/',     createTask);
router.patch('/:id', updateTask);
router.delete('/:id', deleteTask);

export default router;
