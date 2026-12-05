import { Request, Response, NextFunction } from 'express';
import { PipelineStage } from 'mongoose';
import JobApplication from '../models/JobApplication';
import UserTask from '../models/UserTask';
import { IUserDocument } from '../models/User';

const ownerId = (req: Request) => (req.user as IUserDocument)._id;

type InsightPeriod = 'week' | 'month' | 'year' | 'all';

function periodStart(period: InsightPeriod): Date | null {
  const now = new Date();
  switch (period) {
    case 'week': {
      const d = new Date(now);
      d.setDate(d.getDate() - 7);
      return d;
    }
    case 'month': return new Date(now.getFullYear(), now.getMonth(), 1);
    case 'year':  return new Date(now.getFullYear(), 0, 1);
    default:      return null;
  }
}

export const getInsights = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = ownerId(req);
    const period = ((req.query.period as string) || 'all') as InsightPeriod;
    const start  = periodStart(period);

    // 1. Applications submitted — filter by applicationDate when period is set
    const appFilter: Record<string, unknown> = { userId };
    if (start) appFilter['applicationDate'] = { $gte: start };
    const applicationsSubmitted = await JobApplication.countDocuments(appFilter);

    // 2. Interviews completed — count interview rounds by round date
    const interviewPipeline: PipelineStage[] = [
      { $match: { userId } },
      { $unwind: '$interviewRounds' },
      // Interviews that happened: logged as completed, or older rounds (no status) dated in the past.
      { $match: { $or: [
        { 'interviewRounds.status': 'completed' },
        { 'interviewRounds.status': { $exists: false }, 'interviewRounds.date': { $lt: new Date() } },
      ] } } as PipelineStage,
      ...(start ? [{ $match: { 'interviewRounds.date': { $gte: start } } } as PipelineStage] : []),
      { $count: 'total' },
    ];
    const interviewAgg = await JobApplication.aggregate(interviewPipeline);

    // 3. Follow-ups sent — count follow-up entries by follow-up date
    const followUpPipeline: PipelineStage[] = [
      { $match: { userId } },
      { $unwind: '$followUps' },
      ...(start ? [{ $match: { 'followUps.date': { $gte: start } } } as PipelineStage] : []),
      { $count: 'total' },
    ];
    const followUpAgg = await JobApplication.aggregate(followUpPipeline);

    // 4. Tasks completed — filter by completedAt when period is set
    const taskFilter: Record<string, unknown> = { userId, completed: true };
    if (start) taskFilter['completedAt'] = { $gte: start };
    const tasksCompleted = await UserTask.countDocuments(taskFilter);

    res.json({
      success: true,
      data: {
        period,
        applicationsSubmitted,
        interviewsCompleted: interviewAgg[0]?.total ?? 0,
        followUpsSent:       followUpAgg[0]?.total ?? 0,
        tasksCompleted,
      },
    });
  } catch (err) { next(err); }
};
