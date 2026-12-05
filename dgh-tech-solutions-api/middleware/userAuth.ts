import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import User from '../models/User';

export const protectUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let token: string | undefined;
  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    res.status(401).json({ success: false, message: 'Not authorized — please log in.' });
    return;
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { id: string; type: string };
    if (decoded.type !== 'user') {
      res.status(401).json({ success: false, message: 'Not authorized.' });
      return;
    }
    req.user = await User.findById(decoded.id).select('-password') || undefined;
    if (!req.user) {
      res.status(401).json({ success: false, message: 'User not found.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
};

export const optionalUserAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let token: string | undefined;
  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) { next(); return; }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { id: string; type: string };
    if (decoded.type === 'user') {
      req.user = await User.findById(decoded.id).select('-password') || undefined;
    }
  } catch { /* silently ignore */ }
  next();
};
