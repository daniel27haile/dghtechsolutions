import mongoose, { Schema, Document, Types } from 'mongoose';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface IStudySubtask {
  _id?: Types.ObjectId;
  title: string;
  completed: boolean;
  estimateHours?: number;
}

export interface IStudyTask {
  _id?: Types.ObjectId;
  title: string;
  details?: string;
  dueDate?: Date;
  priority: TaskPriority;
  estimateHours?: number;
  completed: boolean;
  subtasks: Types.DocumentArray<IStudySubtask & Document>;
}

export interface IStudyTopic {
  _id?: Types.ObjectId;
  title: string;
  description?: string;
  progressPct: number;
  tasks: Types.DocumentArray<IStudyTask & Document>;
}

export interface IStudyTrackDocument extends Document {
  userId: Types.ObjectId;
  name: string;
  description?: string;
  isActive: boolean;
  progressPct: number;
  topics: Types.DocumentArray<IStudyTopic & Document>;
  createdAt: Date;
  updatedAt: Date;
}

const subtaskSchema = new Schema<IStudySubtask>(
  {
    title:         { type: String, required: true, trim: true, maxlength: 300 },
    completed:     { type: Boolean, default: false },
    estimateHours: { type: Number, min: 0 },
  },
  { _id: true }
);

const studyTaskSchema = new Schema<IStudyTask>(
  {
    title:         { type: String, required: true, trim: true, maxlength: 300 },
    details:       { type: String, maxlength: 2000 },
    dueDate:       { type: Date },
    priority:      { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    estimateHours: { type: Number, min: 0 },
    completed:     { type: Boolean, default: false },
    subtasks:      [subtaskSchema],
  },
  { _id: true }
);

const studyTopicSchema = new Schema<IStudyTopic>(
  {
    title:       { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, maxlength: 1000 },
    progressPct: { type: Number, default: 0 },
    tasks:       [studyTaskSchema],
  },
  { _id: true }
);

const studyTrackSchema = new Schema<IStudyTrackDocument>(
  {
    userId:      { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name:        { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, maxlength: 1000 },
    isActive:    { type: Boolean, default: false },
    progressPct: { type: Number, default: 0 },
    topics:      [studyTopicSchema],
  },
  { timestamps: true }
);

studyTrackSchema.index({ userId: 1, createdAt: -1 });

/** Recompute progressPct for all topics and the track itself.
 *  Task weight = estimateHours ?? 1.
 *  Task with subtasks: completion fraction = weighted-done / total-sub-weight.
 *  Task.completed is synced from subtask state when subtasks exist.
 */
export function computeProgress(track: IStudyTrackDocument): void {
  let totalWeight = 0;
  let doneWeight  = 0;

  for (const topic of track.topics) {
    let topicTotal = 0;
    let topicDone  = 0;

    for (const task of topic.tasks) {
      const w = task.estimateHours ?? 1;
      topicTotal += w;

      if (task.subtasks.length > 0) {
        const subTotal = task.subtasks.reduce((s, st) => s + (st.estimateHours ?? 1), 0);
        const subDone  = task.subtasks.filter(st => st.completed).reduce((s, st) => s + (st.estimateHours ?? 1), 0);
        const frac = subTotal > 0 ? subDone / subTotal : 0;
        topicDone += frac * w;
        task.completed = subTotal > 0 && subDone >= subTotal;
      } else {
        topicDone += task.completed ? w : 0;
      }
    }

    topic.progressPct = topicTotal > 0 ? Math.round((topicDone / topicTotal) * 100) : 0;
    totalWeight += topicTotal;
    doneWeight  += topicDone;
  }

  track.progressPct = totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 100) : 0;
}

export default mongoose.model<IStudyTrackDocument>('StudyTrack', studyTrackSchema);
