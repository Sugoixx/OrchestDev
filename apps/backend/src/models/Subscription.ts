/**
 * Subscription Model — Notaly
 *
 * Tracks user subscription plan, status, and AI usage quotas.
 */
import mongoose, { Schema, Document } from 'mongoose';
import type { Plan } from '../config/plans.js';

export interface ISubscription extends Document {
  userId: mongoose.Types.ObjectId;
  plan: Plan;
  status: 'active' | 'expired' | 'cancelled' | 'pending';
  revenuecatId?: string;
  productId?: string;
  billingCycle?: 'monthly' | 'yearly' | 'lifetime';
  expiresAt?: Date;
  aiRequestsUsed: number;
  aiRequestsResetAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  plan: { type: String, enum: ['free', 'starter', 'pro', 'lifetime'], default: 'free' },
  status: { type: String, enum: ['active', 'expired', 'cancelled', 'pending'], default: 'active' },
  revenuecatId: { type: String },
  productId: { type: String },
  billingCycle: { type: String, enum: ['monthly', 'yearly', 'lifetime'] },
  expiresAt: { type: Date },
  aiRequestsUsed: { type: Number, default: 0 },
  aiRequestsResetAt: { type: Date, default: () => getNextResetDate() },
}, { timestamps: true });

subscriptionSchema.index({ revenuecatId: 1 }, { sparse: true });

/**
 * Get the first day of the next month for AI quota reset.
 */
function getNextResetDate(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1);
}

/**
 * Get or create a subscription for a user.
 * When creating, syncs the initial plan from the User model so that users
 * seeded/updated via the User collection (e.g. admin seed script) get the
 * correct plan instead of defaulting to 'free'.
 */
subscriptionSchema.statics.getOrCreate = async function (userId: mongoose.Types.ObjectId): Promise<ISubscription> {
  let sub = await this.findOne({ userId });
  if (!sub) {
    const user = await mongoose.model('User').findById(userId).select('plan').lean() as { plan?: string } | null;
    const plan = (user?.plan && ['free', 'starter', 'pro', 'lifetime'].includes(user.plan))
      ? user.plan as Plan
      : 'free';
    sub = await this.create({ userId, plan, status: 'active' });
  }
  return sub;
};

/**
 * Check if user can use AI features based on plan and quota.
 */
subscriptionSchema.methods.canUseAI = async function (): Promise<boolean> {
  const { getPlanLimits } = require('../config/plans.js');
  const limits = await getPlanLimits(this.plan);

  if (limits.aiRequestsPerMonth === 0) return false;
  if (limits.aiRequestsPerMonth === Infinity) return true;

  // Reset if past reset date
  if (new Date() >= this.aiRequestsResetAt) {
    this.aiRequestsUsed = 0;
    this.aiRequestsResetAt = getNextResetDate();
  }

  return this.aiRequestsUsed < limits.aiRequestsPerMonth;
};

/**
 * Increment AI usage counter. Resets if past the reset date.
 */
subscriptionSchema.methods.incrementAIUsage = async function (): Promise<void> {
  if (new Date() >= this.aiRequestsResetAt) {
    this.aiRequestsUsed = 0;
    this.aiRequestsResetAt = getNextResetDate();
  }
  this.aiRequestsUsed += 1;
  await this.save();
};

export interface ISubscriptionModel extends mongoose.Model<ISubscription> {
  getOrCreate(userId: mongoose.Types.ObjectId): Promise<ISubscription>;
}

export default mongoose.model<ISubscription, ISubscriptionModel>('Subscription', subscriptionSchema);
