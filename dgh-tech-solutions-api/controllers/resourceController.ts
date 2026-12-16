import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Resource from '../models/Resource';
import McqQuestion from '../models/McqQuestion';
import ShortAnswerCard from '../models/ShortAnswerCard';
import PurchaseAccess from '../models/PurchaseAccess';
import Course from '../models/Course';
import AdminUser from '../models/AdminUser';
import { hasCourseLinkedAccess } from '../services/courseAccess';
import { displayImageUrl, isStorageKey, signedUrl } from '../services/storage';
import { audit } from '../services/auditLog';
import { pdfPreview, PreviewBusyError } from '../services/pdfPreview';

function syncPricingFields(body: any): any {
  const p = body.pricing;
  if (!p) return body;

  body.isPaid = !p.isFree;
  body.price  = p.isFree ? 0 : (p.salePrice ?? body.price ?? 0);

  if (p.autoCalculateDiscount && p.oldPrice > 0 && p.salePrice != null && p.salePrice >= 0) {
    const raw = ((p.oldPrice - p.salePrice) / p.oldPrice) * 100;
    p.discountPercent = Math.min(100, Math.max(0, Math.round(raw)));
  }

  return body;
}

async function hasAccess(resource: any, userId: any): Promise<boolean> {
  if (!resource.isPaid) return true;
  if (!userId) return false;
  const purchase = await PurchaseAccess.findOne({ userId, resourceId: resource._id, status: 'PAID' });
  if (purchase) return true;
  return hasCourseLinkedAccess(userId, resource._id);
}

/** Publishers may only manage their own resources (and their questions/cards); admins manage all. */
async function canManageResource(req: Request, resourceId: unknown): Promise<boolean> {
  if (req.admin?.role !== 'publisher') return true;
  if (!resourceId || !mongoose.isValidObjectId(String(resourceId))) return false;
  return !!(await Resource.exists({ _id: resourceId, ownerId: req.admin._id }));
}

/** Ratings come from reviews and item counts from the questions/cards themselves; never written directly. */
function stripComputed(body: any): any {
  delete body.averageRating;
  delete body.reviewCount;
  delete body.lessonCount;
  return body;
}

/** Keeps `lessonCount` equal to the number of questions or flashcards, so cards and pages show a real count. */
export async function refreshItemCount(resourceId: unknown): Promise<void> {
  if (!resourceId || !mongoose.isValidObjectId(String(resourceId))) return;
  const r = await Resource.findById(resourceId).select('type');
  if (!r || (r.type !== 'MULTIPLE_CHOICE' && r.type !== 'SHORT_ANSWER')) return;
  const n = r.type === 'MULTIPLE_CHOICE'
    ? await McqQuestion.countDocuments({ resourceId })
    : await ShortAnswerCard.countDocuments({ resourceId });
  await Resource.updateOne({ _id: resourceId }, { $set: { lessonCount: n } });
}

/**
 * File fields only accept real file locations: an uploaded storage key or an https link
 * (plain http only outside production). Thumbnails may also be this site's own image path.
 * Returns an error message, or null when the fields are fine.
 */
export function checkFileFields(body: any): string | null {
  const isProd = process.env.NODE_ENV === 'production';
  const okUrl = (v: string) => /^https:\/\//i.test(v) || (!isProd && /^http:\/\//i.test(v));
  for (const field of ['pdfUrl', 'thumbnailUrl'] as const) {
    if (body[field] === undefined || body[field] === null) continue;
    if (typeof body[field] !== 'string') return `${field} must be text.`;
    const v = body[field] = body[field].trim();
    if (!v || isStorageKey(v) || okUrl(v)) continue;
    if (field === 'thumbnailUrl' && /^\/api\/upload\/files\/thumbnails\/[A-Za-z0-9._-]+$/.test(v)) continue;
    return field === 'pdfUrl'
      ? 'The PDF must be an uploaded file or a link starting with https://.'
      : 'The thumbnail must be an uploaded image or a link starting with https://.';
  }
  return null;
}

/** Most pages, questions or cards a free preview may show (the admin form allows the same). */
export const MAX_PREVIEW_ITEMS = 50;

/**
 * Free sample for paid resources: `previewPageLimit` PDF pages, questions or cards; 0 means
 * no sample. Capped here too, so a value stored before the API checked it can't open more.
 */
function sampleSize(resource: any): number {
  const n = Number(resource.previewPageLimit);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), MAX_PREVIEW_ITEMS) : 0;
}

/** The preview size must be a whole number from 0 to MAX_PREVIEW_ITEMS. Returns an error message or null. */
export function checkPreviewLimit(body: any): string | null {
  const v = body.previewPageLimit;
  if (v === undefined || v === null || v === '') { delete body.previewPageLimit; return null; }
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > MAX_PREVIEW_ITEMS) {
    return `The free preview must be a whole number from 0 to ${MAX_PREVIEW_ITEMS}.`;
  }
  body.previewPageLimit = n;
  return null;
}

/**
 * Public shape of a resource. The PDF location of a paid resource is only
 * returned to users who have access — lists never include it.
 */
function toPublicResource(r: any, canReadPdf = false): any {
  const obj = typeof r?.toObject === 'function' ? r.toObject() : { ...r };
  obj.hasPdf = !!obj.pdfUrl;
  delete obj.affiliatePromotion; // internal: which affiliates may promote it
  obj.thumbnailUrl = displayImageUrl(obj.thumbnailUrl);
  // Uploaded PDFs are private S3 keys; only the detail endpoint turns one into a signed URL.
  if ((obj.isPaid && !canReadPdf) || isStorageKey(obj.pdfUrl)) delete obj.pdfUrl;
  return obj;
}

/** Detail view for a reader with access: an uploaded PDF becomes a short-lived signed URL. */
async function withReadablePdf(obj: any, rawPdfUrl: string | undefined): Promise<any> {
  if (!isStorageKey(rawPdfUrl)) return obj;
  try { obj.pdfUrl = await signedUrl(rawPdfUrl); }
  catch (err: any) { console.error('[storage] could not sign PDF URL:', err?.message); }
  return obj;
}

const escapeRegex = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const forbidden = (res: Response) => res.status(403).json({ success: false, message: 'You can only manage your own resources.' });

// ── Public ────────────────────────────────────────────────────────────────────

export const getPublished = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { category, type, search } = req.query;
    const filter: any = { isPublished: true };
    if (category) filter.category = category;
    if (type) filter.type = type;
    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim().slice(0, 80)), 'i');
      filter.$or = [{ title: rx }, { description: rx }, { tags: rx }];
    }
    const resources = await Resource.find(filter).sort({ displayOrder: 1, createdAt: -1 });

    if (!req.user) {
      res.json({ success: true, count: resources.length, data: resources.map(r => toPublicResource(r)) });
      return;
    }

    const resourceIds = resources.map(r => r._id);
    const purchases = await PurchaseAccess.find({
      userId: req.user._id,
      resourceId: { $in: resourceIds },
      status: 'PAID',
    }).select('resourceId accessType');

    const accessMap = new Map<string, string>();
    for (const p of purchases) {
      accessMap.set(p.resourceId.toString(), p.accessType);
    }

    const data = resources.map(r => {
      const obj: any = toPublicResource(r);
      const accessType = accessMap.get(r._id.toString());
      obj.accessState = {
        isPurchased: !!accessType && accessType !== 'SAVED_FREE',
        isInLibrary: accessType === 'SAVED_FREE',
      };
      return obj;
    });

    res.json({ success: true, count: data.length, data });
  } catch (err) {
    next(err);
  }
};

export const getFeatured = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const resources = await Resource.find({ isPublished: true, isFeatured: true })
      .sort({ displayOrder: 1 })
      .limit(6);
    res.json({ success: true, data: resources.map(r => toPublicResource(r)) });
  } catch (err) {
    next(err);
  }
};

export const getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const resource = await Resource.findOne({ _id: req.params.id, isPublished: true });
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }
    const canRead = !resource.isPaid || (await hasAccess(resource, req.user?._id));
    const data = toPublicResource(resource, canRead);
    res.json({ success: true, data: canRead ? await withReadablePdf(data, resource.pdfUrl) : data });
  } catch (err) {
    next(err);
  }
};

/**
 * Free preview of a paid PDF: the first `previewPageLimit` pages as their own PDF.
 * Headers tell the reader how many pages the preview and the full guide have.
 */
export const getPdfPreview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const resource = await Resource.findOne({ _id: req.params.id, isPublished: true });
    if (!resource || resource.type !== 'PDF' || !resource.pdfUrl) {
      res.status(404).json({ success: false, message: 'No PDF to preview.' }); return;
    }
    if (!resource.isPaid || (await hasAccess(resource, req.user?._id))) {
      res.status(409).json({ success: false, message: 'You can open the full PDF.' }); return;
    }
    const pages = sampleSize(resource);
    if (!pages) { res.status(404).json({ success: false, message: 'This PDF has no free preview.' }); return; }

    let preview;
    try {
      preview = await pdfPreview(String(resource._id), String(resource.updatedAt?.getTime() ?? ''), resource.pdfUrl, pages);
    } catch (err: any) {
      if (err instanceof PreviewBusyError) {
        res.set('Retry-After', '10');
        res.status(503).json({ success: false, message: 'The preview is busy right now. Please try again in a few seconds.' });
        return;
      }
      console.error('[pdf-preview]', err?.message);
      res.status(502).json({ success: false, message: 'The preview could not be prepared. Please try again later.' });
      return;
    }
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="preview.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Preview-Pages': String(preview.pages),
      'X-Total-Pages': String(preview.totalPages),
      'Access-Control-Expose-Headers': 'X-Preview-Pages, X-Total-Pages',
    });
    res.send(Buffer.from(preview.bytes));
  } catch (err) {
    next(err);
  }
};

export const getQuestions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const resource = await Resource.findOne({ _id: req.params.id, isPublished: true });
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }
    if (resource.type !== 'MULTIPLE_CHOICE') {
      res.status(400).json({ success: false, message: 'Not a multiple choice resource' }); return;
    }
    if (!(await hasAccess(resource, req.user?._id))) {
      // limit(0) would mean "no limit" in MongoDB, so a zero-size sample skips the query.
      const limit   = sampleSize(resource);
      const preview = limit ? await McqQuestion.find({ resourceId: req.params.id }).sort({ phase: 1, order: 1 }).limit(limit) : [];
      res.json({ success: true, count: preview.length, data: preview, isPreview: true });
      return;
    }
    const questions = await McqQuestion.find({ resourceId: req.params.id }).sort({ phase: 1, order: 1 });
    res.json({ success: true, count: questions.length, data: questions });
  } catch (err) {
    next(err);
  }
};

export const getCards = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const resource = await Resource.findOne({ _id: req.params.id, isPublished: true });
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }
    if (resource.type !== 'SHORT_ANSWER') {
      res.status(400).json({ success: false, message: 'Not a short answer resource' }); return;
    }
    if (!(await hasAccess(resource, req.user?._id))) {
      // limit(0) would mean "no limit" in MongoDB, so a zero-size sample skips the query.
      const limit   = sampleSize(resource);
      const preview = limit ? await ShortAnswerCard.find({ resourceId: req.params.id }).sort({ phase: 1, order: 1 }).limit(limit) : [];
      res.json({ success: true, count: preview.length, data: preview, isPreview: true });
      return;
    }
    const cards = await ShortAnswerCard.find({ resourceId: req.params.id }).sort({ phase: 1, order: 1 });
    res.json({ success: true, count: cards.length, data: cards });
  } catch (err) {
    next(err);
  }
};

// ── Admin – Resource CRUD ─────────────────────────────────────────────────────

export const getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const filter: any = req.admin?.role === 'publisher' ? { ownerId: req.admin._id } : {};
    const resources = await Resource.find(filter).sort({ displayOrder: 1, createdAt: -1 });
    res.json({ success: true, count: resources.length, data: resources });
  } catch (err) {
    next(err);
  }
};

export const getAdminById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!(await canManageResource(req, req.params.id))) { forbidden(res); return; }
    const resource = await Resource.findById(req.params.id);
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }
    res.json({ success: true, data: resource });
  } catch (err) {
    next(err);
  }
};

/** Keeps a resource's affiliate promotion setting valid: known mode, ids of real affiliates only. */
async function cleanPromotion(body: any): Promise<string | null> {
  if (body.affiliatePromotion === undefined) return null;
  const p = body.affiliatePromotion ?? {};
  const mode = p.mode ?? 'none';
  if (!['none', 'all', 'selected'].includes(mode)) return 'Invalid affiliate promotion setting.';
  let affiliateIds: string[] = [];
  if (mode === 'selected') {
    const wanted = (Array.isArray(p.affiliateIds) ? p.affiliateIds : []).filter((id: unknown) => typeof id === 'string' && mongoose.isValidObjectId(id));
    affiliateIds = (await AdminUser.find({ _id: { $in: wanted }, role: 'affiliate' }).select('_id').lean()).map((a: any) => String(a._id));
    if (!affiliateIds.length) return 'Choose at least one affiliate, or pick another promotion option.';
  }
  body.affiliatePromotion = { mode, affiliateIds };
  return null;
}

export const create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const body = stripComputed(syncPricingFields({ ...req.body }));
    const fileError = checkFileFields(body) ?? checkPreviewLimit(body) ?? await cleanPromotion(body);
    if (fileError) { res.status(400).json({ success: false, message: fileError }); return; }
    if (req.admin?.role === 'publisher') {
      body.ownerId = req.admin._id;
    }
    // Published on creation: date it now so it appears in "new releases".
    if (body.isPublished && !body.publishedAt) body.publishedAt = new Date();
    const resource = await Resource.create(body);
    res.status(201).json({ success: true, data: resource });
  } catch (err) {
    next(err);
  }
};

export const update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const body = stripComputed(syncPricingFields({ ...req.body }));
    delete body.ownerId;
    const fileError = checkFileFields(body) ?? checkPreviewLimit(body) ?? await cleanPromotion(body);
    if (fileError) { res.status(400).json({ success: false, message: fileError }); return; }

    if (req.admin?.role === 'publisher') {
      const existing = await Resource.findOne({ _id: req.params.id, ownerId: req.admin._id });
      if (!existing) { res.status(403).json({ success: false, message: 'Not authorized to edit this resource' }); return; }
    }

    const resource = await Resource.findByIdAndUpdate(req.params.id, body, { new: true, runValidators: true });
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }
    if (resource.isPublished && !resource.publishedAt) { resource.publishedAt = new Date(); await resource.save(); }
    // Older records may predate automatic counts; saving the resource corrects them.
    await refreshItemCount(resource._id);
    const fresh = await Resource.findById(resource._id);
    res.json({ success: true, data: fresh ?? resource });
  } catch (err) {
    next(err);
  }
};

export const remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (req.admin?.role === 'publisher') {
      const owned = await Resource.findOne({ _id: req.params.id, ownerId: req.admin._id });
      if (!owned) { res.status(403).json({ success: false, message: 'Not authorized to delete this resource' }); return; }
    }
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }

    // Deleting would break learners' purchases/library and course lessons that link to it.
    const [owners, courses, bundles] = await Promise.all([
      PurchaseAccess.countDocuments({ resourceId: req.params.id }),
      Course.countDocuments({ 'curriculum.lessons.resourceId': req.params.id }),
      Resource.countDocuments({ includedResourceIds: req.params.id }),
    ]);
    if (owners || courses || bundles) {
      const why = [
        owners && `${owners} learner(s) have it in their library`,
        courses && `${courses} course(s) link to it from a lesson`,
        bundles && `${bundles} bundle(s) include it`,
      ].filter(Boolean).join('; ');
      res.status(409).json({ success: false, message: `This resource is in use (${why}). Unpublish it instead of deleting.` });
      return;
    }

    const resource = await Resource.findByIdAndDelete(req.params.id);
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }
    audit(req, 'resource.delete', String(req.params.id), { title: resource.title });
    await McqQuestion.deleteMany({ resourceId: req.params.id });
    await ShortAnswerCard.deleteMany({ resourceId: req.params.id });
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
};

export const togglePublish = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!(await canManageResource(req, req.params.id))) { forbidden(res); return; }
    const resource = await Resource.findById(req.params.id);
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found' }); return; }
    resource.isPublished = !resource.isPublished;
    if (resource.isPublished) {
      resource.publishedAt = new Date();
    }
    await resource.save();
    res.json({ success: true, data: resource });
  } catch (err) {
    next(err);
  }
};

export const getNewReleases = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const resources = await Resource.find({
      isPublished: true,
      publishedAt: { $gte: cutoff },
    }).sort({ publishedAt: -1 }).limit(10);
    res.json({ success: true, count: resources.length, data: resources.map(r => toPublicResource(r)) });
  } catch (err) {
    next(err);
  }
};

export const getTopRated = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const resource = await Resource.findOne({
      isPublished: true,
      reviewCount: { $gte: 1 },
    }).sort({ averageRating: -1, reviewCount: -1 });
    res.json({ success: true, data: resource ? toPublicResource(resource) : null });
  } catch (err) {
    next(err);
  }
};

// ── Admin – MCQ Questions ─────────────────────────────────────────────────────

export const getAllQuestions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!(await canManageResource(req, req.params.id))) { forbidden(res); return; }
    const questions = await McqQuestion.find({ resourceId: req.params.id }).sort({ phase: 1, order: 1 });
    res.json({ success: true, count: questions.length, data: questions });
  } catch (err) { next(err); }
};

export const addQuestion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!(await canManageResource(req, req.params.id))) { forbidden(res); return; }
    const q = await McqQuestion.create({ ...req.body, resourceId: req.params.id });
    await refreshItemCount(req.params.id);
    res.status(201).json({ success: true, data: q });
  } catch (err) { next(err); }
};

export const updateQuestion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const existing = await McqQuestion.findById(req.params.qid).select('resourceId');
    if (!existing) { res.status(404).json({ success: false, message: 'Question not found' }); return; }
    if (!(await canManageResource(req, existing.resourceId))) { forbidden(res); return; }
    const { resourceId: _ignored, ...update } = req.body ?? {};
    const q = await McqQuestion.findByIdAndUpdate(req.params.qid, update, { new: true, runValidators: true });
    if (!q) { res.status(404).json({ success: false, message: 'Question not found' }); return; }
    res.json({ success: true, data: q });
  } catch (err) { next(err); }
};

export const deleteQuestion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const existing = await McqQuestion.findById(req.params.qid).select('resourceId');
    if (existing && !(await canManageResource(req, existing.resourceId))) { forbidden(res); return; }
    const q = await McqQuestion.findByIdAndDelete(req.params.qid);
    if (!q) { res.status(404).json({ success: false, message: 'Question not found' }); return; }
    await refreshItemCount(q.resourceId);
    res.json({ success: true, data: null });
  } catch (err) { next(err); }
};

// ── Admin – Short Answer Cards ────────────────────────────────────────────────

export const getAllCards = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!(await canManageResource(req, req.params.id))) { forbidden(res); return; }
    const cards = await ShortAnswerCard.find({ resourceId: req.params.id }).sort({ phase: 1, order: 1 });
    res.json({ success: true, count: cards.length, data: cards });
  } catch (err) { next(err); }
};

export const addCard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!(await canManageResource(req, req.params.id))) { forbidden(res); return; }
    const body = { ...req.body, resourceId: req.params.id };
    if (body.phase !== 1 && body.phase !== 2) body.phase = 1;
    const card = await ShortAnswerCard.create(body);
    await refreshItemCount(req.params.id);
    res.status(201).json({ success: true, data: card });
  } catch (err) { next(err); }
};

export const updateCard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const existing = await ShortAnswerCard.findById(req.params.cid).select('resourceId');
    if (!existing) { res.status(404).json({ success: false, message: 'Card not found' }); return; }
    if (!(await canManageResource(req, existing.resourceId))) { forbidden(res); return; }
    const { resourceId: _ignored, ...update } = req.body ?? {};
    const card = await ShortAnswerCard.findByIdAndUpdate(req.params.cid, update, { new: true, runValidators: true });
    if (!card) { res.status(404).json({ success: false, message: 'Card not found' }); return; }
    res.json({ success: true, data: card });
  } catch (err) { next(err); }
};

export const deleteCard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const existing = await ShortAnswerCard.findById(req.params.cid).select('resourceId');
    if (existing && !(await canManageResource(req, existing.resourceId))) { forbidden(res); return; }
    const card = await ShortAnswerCard.findByIdAndDelete(req.params.cid);
    if (!card) { res.status(404).json({ success: false, message: 'Card not found' }); return; }
    await refreshItemCount(card.resourceId);
    res.json({ success: true, data: null });
  } catch (err) { next(err); }
};
