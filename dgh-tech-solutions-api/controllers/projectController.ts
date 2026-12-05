import { validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';
import Project from '../models/Project';
import { audit } from '../services/auditLog';

export const getPublishedProjects = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const projects = await Project.find({ isPublished: true })
      .sort({ sortOrder: 1, createdAt: -1 })
      .select('-__v');
    res.status(200).json({ success: true, count: projects.length, data: projects });
  } catch (error) { next(error); }
};

export const getFeaturedProjects = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const projects = await Project.find({ isPublished: true, isFeatured: true })
      .sort({ sortOrder: 1, createdAt: -1 })
      .select('-__v');
    res.status(200).json({ success: true, count: projects.length, data: projects });
  } catch (error) { next(error); }
};

export const getProjectById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const query = id.match(/^[0-9a-fA-F]{24}$/)
      ? { _id: id, isPublished: true }
      : { slug: id, isPublished: true };

    const project = await Project.findOne(query).select('-__v');
    if (!project) {
      res.status(404).json({ success: false, message: 'Project not found' });
      return;
    }
    res.status(200).json({ success: true, data: project });
  } catch (error) { next(error); }
};

export const getAllProjectsAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const projects = await Project.find().sort({ sortOrder: 1, createdAt: -1 }).select('-__v');
    res.status(200).json({ success: true, count: projects.length, data: projects });
  } catch (error) { next(error); }
};

export const createProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, errors: errors.array() });
      return;
    }
    const project = await Project.create(req.body);
    res.status(201).json({ success: true, data: project });
  } catch (error) { next(error); }
};

export const updateProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    ).select('-__v');
    if (!project) { res.status(404).json({ success: false, message: 'Project not found' }); return; }
    res.status(200).json({ success: true, data: project });
  } catch (error) { next(error); }
};

export const deleteProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) { res.status(404).json({ success: false, message: 'Project not found' }); return; }
    audit(req, 'project.delete', String(req.params.id), { title: project.title });
    res.status(200).json({ success: true, message: 'Project deleted successfully' });
  } catch (error) { next(error); }
};

export const togglePublish = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) { res.status(404).json({ success: false, message: 'Project not found' }); return; }
    project.isPublished = !project.isPublished;
    await project.save();
    res.status(200).json({
      success: true,
      data: project,
      message: `Project ${project.isPublished ? 'published' : 'unpublished'} successfully`,
    });
  } catch (error) { next(error); }
};
