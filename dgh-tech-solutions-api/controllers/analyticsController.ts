import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import PageVisit from '../models/PageVisit';
import User from '../models/User';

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

// One visit per page per visitor per UTC day, de-duplicated here rather than in the browser, so the
// site stores nothing on visitors' devices for analytics. Kept in memory (no extra database read per
// page view on Atlas M0): it resets with the day, is capped in size, and a restart at worst lets a
// visitor count twice that day.
const MAX_SEEN_TODAY = 100_000;
let seenDay = '';
const seenToday = new Set<string>();
const firstVisitToday = (key: string): boolean => {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== seenDay || seenToday.size >= MAX_SEEN_TODAY) { seenToday.clear(); seenDay = day; }
  if (seenToday.has(key)) return false;
  seenToday.add(key);
  return true;
};

export const trackVisit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Older clients also send a sessionId; it is ignored and no longer stored.
    const { path, referrer } = req.body;

    if (!path || typeof path !== 'string') {
      res.status(400).json({ success: false, message: 'Path is required' });
      return;
    }

    const ua = req.headers['user-agent'] || '';

    if (isBot(ua)) {
      res.status(204).send();
      return;
    }

    const ip = req.ip || (req.connection as any)?.remoteAddress || '';
    const visitorHash = hashVisitor(ip, ua);
    // Page only: query strings can carry tokens (unsubscribe links, Stripe session ids).
    const cleanPath = (path.split(/[?#]/)[0] || '/').slice(0, 200);

    if (!firstVisitToday(`${visitorHash}|${cleanPath}`)) {
      res.status(200).json({ success: true, counted: false });
      return;
    }

    await PageVisit.create({
      path:        cleanPath,
      referrer:    typeof referrer === 'string' ? referrer.split(/[?#]/)[0].slice(0, 500) : '',
      deviceType:  detectDevice(ua),
      browser:     detectBrowser(ua),
      visitorHash,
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

// ── Learner sign-ups (admin dashboard) ──────────────────────────────────────────────────────────
// Counts learner accounts (User) by the day they signed up, in the admin's own time zone, so "this
// month" means their month. One aggregation groups every account by local day (a few thousand rows
// at most); the totals and periods are then summed here. The selected year's daily counts go back
// to the browser, which builds the month and week charts without another request.

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number): string => {
  const [y, m, d] = day.split('-').map(Number);
  return isoDay(new Date(Date.UTC(y, m - 1, d + n)));
};
const safeTimeZone = (raw: unknown): string => {
  if (typeof raw !== 'string' || raw.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(raw)) return 'UTC';
  try { new Intl.DateTimeFormat('en-US', { timeZone: raw }); return raw; } catch { return 'UTC'; }
};

async function signupsByDay(tz: string): Promise<Map<string, number>> {
  const rows: Array<{ _id: string | null; n: number }> = await User.aggregate([
    // Accounts created before timestamps existed fall back to their ObjectId's creation time.
    { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: { $ifNull: ['$createdAt', { $toDate: '$_id' }] }, timezone: tz } },
        n: { $sum: 1 },
    } },
  ]);
  return new Map(rows.filter(r => r._id).map(r => [r._id as string, r.n]));
}

export const getUserGrowth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let tz = safeTimeZone(req.query.tz);
    let days: Map<string, number>;
    try { days = await signupsByDay(tz); }
    catch { tz = 'UTC'; days = await signupsByDay(tz); }   // a zone name MongoDB doesn't know

    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).map(p => [p.type, p.value]));
    const today = `${parts.year}-${parts.month}-${parts.day}`;
    const [ty, tm] = today.split('-').map(Number);
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();          // 0 = Sunday
    const weekStart = addDays(today, -((weekday + 6) % 7));              // weeks start on Monday
    const monthStart = `${today.slice(0, 7)}-01`;
    const lastMonthStart = isoDay(new Date(Date.UTC(ty, tm - 2, 1)));
    const yearStart = `${ty}-01-01`;

    const sum = (from: string, to: string): number => {       // inclusive day range
      let s = 0;
      for (const [day, n] of days) if (day >= from && day <= to) s += n;
      return s;
    };
    let total = 0, firstDay = today;
    for (const [day, n] of days) { total += n; if (day < firstDay) firstDay = day; }
    const firstYear = Number(firstDay.slice(0, 4));

    const requested = Number(req.query.year);
    const year = Number.isInteger(requested) && requested >= firstYear && requested <= ty ? requested : ty;

    const yearDays: Record<string, number> = {};
    for (const [day, n] of days) if (day.startsWith(`${year}-`)) yearDays[day] = n;

    const subscribers = await User.countDocuments({ announcements: true });

    res.json({
      success: true,
      data: {
        timeZone: tz,
        subscribers,
        today,
        total,
        thisWeek:  sum(weekStart, today),
        lastWeek:  sum(addDays(weekStart, -7), addDays(weekStart, -1)),
        thisMonth: sum(monthStart, today),
        lastMonth: sum(lastMonthStart, addDays(monthStart, -1)),
        thisYear:  sum(yearStart, today),
        lastYear:  sum(`${ty - 1}-01-01`, `${ty - 1}-12-31`),
        firstYear,
        year,
        totalBeforeYear: sum('0000-01-01', `${year - 1}-12-31`),
        days: yearDays,
      },
    });
  } catch (error) {
    next(error);
  }
};
