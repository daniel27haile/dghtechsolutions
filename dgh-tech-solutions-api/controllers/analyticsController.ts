import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import PageVisit from '../models/PageVisit';

const detectDevice = (ua = ''): 'mobile' | 'tablet' | 'desktop' | 'unknown' => {
  const u = ua.toLowerCase();
  if (/mobile|android|iphone|ipod|blackberry|windows phone/.test(u)) return 'mobile';
  if (/ipad|tablet/.test(u)) return 'tablet';
  if (ua) return 'desktop';
  return 'unknown';
};

const detectBrowser = (ua = ''): string => {
  if (/edg\//i.test(ua))                             return 'Edge';
  if (/chrome/i.test(ua) && !/chromium/i.test(ua))  return 'Chrome';
  if (/firefox/i.test(ua))                           return 'Firefox';
  if (/safari/i.test(ua) && !/chrome/i.test(ua))    return 'Safari';
  if (/opera|opr/i.test(ua))                         return 'Opera';
  return 'Other';
};

const isBot = (ua = ''): boolean =>
  /bot|crawler|spider|slurp|googlebot|bingbot|yandexbot|baiduspider|duckduck|facebookexternalhit|twitterbot|linkedinbot|whatsapp|semrushbot|ahrefsbot|mj12bot|dotbot|ia_archiver|archive\.org/i.test(ua);

const hashVisitor = (ip: string, ua: string): string =>
  crypto.createHash('sha256').update(`${ip}:${ua}`).digest('hex').slice(0, 24);

const buildDailyArray = (countMap: Map<string, number>, days = 7): Array<{ date: string; count: number }> => {
  const result = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    result.push({ date: dateStr, count: countMap.get(dateStr) ?? 0 });
  }
  return result;
};

export const trackVisit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { path, referrer, sessionId } = req.body;

    if (!path) {
      res.status(400).json({ success: false, message: 'Path is required' });
      return;
    }

    const ua = req.headers['user-agent'] || '';

    if (isBot(ua)) {
      res.status(204).send();
      return;
    }

    const ip = req.ip || (req.connection as any)?.remoteAddress || '';

    await PageVisit.create({
      path:        path.slice(0, 200),
      referrer:    (referrer || '').slice(0, 500),
      userAgent:   ua.slice(0, 500),
      deviceType:  detectDevice(ua),
      browser:     detectBrowser(ua),
      visitorHash: hashVisitor(ip, ua),
      sessionId:   sessionId ? String(sessionId).slice(0, 64) : '',
      timestamp:   new Date(),
    });

    res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
};

export const getSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const now = new Date();

    // All boundaries are UTC so the counters agree with the daily chart, which
    // groups by UTC date ($dateToString defaults to UTC). Weeks start on Monday.
    const utcMidnight = (offsetDays = 0): Date =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays));

    const startOfWeek   = utcMidnight(-((now.getUTCDay() + 6) % 7));
    const startOfMonth  = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const startOfYear   = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const sevenDaysAgo  = utcMidnight(-6);
    const thirtyDaysAgo = utcMidnight(-30);

    const [total, weekly, monthly, yearly, dailyRaw, topPages, devices, recent] =
      await Promise.all([
        PageVisit.countDocuments({}),
        PageVisit.countDocuments({ timestamp: { $gte: startOfWeek } }),
        PageVisit.countDocuments({ timestamp: { $gte: startOfMonth } }),
        PageVisit.countDocuments({ timestamp: { $gte: startOfYear } }),
        PageVisit.aggregate([
          { $match: { timestamp: { $gte: sevenDaysAgo } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } }, count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
          { $project: { date: '$_id', count: 1, _id: 0 } },
        ]),
        PageVisit.aggregate([
          { $match: { timestamp: { $gte: thirtyDaysAgo } } },
          { $group: { _id: '$path', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 20 },
          { $project: { path: '$_id', count: 1, _id: 0 } },
        ]),
        PageVisit.aggregate([
          { $match: { timestamp: { $gte: thirtyDaysAgo } } },
          { $group: { _id: '$deviceType', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $project: { device: '$_id', count: 1, _id: 0 } },
        ]),
        PageVisit.find()
          .sort({ timestamp: -1 })
          .limit(10)
          .select('path referrer deviceType browser timestamp')
          .lean(),
      ]);

    const dailyCountMap = new Map<string, number>(dailyRaw.map((d: any) => [d.date, d.count]));
    const daily = buildDailyArray(dailyCountMap, 7);

    res.status(200).json({
      success: true,
      data: { total, weekly, monthly, yearly, daily, topPages, devices, recent },
    });
  } catch (error) {
    next(error);
  }
};
