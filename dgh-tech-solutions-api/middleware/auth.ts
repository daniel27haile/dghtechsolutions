import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import AdminUser from '../models/AdminUser';

export const protect = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let token: string | undefined;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    res.status(401).json({ success: false, message: 'Not authorized — no token provided' });
    return;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { id: string; type?: string };
    if (decoded.type === 'user') {
      res.status(401).json({ success: false, message: 'Not authorized — admin session required' });
      return;
    }
    const admin = await AdminUser.findById(decoded.id).select('-password');

    if (!admin || !admin.isActive) {
      res.status(401).json({ success: false, message: 'Not authorized — account inactive or not found' });
      return;
    }

    req.admin = admin;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Not authorized — invalid token' });
  }
};

export const restrictTo = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!roles.includes(req.admin!.role)) {
      res.status(403).json({ success: false, message: 'Forbidden — insufficient permissions' });
      return;
    }
    next();
  };
};

export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (!['admin', 'superadmin'].includes(req.admin!.role)) {
    res.status(403).json({ success: false, message: 'Admin access required' });
    return;
  }
  next();
};

export const requireAdminOrPublisher = (req: Request, res: Response, next: NextFunction): void => {
  if (!['admin', 'superadmin', 'publisher'].includes(req.admin!.role)) {
    res.status(403).json({ success: false, message: 'Insufficient permissions' });
    return;
  }
  next();
};

/** Affiliates only see their own dashboard data. */
export const requireAffiliate = (req: Request, res: Response, next: NextFunction): void => {
  if (req.admin!.role !== 'affiliate') {
    res.status(403).json({ success: false, message: 'Affiliate access required' });
    return;
  }
  next();
};

export const isAdmin = (admin: any): boolean =>
  ['admin', 'superadmin'].includes(admin?.role);
