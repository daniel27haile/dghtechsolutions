import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import User, { IUserDocument } from '../models/User';

const signToken = (id: any): string =>
  jwt.sign({ id, type: 'user' }, process.env.JWT_SECRET as string, {
    expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as any,
  });

const sanitizedUser = (user: IUserDocument) => ({ _id: user._id, name: user.name, email: user.email });

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, email, password } = req.body;
    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string' || !name || !email || !password) {
      res.status(400).json({ success: false, message: 'Name, email, and password are required.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      return;
    }
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      return;
    }
    const user  = await User.create({ name, email, password });
    const token = signToken(user._id);
    res.status(201).json({ success: true, token, data: sanitizedUser(user) });
  } catch (err) { next(err); }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      res.status(400).json({ success: false, message: 'Email and password are required.' });
      return;
    }
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }
    const token = signToken(user._id);
    res.json({ success: true, token, data: sanitizedUser(user) });
  } catch (err) { next(err); }
};

export const getMe = async (req: Request, res: Response): Promise<void> => {
  res.json({ success: true, data: sanitizedUser(req.user as IUserDocument) });
};

export const updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ success: false, message: 'Name is required.' });
      return;
    }
    const user = req.user as IUserDocument;
    user.name = name.trim();
    await user.save();
    res.json({ success: true, data: sanitizedUser(user) });
  } catch (err) { next(err); }
};

export const changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ success: false, message: 'Current and new password are required.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      return;
    }
    const user = await User.findById((req.user as IUserDocument)._id).select('+password');
    if (!user || !(await user.matchPassword(currentPassword))) {
      res.status(401).json({ success: false, message: 'Current password is incorrect.' });
      return;
    }
    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) { next(err); }
};
