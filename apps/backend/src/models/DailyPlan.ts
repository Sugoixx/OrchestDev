import mongoose, { Schema, Document } from 'mongoose';

export interface ITimeBlock {
  startTime: string;
  endTime: string | null;
  title: string;
  description: string;
  userNote: string;
  color: string;
  done: boolean;
  isRecurring?: boolean;
  linkedHabitId?: mongoose.Types.ObjectId | null;
}

export type MoodValue = 'red' | 'yellow' | 'green';

export interface IMood {
  value: MoodValue;
  recordedAt: Date;
}

export interface IDailyPlan extends Document {
  userId: mongoose.Types.ObjectId;
  date: Date;
  habitId: mongoose.Types.ObjectId | null;
  blocks: ITimeBlock[];
  mood: IMood | null;
  moodHistory: IMood[];
  createdAt: Date;
  updatedAt: Date;
}

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

const timeBlockSchema = new Schema<ITimeBlock>({
  startTime: { type: String, required: true, validate: { validator: (v: string) => HH_MM.test(v), message: 'Format HH:mm requis' } },
  endTime: { type: String, default: null, validate: { validator: (v: string | null) => v === null || HH_MM.test(v), message: 'Format HH:mm requis' } },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  userNote: { type: String, default: '', trim: true },
  color: { type: String, default: '#7c5cfc' },
  done: { type: Boolean, default: false },
  isRecurring: { type: Boolean, default: false },
  linkedHabitId: { type: Schema.Types.ObjectId, ref: 'Habit', default: null },
}, { _id: true });

const dailyPlanSchema = new Schema<IDailyPlan>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: Date, required: true },
  habitId: { type: Schema.Types.ObjectId, ref: 'Habit', default: null },
  blocks: { type: [timeBlockSchema], default: [] },
  mood: {
    type: {
      value: { type: String, enum: ['red', 'yellow', 'green'], required: true },
      recordedAt: { type: Date, required: true },
    },
    default: null,
  },
  moodHistory: {
    type: [{
      value: { type: String, enum: ['red', 'yellow', 'green'], required: true },
      recordedAt: { type: Date, required: true },
    }],
    default: [],
  },
}, { timestamps: true });

dailyPlanSchema.index({ userId: 1, date: 1 }, { unique: true });
dailyPlanSchema.index({ userId: 1, habitId: 1 });

export default mongoose.model<IDailyPlan>('DailyPlan', dailyPlanSchema);
