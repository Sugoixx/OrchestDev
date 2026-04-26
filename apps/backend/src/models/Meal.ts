import mongoose, { Schema, Document } from 'mongoose';

export interface IMeal extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  type: 'breakfast' | 'lunch' | 'snack' | 'dinner';
  date: Date;
  ingredients: string;
  servings: number;
  notes: string;
  done: boolean;
  order: number;
  favorite: boolean;
  budget: number;
  season: string[];
  createdAt: Date;
  updatedAt: Date;
}

const mealSchema = new Schema<IMeal>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: ['breakfast', 'lunch', 'snack', 'dinner'], required: true },
  date: { type: Date, required: true },
  ingredients: { type: String, default: '' },
  servings: { type: Number, default: 4 },
  notes: { type: String, default: '' },
  done: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
  favorite: { type: Boolean, default: false },
  budget: { type: Number, default: 0 },
  season: { type: [String], default: [] },
}, { timestamps: true });

mealSchema.index({ userId: 1, date: 1 });
mealSchema.index({ userId: 1, favorite: 1 });

export default mongoose.model<IMeal>('Meal', mealSchema);
