import { Request, Response, NextFunction } from 'express';
import SiteContent from '../models/SiteContent';

export const getContentByKey = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const content = await SiteContent.findOne({ key: req.params.key });
    res.status(200).json({ success: true, data: content ? content.data : null });
  } catch (error) {
    next(error);
  }
};

export const getAllContent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const contents = await SiteContent.find().select('-__v');
    const contentMap: Record<string, any> = {};
    contents.forEach((c) => {
      contentMap[c.key] = c.data;
    });
    res.status(200).json({ success: true, data: contentMap });
  } catch (error) {
    next(error);
  }
};

export const upsertContent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { key } = req.params;
    const { data } = req.body;

    if (!data) {
      res.status(400).json({ success: false, message: 'Content data is required' });
      return;
    }

    const content = await SiteContent.findOneAndUpdate(
      { key },
      { key, data },
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({ success: true, data: content!.data });
  } catch (error) {
    next(error);
  }
};
