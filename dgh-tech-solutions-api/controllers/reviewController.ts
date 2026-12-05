import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Review from '../models/Review';
import Resource from '../models/Resource';
import PurchaseAccess from '../models/PurchaseAccess';

async function syncResourceStats(resourceId: any): Promise<void> {
  const [stats] = await Review.aggregate([
    { $match: { resourceId: new mongoose.Types.ObjectId(resourceId.toString()) } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Resource.findByIdAndUpdate(resourceId, {
    averageRating: stats ? Math.round(stats.avg * 10) / 10 : 0,
    reviewCount:   stats ? stats.count : 0,
  });
}

export const getReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const reviews = await Review.find({ resourceId: req.params.resourceId })
      .populate('userId', 'name')
      .sort({ createdAt: -1 });

    const data = reviews.map((r: any) => ({
      _id:       r._id,
      userId:    r.userId?._id,
      userName:  r.userId?.name ?? 'Anonymous',
      rating:    r.rating,
      comment:   r.comment,
      createdAt: r.createdAt,
    }));

    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
};

export const getReviewSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const resource = await Resource.findById(req.params.resourceId).select('averageRating reviewCount');
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found.' }); return; }
    res.json({ success: true, data: { averageRating: resource.averageRating, count: resource.reviewCount } });
  } catch (err) { next(err); }
};

export const getMyReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const review = await Review.findOne({ userId: req.user!._id, resourceId: req.params.resourceId });
    res.json({ success: true, data: review ?? null });
  } catch (err) { next(err); }
};

export const createReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resourceId } = req.params;
    const userId = req.user!._id;
    const { rating, comment } = req.body;

    const r = Number(rating);
    if (!r || r < 1 || r > 5) {
      res.status(400).json({ success: false, message: 'Rating must be between 1 and 5.' });
      return;
    }

    const resource = await Resource.findById(resourceId);
    if (!resource) { res.status(404).json({ success: false, message: 'Resource not found.' }); return; }

    if (resource.isPaid) {
      const purchase = await PurchaseAccess.findOne({ userId, resourceId, status: 'PAID' });
      if (!purchase) {
        res.status(403).json({ success: false, message: 'You must purchase this resource before reviewing it.' });
        return;
      }
    }

    let review;
    try {
      review = await Review.create({ userId, resourceId, rating: r, comment: (comment ?? '').trim() });
    } catch (err: any) {
      if (err.code === 11000) {
        res.status(409).json({ success: false, message: 'You have already reviewed this resource.' });
        return;
      }
      throw err;
    }

    await syncResourceStats(resourceId);

    res.status(201).json({ success: true, data: review });
  } catch (err) { next(err); }
};

export const getAdminReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const reviews = await Review.find({ resourceId: req.params.resourceId })
      .populate('userId', 'name email')
      .sort({ createdAt: -1 });

    const data = reviews.map((r: any) => ({
      _id:       r._id,
      userId:    r.userId?._id,
      userName:  r.userId?.name  ?? 'Deleted user',
      userEmail: r.userId?.email ?? '',
      rating:    r.rating,
      comment:   r.comment,
      createdAt: r.createdAt,
    }));

    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
};
