import express from 'express';
import { protect, requireAdmin } from '../middleware/auth';
import { protectUser, optionalUserAuth } from '../middleware/userAuth';
import {
  getCourses, getCategories, getUpcomingCohorts, getCourseBySlug,
  enroll, verifyEnrollmentSession, getMyEnrollment, getMyEnrollments, getLearn, updateProgress,
  adminGetCourses, adminGetCourse, adminCreateCourse, adminUpdateCourse, adminDeleteCourse,
  adminGetEnrollments, adminUpdateEnrollmentStatus,
} from '../controllers/courseController';

const router = express.Router();

// ── Admin (before /:slug) ────────────────────────────────────────────────────
router.get('/admin/enrollments',            protect, requireAdmin, adminGetEnrollments);
router.patch('/admin/enrollments/:id',      protect, requireAdmin, adminUpdateEnrollmentStatus);
router.get('/admin',                        protect, requireAdmin, adminGetCourses);
router.post('/admin',                       protect, requireAdmin, adminCreateCourse);
router.get('/admin/:id',                    protect, requireAdmin, adminGetCourse);
router.put('/admin/:id',                    protect, requireAdmin, adminUpdateCourse);
router.delete('/admin/:id',                 protect, requireAdmin, adminDeleteCourse);

// ── Learner ──────────────────────────────────────────────────────────────────
router.get('/me/enrollments',               protectUser, getMyEnrollments);
router.get('/me/enrollments/:id',           protectUser, getMyEnrollment);
router.get('/me/verify/:sessionId',         protectUser, verifyEnrollmentSession);
router.post('/:id/enroll',                  protectUser, enroll);
router.get('/:slug/learn',                  protectUser, getLearn);
router.put('/:slug/progress',               protectUser, updateProgress);

// ── Public ───────────────────────────────────────────────────────────────────
router.get('/',                             getCourses);
router.get('/categories',                   getCategories);
router.get('/cohorts/upcoming',             getUpcomingCohorts);
router.get('/:slug',                        optionalUserAuth, getCourseBySlug);

export default router;
