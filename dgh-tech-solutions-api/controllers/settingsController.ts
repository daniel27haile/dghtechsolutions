import { Request, Response, NextFunction } from 'express';
import SiteSettings from '../models/SiteSettings';
import { audit } from '../services/auditLog';

export const getSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let settings = await SiteSettings.findOne();
    if (!settings) {
      settings = await SiteSettings.create({});
    }
    res.status(200).json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};

export const updateSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const known = Object.keys((SiteSettings.schema as any).paths).map(p => p.split('.')[0]);
    const update: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(req.body ?? {})) {
      if (known.includes(k) && !['_id', '__v', 'createdAt', 'updatedAt'].includes(k)) update[k] = v;
    }
    const settings = await SiteSettings.findOneAndUpdate(
      {},
      { $set: update },
      { new: true, upsert: true, runValidators: true }
    );
    audit(req, 'settings.update', 'site', { fields: Object.keys(update) });
    res.status(200).json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};
