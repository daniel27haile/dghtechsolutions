import { Request, Response, NextFunction } from 'express';
import PayoutRequest from '../models/PayoutRequest';
import Order from '../models/Order';
import SiteSettings from '../models/SiteSettings';
import { isAdmin } from '../middleware/auth';
import { audit } from '../services/auditLog';

// ── Helper: compute available net balance for a publisher ─────────────────────
async function getPublisherBalance(publisherId: any) {
  const paidPayoutOrders = await PayoutRequest.find({
    publisherId, status: { $in: ['approved', 'paid'] },
  }).distinct('orderIds');

  const paidOrderSet = new Set(paidPayoutOrders.map((id: any) => id.toString()));

  const orders: any[] = await Order.find({
    'items.ownerId': publisherId,
    paymentStatus:   'PAID',
    _id: { $nin: [...paidOrderSet] },
  });

  let gross     = 0;
  let feeTotal  = 0;
  let net       = 0;
  const orderIds: any[] = [];

  for (const order of orders) {
    for (const item of order.items) {
      if (item.ownerId?.toString() !== publisherId.toString()) continue;
      gross    += item.priceAtPurchase - item.discountAtPurchase;
      feeTotal += item.platformFeeAmount;
      net      += item.publisherNetAmount;
    }
    orderIds.push(order._id);
  }

  return {
    gross:     +gross.toFixed(2),
    feeTotal:  +feeTotal.toFixed(2),
    net:       +net.toFixed(2),
    orderIds,
  };
}

// ── GET /api/payouts/balance — publisher sees their own balance ───────────────
export const getBalance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const publisherId = (isAdmin(req.admin) ? req.query.publisherId : req.admin!._id) as string | undefined;
    if (!publisherId) {
      res.status(400).json({ success: false, message: 'publisherId required.' }); return;
    }

    const balance  = await getPublisherBalance(publisherId);
    const settings: any = await SiteSettings.findOne({}).select('platformFeePercent payoutMinimumAmount payoutWaitingDays');

    const lastPayout: any = await PayoutRequest.findOne({
      publisherId, status: { $in: ['approved', 'paid'] },
    }).sort({ approvedAt: -1 });

    const waitingDays = settings?.payoutWaitingDays ?? 30;
    const minAmount   = settings?.payoutMinimumAmount ?? 20;

    let nextEligibleDate: Date | null = null;
    if (lastPayout?.approvedAt) {
      const next = new Date(lastPayout.approvedAt);
      next.setDate(next.getDate() + waitingDays);
      nextEligibleDate = next;
    }

    const today = new Date();
    const waitingPassed = !nextEligibleDate || today >= nextEligibleDate;

    res.json({
      success: true,
      data: {
        ...balance,
        platformFeePercent: settings?.platformFeePercent ?? 20,
        minimumAmount:      minAmount,
        waitingDays,
        lastPayoutDate:     lastPayout?.paidAt ?? lastPayout?.approvedAt ?? null,
        nextEligibleDate,
        isEligible:         balance.net >= minAmount && waitingPassed,
        ineligibleReason:
          balance.net === 0       ? 'No available balance.' :
          balance.net < minAmount ? `Minimum payout is $${minAmount.toFixed(2)}.` :
          !waitingPassed          ? `Next payout available on ${nextEligibleDate?.toLocaleDateString()}.` : null,
      },
    });
  } catch (err) { next(err); }
};

// ── POST /api/payouts/request — publisher requests a payout ──────────────────
export const requestPayout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const publisherId = req.admin!._id;
    // One open request at a time: a second one would claim the same orders and could be paid twice.
    if (await PayoutRequest.exists({ publisherId, status: 'pending' })) {
      res.status(409).json({ success: false, message: 'You already have a payout request awaiting review.' }); return;
    }

    const balance     = await getPublisherBalance(publisherId);
    const settings: any = await SiteSettings.findOne({}).select('payoutMinimumAmount payoutWaitingDays');
    const minAmount   = settings?.payoutMinimumAmount ?? 20;
    const waitingDays = settings?.payoutWaitingDays ?? 30;

    if (balance.net <= 0) {
      res.status(400).json({ success: false, message: 'No available balance.' }); return;
    }
    if (balance.net < minAmount) {
      res.status(400).json({ success: false, message: `Minimum payout is $${minAmount.toFixed(2)}.` }); return;
    }

    const lastPayout: any = await PayoutRequest.findOne({
      publisherId, status: { $in: ['approved', 'paid'] },
    }).sort({ approvedAt: -1 });

    if (lastPayout?.approvedAt) {
      const next = new Date(lastPayout.approvedAt);
      next.setDate(next.getDate() + waitingDays);
      if (new Date() < next) {
        res.status(400).json({
          success: false,
          message: `Next payout available on ${next.toLocaleDateString()}.`,
        }); return;
      }
    }

    const request = await PayoutRequest.create({
      publisherId,
      grossAmount:       balance.gross,
      platformFeeAmount: balance.feeTotal,
      netAmount:         balance.net,
      orderIds:          balance.orderIds,
    });

    res.status(201).json({ success: true, data: request });
  } catch (err) { next(err); }
};

// ── GET /api/payouts — admin: all; publisher: own ────────────────────────────
export const getPayouts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const filter = isAdmin(req.admin) ? {} : { publisherId: req.admin!._id };
    const payouts = await PayoutRequest.find(filter)
      .populate('publisherId', 'fullName email publisherName')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: payouts.length, data: payouts });
  } catch (err) { next(err); }
};

// ── PUT /api/payouts/:id/approve — admin only ─────────────────────────────────
export const approvePayout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const payout: any = await PayoutRequest.findById(req.params.id);
    if (!payout) { res.status(404).json({ success: false, message: 'Payout request not found.' }); return; }
    if (payout.status !== 'pending') {
      res.status(400).json({ success: false, message: 'Only pending requests can be approved.' }); return;
    }
    // Guard against paying the same orders twice (e.g. requests created before the one-open-request rule).
    const overlap = await PayoutRequest.exists({
      _id: { $ne: payout._id }, status: { $in: ['approved', 'paid'] }, orderIds: { $in: payout.orderIds },
    });
    if (overlap) {
      res.status(409).json({ success: false, message: 'Some orders in this request are already covered by another approved payout. Reject it and ask the publisher to request again.' }); return;
    }
    payout.status     = 'approved';
    payout.approvedAt = new Date();
    await payout.save();
    audit(req, 'payout.approve', String(payout._id), { netAmount: payout.netAmount });
    res.json({ success: true, data: payout });
  } catch (err) { next(err); }
};

// ── PUT /api/payouts/:id/reject — admin only ──────────────────────────────────
export const rejectPayout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const payout: any = await PayoutRequest.findById(req.params.id);
    if (!payout) { res.status(404).json({ success: false, message: 'Payout request not found.' }); return; }
    if (!['pending', 'approved'].includes(payout.status)) {
      res.status(400).json({ success: false, message: 'Cannot reject this request.' }); return;
    }
    payout.status         = 'rejected';
    payout.rejectedAt     = new Date();
    payout.rejectedReason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    await payout.save();
    audit(req, 'payout.reject', String(payout._id));
    res.json({ success: true, data: payout });
  } catch (err) { next(err); }
};

// ── PUT /api/payouts/:id/mark-paid — admin only ───────────────────────────────
export const markPaid = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const payout: any = await PayoutRequest.findById(req.params.id);
    if (!payout) { res.status(404).json({ success: false, message: 'Payout request not found.' }); return; }
    if (payout.status !== 'approved') {
      res.status(400).json({ success: false, message: 'Only approved requests can be marked as paid.' }); return;
    }
    payout.status = 'paid';
    payout.paidAt = new Date();
    await payout.save();
    audit(req, 'payout.paid', String(payout._id), { netAmount: payout.netAmount });
    res.json({ success: true, data: payout });
  } catch (err) { next(err); }
};
