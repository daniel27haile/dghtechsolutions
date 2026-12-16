import { Router } from 'express';
import { exercisePreview, genericImage, genericPreview, pathImage, pathPreview, questionImage } from '../controllers/sharePreviewController';

/** Link-preview pages for social crawlers (nginx routes them here; see nginx.conf). */
const router = Router();
router.get('/image/q/:slug.png', questionImage);
router.get('/image/path/:slug.png', pathImage);
router.get('/image/hands-on.png', genericImage);
router.get('/hands-on/path/:slug', pathPreview);
router.get('/hands-on/:slug', exercisePreview);
router.get('/hands-on', genericPreview);
export default router;
