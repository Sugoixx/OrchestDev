/**
 * Credit Transaction Model — Notaly
 *
 * Immutable ledger of all credit movements: purchases, AI usage, monthly grants, refunds, admin adjustments.
 * Each transaction is linked to a userId and optionally to an AIJob.
 */
import mongoose, { Schema, Document } from 'mongoose';

export const CREDIT_TX_TYPES = ['purchase', 'usage', 'monthly_grant', 'refund', 'admin_adjust', 'welcome_bonus', 'promo'] as const;
export type CreditTxType = (typeof CREDIT_TX_TYPES)[number];

export interface ICreditTransaction extends Document {
  userId: mongoose.Types.ObjectId;
  type: CreditTxType;
  amount: number;
  balanceAfter: number;
  aiJobId?: mongoose.Types.ObjectId;
  description: string;
  meta?: Record<string, unknown>;
  createdAt: Date;
}

const creditTransactionSchema = new Schema<ICreditTransaction>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: CREDIT_TX_TYPES, required: true },
  amount: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  aiJobId: { type: Schema.Types.ObjectId, ref: 'AIJob' },
  description: { type: String, required: true },
  meta: { type: Schema.Types.Mixed },
}, { timestamps: true });

creditTransactionSchema.index({ userId: 1, createdAt: -1 });
creditTransactionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 }); // 1 year TTL

export default mongoose.model<ICreditTransaction>('CreditTransaction', creditTransactionSchema);
