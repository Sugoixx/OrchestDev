import mongoose, { Schema, Document } from 'mongoose';

export interface IWeeklyHabit extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  color: string;
  /** Target completions per week (e.g. 3 = 3 times per week) */
  weeklyGoal: number;
  completions: Date[];
  createdAt: Date;
}

const weeklyHabitSchema = new Schema<IWeeklyHabit>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  color: { type: String, default: '#29b6f6' },
  weeklyGoal: { type: Number, default: 1, min: 1, max: 7 },
  completions: [{ type: Date }],
}, { timestamps: true });

export default mongoose.model<IWeeklyHabit>('WeeklyHabit', weeklyHabitSchema);
