import mongoose, { Schema, Document } from 'mongoose';

export type PantryCategory = 
  | 'fruits' | 'vegetables' | 'dairy' | 'meat' | 'fish'
  | 'grains' | 'condiments' | 'frozen' | 'beverages' | 'snacks' | 'other';

export interface IPantryItem extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  category: PantryCategory;
  quantity: number;
  unit: string;
  expiresAt: Date | null;
  addedAt: Date;
  /** Source: manual input, shopping list import, or recipe auto-add */
  source: 'manual' | 'shopping' | 'recipe';
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const CATEGORIES: PantryCategory[] = [
  'fruits', 'vegetables', 'dairy', 'meat', 'fish',
  'grains', 'condiments', 'frozen', 'beverages', 'snacks', 'other',
];

const pantryItemSchema = new Schema<IPantryItem>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  category: { type: String, enum: CATEGORIES, default: 'other' },
  quantity: { type: Number, default: 1, min: 0 },
  unit: { type: String, default: '', trim: true },
  expiresAt: { type: Date, default: null },
  addedAt: { type: Date, default: Date.now },
  source: { type: String, enum: ['manual', 'shopping', 'recipe'], default: 'manual' },
  notes: { type: String, default: '' },
}, { timestamps: true });

pantryItemSchema.index({ userId: 1, category: 1 });
pantryItemSchema.index({ userId: 1, expiresAt: 1 });
pantryItemSchema.index({ userId: 1, name: 1 });

export default mongoose.model<IPantryItem>('PantryItem', pantryItemSchema);
