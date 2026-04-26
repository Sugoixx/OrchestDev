/**
 * CouponRedemption Model — Notaly
 *
 * Immutable ledger tracking every coupon usage.
 */
import mongoose, { Schema, type Document } from 'mongoose';

export interface ICouponRedemption extends Document {
  couponId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  context: 'credit_pack' | 'subscription';
  discountApplied: number; // credits granted or % discount value
  packId?: string;
  plan?: string;
}

const CouponRedemptionSchema = new Schema<ICouponRedemption>(
  {
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    context: { type: String, enum: ['credit_pack', 'subscription'], required: true },
    discountApplied: { type: Number, required: true },
    packId: { type: String },
    plan: { type: String },
  },
  { timestamps: true },
);

// Compound index for fast lookups
CouponRedemptionSchema.index({ couponId: 1, userId: 1 });

export default mongoose.model<ICouponRedemption>('CouponRedemption', CouponRedemptionSchema);
