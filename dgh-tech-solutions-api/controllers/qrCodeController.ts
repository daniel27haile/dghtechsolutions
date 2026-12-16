import { validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';
import QrCode from '../models/QrCode';
import QrScan from '../models/QrScan';

// ── URL safety validation ─────────────────────────────────────────────────────
const BLOCKED_PROTOCOLS = ['javascript:', 'data:', 'file:', 'vbscript:', 'about:'];

function isSafeUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const lower = url.trim().toLowerCase();
  for (const proto of BLOCKED_PROTOCOLS) {
    if (lower.startsWith(proto)) return false;
  }
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// ── Admin CRUD ────────────────────────────────────────────────────────────────

export const listQrCodes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const qrCodes = await QrCode.find().sort({ createdAt: -1 });
    res.json({ success: true, count: qrCodes.length, data: qrCodes });
  } catch (err) { next(err); }
};

export const getQrCode = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const qrCode = await QrCode.findById(req.params.id);
    if (!qrCode) { res.status(404).json({ success: false, message: 'QR code not found' }); return; }
    res.json({ success: true, data: qrCode });
  } catch (err) { next(err); }
};

export const createQrCode = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, message: errors.array()[0].msg }); return;
  }

  const { name, slug, destinationUrl, isActive, notes } = req.body;

  if (!isSafeUrl(destinationUrl)) {
    res.status(400).json({ success: false, message: 'Destination URL is not allowed.' }); return;
  }

  try {
    const existing = await QrCode.findOne({ slug });
    if (existing) {
      res.status(409).json({ success: false, message: `Slug "${slug}" is already in use.` }); return;
    }

    const qrCode = await QrCode.create({ name, slug, destinationUrl, isActive, notes });
    res.status(201).json({ success: true, data: qrCode });
  } catch (err: any) {
    if (err.code === 11000) {
      res.status(409).json({ success: false, message: 'Slug already exists.' }); return;
    }
    next(err);
  }
};

export const updateQrCode = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, message: errors.array()[0].msg }); return;
  }

  const { name, slug, destinationUrl, isActive, notes } = req.body;

  if (destinationUrl !== undefined && !isSafeUrl(destinationUrl)) {
    res.status(400).json({ success: false, message: 'Destination URL is not allowed.' }); return;
  }

  try {
    if (slug) {
      const conflict = await QrCode.findOne({ slug, _id: { $ne: req.params.id } });
      if (conflict) {
        res.status(409).json({ success: false, message: `Slug "${slug}" is already in use.` }); return;
      }
    }

    const qrCode = await QrCode.findByIdAndUpdate(
      req.params.id,
      { name, slug, destinationUrl, isActive, notes },
      { new: true, runValidators: true }
    );

    if (!qrCode) { res.status(404).json({ success: false, message: 'QR code not found' }); return; }

    res.json({ success: true, data: qrCode });
  } catch (err: any) {
    if (err.code === 11000) {
      res.status(409).json({ success: false, message: 'Slug already exists.' }); return;
    }
    next(err);
  }
};

export const deleteQrCode = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const qrCode = await QrCode.findByIdAndDelete(req.params.id);
    if (!qrCode) { res.status(404).json({ success: false, message: 'QR code not found' }); return; }

    await QrScan.deleteMany({ qrCodeId: req.params.id });

    res.json({ success: true, message: 'QR code deleted' });
  } catch (err) { next(err); }
};

// ── Analytics ─────────────────────────────────────────────────────────────────

export const getAnalytics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const qrCode: any = await QrCode.findById(req.params.id);
    if (!qrCode) { res.status(404).json({ success: false, message: 'QR code not found' }); return; }

    const since = new Date();
    since.setDate(since.getDate() - 30);

    const daily = await QrScan.aggregate([
      { $match: { qrCodeId: qrCode._id, createdAt: { $gte: since } } },
      {
        $group: {
          _id:   { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    res.json({
      success: true,
      data: {
        qrCode,
        daily,
        totalScans:    qrCode.scanCount,
        lastScannedAt: qrCode.lastScannedAt,
      },
    });
  } catch (err) { next(err); }
};

// ── Public redirect ───────────────────────────────────────────────────────────

export const redirect = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const qrCode: any = await QrCode.findOneAndUpdate(
      { slug: req.params.slug, isActive: true },
      { $inc: { scanCount: 1 }, $set: { lastScannedAt: new Date() } },
      { new: false }
    );

    if (!qrCode) {
      res.status(404).send('QR code not found or inactive.'); return;
    }

    // Only what the scan statistics use (time and code). The visitor's IP address and browser string
    // were stored here before but never read; not keeping them is what the privacy policy promises.
    QrScan.create({
      qrCodeId:  qrCode._id,
      referrer:  req.get('referrer')?.slice(0, 500)  || '',
    }).catch(() => { /* ignore scan recording errors */ });

    res.redirect(302, qrCode.destinationUrl);
  } catch (err) { next(err); }
};
