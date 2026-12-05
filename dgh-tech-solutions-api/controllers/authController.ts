import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';
import AdminUser from '../models/AdminUser';

const signToken = (id: any): string =>
  jwt.sign({ id, type: 'admin' }, process.env.JWT_SECRET as string, {
    expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as any,
  });

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, errors: errors.array() });
      return;
    }

    const { email, username, password } = req.body;
    const rawId = email || username || '';
    if (typeof rawId !== 'string' || typeof password !== 'string' || !rawId || !password) {
      res.status(400).json({ success: false, message: 'Email and password are required' });
      return;
    }
    const identifier = rawId.toLowerCase();

    const admin = await AdminUser.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select('+password');

    if (!admin || !(await admin.comparePassword(password))) {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
      return;
    }

    if (!admin.isActive) {
      res.status(401).json({ success: false, message: 'Account is deactivated' });
      return;
    }

    admin.lastLogin = new Date();
    await admin.save({ validateBeforeSave: false });

    const token = signToken(admin._id);

    res.status(200).json({
      success: true,
      token,
      admin: {
        id: admin._id,
        username: admin.username,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json({ success: true, admin: req.admin });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== 'string' || !currentPassword) {
      res.status(400).json({ success: false, message: 'Current password is required' });
      return;
    }

    const admin = await AdminUser.findById(req.admin!._id).select('+password');
    if (!admin || !(await admin.comparePassword(currentPassword))) {
      res.status(401).json({ success: false, message: 'Current password is incorrect' });
      return;
    }

    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
      return;
    }

    admin.password = newPassword;
    await admin.save();

    res.status(200).json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { displayName } = req.body;
    if (!displayName || !String(displayName).trim()) {
      res.status(400).json({ success: false, message: 'Display name is required' });
      return;
    }
    const admin = await AdminUser.findByIdAndUpdate(
      req.admin!._id,
      { fullName: String(displayName).trim() },
      { new: true, runValidators: true }
    );
    res.json({
      success: true,
      admin: {
        id: admin!._id,
        username: admin!.username,
        email: admin!.email,
        fullName: admin!.fullName,
        role: admin!.role,
      },
    });
  } catch (err) {
    next(err);
  }
};
