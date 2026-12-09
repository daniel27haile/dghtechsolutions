import { Request, Response, NextFunction } from 'express';
import AdminUser from '../models/AdminUser';
import Resource from '../models/Resource';
import Order from '../models/Order';
import { audit } from '../services/auditLog';

// ── GET /api/publishers — admin only (active and deactivated, so they can be reactivated)
export const getPublishers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const publishers = await AdminUser.find({ role: 'publisher' })
      .select('-password')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: publishers.length, data: publishers });
  } catch (err) { next(err); }
};

// ── POST /api/publishers — admin creates a publisher account ──────────────────
export const createPublisher = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { username, email, password, fullName, publisherName, bio } = req.body;

    if (!username || !email || !password || !fullName) {
      res.status(400).json({ success: false, message: 'username, email, password and fullName are required.' }); return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' }); return;
    }

    const publisher: any = await AdminUser.create({
      username, email, password, fullName,
      publisherName: publisherName ?? fullName,
      bio:           bio ?? '',
      role:          'publisher',
      ...(['publisher', 'dgh', 'split'].includes(req.body.affiliateCommissionPayer) ? { affiliateCommissionPayer: req.body.affiliateCommissionPayer } : {}),
    });

    const safe = publisher.toObject();
    delete safe.password;
    res.status(201).json({ success: true, data: safe });
  } catch (err: any) {
    if (err.code === 11000) {
      res.status(409).json({ success: false, message: 'Username or email already in use.' }); return;
    }
    next(err);
  }
};

// ── PUT /api/publishers/:id — admin updates publisher ────────────────────────
export const updatePublisher = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const publisher: any = await AdminUser.findOne({ _id: req.params.id, role: 'publisher' });
    if (!publisher) { res.status(404).json({ success: false, message: 'Publisher not found.' }); return; }

    if (req.body.password !== undefined && req.body.password !== '' &&
        (typeof req.body.password !== 'string' || req.body.password.length < 8)) {
      res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' }); return;
    }
    const allowed = ['fullName', 'publisherName', 'bio'];
    allowed.forEach(f => { if (typeof req.body[f] === 'string') publisher[f] = req.body[f]; });
    if (typeof req.body.isActive === 'boolean') publisher.isActive = req.body.isActive;
    if (req.body.affiliateCommissionPayer !== undefined) {
      if (!['publisher', 'dgh', 'split'].includes(req.body.affiliateCommissionPayer)) {
        res.status(400).json({ success: false, message: 'Commission payer must be publisher, dgh or split.' }); return;
      }
      publisher.affiliateCommissionPayer = req.body.affiliateCommissionPayer; // applies to sales from now on
    }
    if (req.body.password) publisher.password = req.body.password; // triggers bcrypt pre-save
    await publisher.save();
    audit(req, 'publisher.update', String(publisher._id), { isActive: publisher.isActive, passwordChanged: !!req.body.password });

    const safe = publisher.toObject();
    delete safe.password;
    res.json({ success: true, data: safe });
  } catch (err) { next(err); }
};

// ── DELETE /api/publishers/:id — admin deactivates publisher ─────────────────
export const deactivatePublisher = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const publisher = await AdminUser.findOneAndUpdate(
      { _id: req.params.id, role: 'publisher' },
      { isActive: false },
      { new: true }
    ).select('-password');
    if (!publisher) { res.status(404).json({ success: false, message: 'Publisher not found.' }); return; }
    audit(req, 'publisher.deactivate', String(publisher._id));
    res.json({ success: true, data: publisher });
  } catch (err) { next(err); }
};

// ── GET /api/publishers/me/stats — publisher sees own resource stats ───────────
export const getMyStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const publisherId = req.admin!._id;

    const [resourceCount, orders]: [number, any[]] = await Promise.all([
      Resource.countDocuments({ ownerId: publisherId, isPublished: true }),
      Order.find({ 'items.ownerId': publisherId, paymentStatus: 'PAID' }),
    ]);

    let grossRevenue = 0;
    let platformFees = 0;
    let netRevenue   = 0;
    let salesCount   = 0;

    for (const order of orders) {
      for (const item of order.items) {
        if (item.ownerId?.toString() !== publisherId.toString()) continue;
        grossRevenue += item.priceAtPurchase - item.discountAtPurchase;
        platformFees += item.platformFeeAmount;
        netRevenue   += item.publisherNetAmount;
        salesCount++;
      }
    }

    res.json({
      success: true,
      data: {
        resourceCount,
        salesCount,
        grossRevenue: +grossRevenue.toFixed(2),
        platformFees: +platformFees.toFixed(2),
        netRevenue:   +netRevenue.toFixed(2),
      },
    });
  } catch (err) { next(err); }
};

// ── GET /api/publishers/me/sales — publisher sees who purchased their resources
export const getMySales = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const publisherId = req.admin!._id;
    const orders: any[] = await Order.find({ 'items.ownerId': publisherId, paymentStatus: 'PAID' })
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(100);

    const sales = orders.flatMap((o: any) =>
      o.items
        .filter((i: any) => i.ownerId?.toString() === publisherId.toString())
        .map((i: any) => ({
          orderId:           o._id,
          buyer:             o.userId,
          resourceId:        i.resourceId,
          resourceTitle:     i.title,
          priceAtPurchase:   i.priceAtPurchase,
          platformFeeAmount: i.platformFeeAmount,
          publisherNet:      i.publisherNetAmount,
          paidAt:            o.paidAt ?? o.createdAt,
        }))
    );

    res.json({ success: true, count: sales.length, data: sales });
  } catch (err) { next(err); }
};
