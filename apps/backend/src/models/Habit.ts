import mongoose, { Schema, Document } from 'mongoose';

export interface IHabit extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  color: string;
  goal: number;
  reminderTime: string | null;
  reminderDays: number[];
  scheduledTime: string | null;
  completions: Date[];
  order: number;
  healthMetric: string | null;
  healthGoal: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const habitSchema = new Schema<IHabit>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  color: { type: String, default: '#6c63ff' },
  goal: { type: Number, default: 0 },
  reminderTime: { type: String, default: null, validate: { validator: (v: string | null) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), message: 'Format HH:mm requis' } },
  reminderDays: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
  scheduledTime: { type: String, default: null, validate: { validator: (v: string | null) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), message: 'Format HH:mm requis' } },
  completions: [{ type: Date }],
  order: { type: Number, default: 0 },
  healthMetric: { type: String, default: null, enum: [null, 'steps', 'distance_km', 'calories_burned', 'active_minutes', 'sleep_hours', 'water_ml', 'heart_rate_avg'] },
  healthGoal: { type: Number, default: null },
}, { timestamps: true });

// Compound index for the every-minute habit reminder scan
habitSchema.index({ reminderTime: 1, userId: 1 });

export default mongoose.model<IHabit>('Habit', habitSchema);
