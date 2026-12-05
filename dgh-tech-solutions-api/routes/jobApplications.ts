import express from 'express';
import {
  getApplications, createApplication, getApplication, updateApplication, deleteApplication,
  addInterviewRound, updateInterviewRound, deleteInterviewRound,
  addFollowUp, updateFollowUp, deleteFollowUp,
} from '../controllers/jobApplicationController';
import { protectUser } from '../middleware/userAuth';

const router = express.Router();

router.use(protectUser);

router.get('/',    getApplications);
router.post('/',   createApplication);
router.get('/:id',    getApplication);
router.patch('/:id',  updateApplication);
router.delete('/:id', deleteApplication);

router.post('/:id/interview-rounds',           addInterviewRound);
router.patch('/:id/interview-rounds/:rid',     updateInterviewRound);
router.delete('/:id/interview-rounds/:rid',    deleteInterviewRound);

router.post('/:id/follow-ups',           addFollowUp);
router.patch('/:id/follow-ups/:fid',     updateFollowUp);
router.delete('/:id/follow-ups/:fid',    deleteFollowUp);

export default router;
