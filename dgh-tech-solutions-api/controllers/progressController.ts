import { Request, Response, NextFunction } from 'express';
import CourseProgress from '../models/CourseProgress';
import Resource from '../models/Resource';
import PurchaseAccess from '../models/PurchaseAccess';
import McqQuestion from '../models/McqQuestion';
import ShortAnswerCard from '../models/ShortAnswerCard';

export const getProgress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const progress = await CourseProgress.findOne({ userId: req.user!._id, resourceId: req.params.resourceId });
    res.json({ success: true, data: progress ?? null });
  } catch (err) { next(err); }
};

export const updateProgress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const userId = req.user!._id;

    const resource = await Resource.findById(resourceId);
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found.' }); return; }

    if (resource.type === 'BUNDLE') {
      res.status(400).json({ success: false, message: 'Progress tracking is not available for bundles.' });
      return;
    }

    if (resource.isPaid) {
      const purchase = await PurchaseAccess.findOne({ userId, resourceId, status: 'PAID' });
      if (!purchase) {
        res.status(403).json({ success: false, message: 'Purchase required to track progress.' });
        return;
      }
    }

    const { completedItemIds, currentItemId, progressPercentage, status } = req.body;
    const now = new Date();

    let computedPct = 0;
    let deduplicatedIds: string[] = [];

    if (resource.type === 'MULTIPLE_CHOICE') {
      if (Array.isArray(completedItemIds)) {
        const total = await McqQuestion.countDocuments({ resourceId });
        deduplicatedIds = [...new Set(completedItemIds.map((id: any) => String(id)).filter(Boolean))];
        computedPct = total > 0 ? Math.round((deduplicatedIds.length / total) * 100) : 0;
      }
    } else if (resource.type === 'SHORT_ANSWER') {
      if (Array.isArray(completedItemIds)) {
        const total = await ShortAnswerCard.countDocuments({ resourceId });
        deduplicatedIds = [...new Set(completedItemIds.map((id: any) => String(id)).filter(Boolean))];
        computedPct = total > 0 ? Math.round((deduplicatedIds.length / total) * 100) : 0;
      }
    } else if (resource.type === 'PDF') {
      computedPct = Math.min(100, Math.max(0, Math.round(Number(progressPercentage) || 0)));
    }

    computedPct = Math.min(100, Math.max(0, computedPct));

    let computedStatus: string;
    if (computedPct >= 100) {
      computedStatus = 'completed';
    } else if (computedPct > 0) {
      computedStatus = 'in_progress';
    } else {
      computedStatus = ['not_started', 'in_progress'].includes(status) ? status : 'in_progress';
    }

    const setFields: any = {
      lastAccessedAt:     now,
      progressPercentage: computedPct,
      status:             computedStatus,
    };

    if (resource.type !== 'PDF') {
      setFields.completedItemIds = deduplicatedIds;
    }

    if (currentItemId !== undefined) {
      setFields.currentItemId = currentItemId;
    }

    if (computedStatus === 'completed') {
      setFields.completedAt = now;
    }

    const progress = await CourseProgress.findOneAndUpdate(
      { userId, resourceId },
      { $set: setFields, $setOnInsert: { startedAt: now } },
      { upsert: true, new: true, runValidators: true }
    );

    res.json({ success: true, data: progress });
  } catch (err) { next(err); }
};

export const resetProgress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const userId = req.user!._id;

    const progress = await CourseProgress.findOneAndUpdate(
      { userId, resourceId },
      {
        $set: {
          completedItemIds:   [],
          currentItemId:      null,
          progressPercentage: 0,
          status:             'not_started',
          startedAt:          null,
          completedAt:        null,
          lastAccessedAt:     new Date(),
        },
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: progress });
  } catch (err) { next(err); }
};

export const getAllProgress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search, resourceId, status } = req.query;

    const filter: any = {};
    if (resourceId) filter.resourceId = resourceId;
    if (status && ['not_started', 'in_progress', 'completed'].includes(status as string)) {
      filter.status = status;
    }

    let records: any[] = await CourseProgress.find(filter)
      .populate('userId',     'name email')
      .populate('resourceId', 'title type')
      .sort({ lastAccessedAt: -1 });

    if (search) {
      const s = (search as string).toLowerCase();
      records = records.filter((p) =>
        (p.userId?.name     ?? '').toLowerCase().includes(s) ||
        (p.userId?.email    ?? '').toLowerCase().includes(s) ||
        (p.resourceId?.title ?? '').toLowerCase().includes(s)
      );
    }

    const data = records.map((p) => ({
      _id:                p._id,
      userId:             p.userId?._id,
      userName:           p.userId?.name  ?? 'Deleted user',
      userEmail:          p.userId?.email ?? '',
      resourceId:         p.resourceId?._id,
      resourceTitle:      p.resourceId?.title ?? 'Deleted resource',
      resourceType:       p.resourceId?.type  ?? '',
      progressPercentage: p.progressPercentage,
      status:             p.status,
      completedItemCount: p.completedItemIds?.length ?? 0,
      startedAt:          p.startedAt,
      lastAccessedAt:     p.lastAccessedAt,
      completedAt:        p.completedAt,
    }));

    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
};

export const getProgressForResource = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const records: any[] = await CourseProgress.find({ resourceId: req.params.resourceId })
      .populate('userId', 'name email')
      .sort({ lastAccessedAt: -1 });

    const data = records.map((p) => ({
      _id:                p._id,
      userId:             p.userId?._id,
      userName:           p.userId?.name  ?? 'Deleted user',
      userEmail:          p.userId?.email ?? '',
      progressPercentage: p.progressPercentage,
      status:             p.status,
      completedItemCount: p.completedItemIds?.length ?? 0,
      startedAt:          p.startedAt,
      lastAccessedAt:     p.lastAccessedAt,
      completedAt:        p.completedAt,
    }));

    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
};
