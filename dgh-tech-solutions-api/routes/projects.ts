import express from 'express';
import { body } from 'express-validator';
import {
  getPublishedProjects, getFeaturedProjects, getProjectById,
  getAllProjectsAdmin, createProject, updateProject, deleteProject, togglePublish,
} from '../controllers/projectController';
import { protect, requireAdmin } from '../middleware/auth';

const router = express.Router();

const projectValidation = [
  body('title').isString().withMessage('Title is required').trim().notEmpty().withMessage('Title is required').isLength({ max: 200 }),
  body('shortDescription').notEmpty().withMessage('Short description is required').trim(),
  body('category').notEmpty().withMessage('Category is required'),
];

// Admin routes — must come before /:id to prevent "admin" being treated as an id
router.get('/admin',                        protect, requireAdmin, getAllProjectsAdmin);
router.get('/admin/all',                    protect, requireAdmin, getAllProjectsAdmin);
router.post('/admin',                       protect, requireAdmin, projectValidation, createProject);
router.put('/admin/:id',                    protect, requireAdmin, updateProject);
router.delete('/admin/:id',                 protect, requireAdmin, deleteProject);
router.patch('/admin/:id/toggle-publish',   protect, requireAdmin, togglePublish);

// Public routes
router.get('/',          getPublishedProjects);
router.get('/featured',  getFeaturedProjects);
router.post('/',         protect, requireAdmin, projectValidation, createProject);
router.get('/:id',       getProjectById);
router.put('/:id',       protect, requireAdmin, updateProject);
router.delete('/:id',    protect, requireAdmin, deleteProject);
router.patch('/:id/toggle-publish', protect, requireAdmin, togglePublish);

export default router;
