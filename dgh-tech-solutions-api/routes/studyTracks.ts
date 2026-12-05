import express from 'express';
import {
  listTracks, createTrack, updateTrack, deleteTrack,
  addTopic, updateTopic, deleteTopic,
  addTask, updateTask, deleteTask,
  addSubtask, updateSubtask, deleteSubtask,
} from '../controllers/studyTrackController';
import { protectUser } from '../middleware/userAuth';

const router = express.Router();

router.use(protectUser);

// ─── Tracks ──────────────────────────────────────────────────────────────────
router.get('/',      listTracks);
router.post('/',     createTrack);
router.patch('/:id', updateTrack);
router.delete('/:id', deleteTrack);

// ─── Topics ──────────────────────────────────────────────────────────────────
router.post('/:id/topics',          addTopic);
router.patch('/:id/topics/:tid',    updateTopic);
router.delete('/:id/topics/:tid',   deleteTopic);

// ─── Tasks ───────────────────────────────────────────────────────────────────
router.post('/:id/topics/:tid/tasks',                 addTask);
router.patch('/:id/topics/:tid/tasks/:taskId',        updateTask);
router.delete('/:id/topics/:tid/tasks/:taskId',       deleteTask);

// ─── Subtasks ─────────────────────────────────────────────────────────────────
router.post('/:id/topics/:tid/tasks/:taskId/subtasks',              addSubtask);
router.patch('/:id/topics/:tid/tasks/:taskId/subtasks/:subId',      updateSubtask);
router.delete('/:id/topics/:tid/tasks/:taskId/subtasks/:subId',     deleteSubtask);

export default router;
