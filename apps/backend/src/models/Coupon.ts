/**
 * Coupon Model — Notaly
 *
 * Admin-created promotional coupons for credit bonuses or discounts.
 * Stripe-native promo codes are handled separately via allow_promotion_codes.
 * This model covers Notaly-specific coupon logic (bonus credits, extra credits, etc.)
 */
import mongoose, { Schema, type Document } from 'mongoose';

export interface ICoupon extends Document {
  code: string;
  type: 'percent' | 'fixed_credits' | 'extra_credits';
  value: number; // % for percent, amount for fixed/extra credits
  maxUses: number; // 0 = unlimited
  usedCount: number;
  validFrom: Date;
  validUntil: Date | null;
  applicablePlans: string[]; // empty = all plans
  applicablePacks: string[]; // empty = all packs
  active: boolean;
  createdBy: mongoose.Types.ObjectId;
  description: string;
}

const CouponSchema = new Schema<ICoupon>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['percent', 'fixed_credits', 'extra_credits'],
      required: true,
    },
    value: { type: Number, required: true, min: 0 },
    maxUses: { type: Number, default: 0 },
    usedCount: { type: Number, default: 0 },
    validFrom: { type: Date, default: Date.now },
    validUntil: { type: Date, default: null },
    applicablePlans: [{ type: String }],
    applicablePacks: [{ type: String }],
    active: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    description: { type: String, default: '' },
  },
  { timestamps: true },
);

export default mongoose.model<ICoupon>('Coupon', CouponSchema);
