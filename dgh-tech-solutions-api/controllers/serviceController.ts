import { validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';
import Service from '../models/Service';
import { audit } from '../services/auditLog';

export const getActiveServices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const services = await Service.find({ isPublished: true })
      .sort({ sortOrder: 1, createdAt: -1 })
      .select('-__v');
    res.status(200).json({ success: true, count: services.length, data: services });
  } catch (error) { next(error); }
};

export const getAllServicesAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const services = await Service.find().sort({ sortOrder: 1, createdAt: -1 }).select('-__v');
    res.status(200).json({ success: true, count: services.length, data: services });
  } catch (error) { next(error); }
};

export const createService = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, errors: errors.array() });
      return;
    }
    const service = await Service.create(req.body);
    res.status(201).json({ success: true, data: service });
  } catch (error) { next(error); }
};

export const updateService = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const service = await Service.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    ).select('-__v');
    if (!service) { res.status(404).json({ success: false, message: 'Service not found' }); return; }
    res.status(200).json({ success: true, data: service });
  } catch (error) { next(error); }
};

export const deleteService = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const service = await Service.findByIdAndDelete(req.params.id);
    if (!service) { res.status(404).json({ success: false, message: 'Service not found' }); return; }
    audit(req, 'service.delete', String(req.params.id), { title: service.title });
    res.status(200).json({ success: true, message: 'Service deleted successfully' });
  } catch (error) { next(error); }
};
