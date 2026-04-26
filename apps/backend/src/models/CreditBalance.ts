/**
 * Credit Balance Model — Notaly
 *
 * Tracks each user's AI credit balance (pay-as-you-go).
 * Credits are consumed by AI operations (deploy, coach, chat).
 * Users can purchase credits or receive monthly grants from their plan.
 */
import mongoose, { Schema, Document } from 'mongoose';

export interface ICreditBalance extends Document {
  userId: mongoose.Types.ObjectId;
  balance: number;
  lifetimeSpent: number;
  lifetimePurchased: number;
  lastGrantAt?: Date;
  welcomeGrantAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const creditBalanceSchema = new Schema<ICreditBalance>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  balance: { type: Number, default: 0 },
  lifetimeSpent: { type: Number, default: 0, min: 0 },
  lifetimePurchased: { type: Number, default: 0, min: 0 },
  lastGrantAt: { type: Date },
  welcomeGrantAt: { type: Date },
}, { timestamps: true });

/**
 * Get or create a credit balance for a user (defaults to 0 credits).
 */
creditBalanceSchema.statics.getOrCreate = async function (
  userId: mongoose.Types.ObjectId,
): Promise<ICreditBalance> {
  let bal = await this.findOne({ userId });
  if (!bal) {
    bal = await this.create({ userId, balance: 0 });
  }
  return bal;
};

export interface ICreditBalanceModel extends mongoose.Model<ICreditBalance> {
  getOrCreate(userId: mongoose.Types.ObjectId): Promise<ICreditBalance>;
}

export default mongoose.model<ICreditBalance, ICreditBalanceModel>('CreditBalance', creditBalanceSchema);
