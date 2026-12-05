import express from 'express';
import { body } from 'express-validator';
import {
  getActiveServices, getAllServicesAdmin, createService, updateService, deleteService,
} from '../controllers/serviceController';
import { protect, requireAdmin } from '../middleware/auth';

const router = express.Router();

const serviceValidation = [
  body('title').isString().withMessage('Title is required').trim().notEmpty().withMessage('Title is required').isLength({ max: 200 }),
  body('shortDescription').notEmpty().withMessage('Short description is required').trim(),
];

// Admin routes — before /:slug
router.get('/admin',         protect, requireAdmin, getAllServicesAdmin);
router.get('/admin/all',     protect, requireAdmin, getAllServicesAdmin);
router.post('/admin',        protect, requireAdmin, serviceValidation, createService);
router.put('/admin/:id',     protect, requireAdmin, updateService);
router.delete('/admin/:id',  protect, requireAdmin, deleteService);

// Public routes
router.get('/',      getActiveServices);
router.post('/',     protect, requireAdmin, serviceValidation, createService);
router.put('/:id',   protect, requireAdmin, updateService);
router.delete('/:id', protect, requireAdmin, deleteService);

export default router;
