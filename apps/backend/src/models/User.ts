import mongoose, { Schema, Document, Types } from 'mongoose';
import type { Role } from '../config/accessPolicies.js';
import type { Plan } from '../config/plans.js';

export interface IAIPermissions {
  memoryEnabled: boolean;      // AI can remember things about me
  analysisEnabled: boolean;    // Idea analysis / deploy
  coachEnabled: boolean;       // AI coaching (weekly review, motivation)
  dreamsEnabled: boolean;      // Dream mode (nightly suggestions)
  plannerEnabled: boolean;     // AI daily planner
  chatEnabled: boolean;        // AI chat conversations
}

export interface IMealPreferences {
  allergies: string[];
  diet: 'omnivore' | 'vegetarian' | 'vegan' | 'pescatarian' | 'halal' | 'sans-gluten';
  familySize: number;
  dislikes: string[];
  preferredDrive: string;
  customDescription: string;
}

export interface IModulePreferences {
  habitsEnabled: boolean;
  ideasEnabled: boolean;
  mealsEnabled: boolean;
  marketRadarEnabled: boolean;
}

export type CoachSharedCategory = 'habits' | 'meals' | 'ideas' | 'mood' | 'planning';

export interface ICoachProfile {
  bio: string;
  specialties: string[];
  maxClients: number;
  acceptingClients: boolean;
  rating: number;
  reviewCount: number;
}

export interface ICoachConsent {
  enabled: boolean;
  acceptedAt?: Date;
  sharedCategories: CoachSharedCategory[];
  revokedAt?: Date;
}

export interface IUser extends Document {
  name: string;
  email: string;       // AES-256-GCM encrypted at rest
  email_hash: string;  // SHA-256 of lowercase email — used for lookups & unique index
  password: string;
  role: Role;
  plan: Plan;
  mfa_enabled: boolean;
  mfa_setup_required: boolean;
  status: 'active' | 'suspended' | 'deleted' | 'pending_deletion';
  pushTokens: string[];
  timezone: string;
  aiPermissions: IAIPermissions;
  modulePreferences: IModulePreferences;
  mealPreferences: IMealPreferences;
  // Coach fields
  coachProfile?: ICoachProfile;
  assignedCoach?: Types.ObjectId;
  coachConsent: ICoachConsent;
  // AI global consent
  aiConsented: boolean;
  aiConsentedAt: Date | null;
  // Brute force protection
  failed_login_attempts: number;
  locked_until: Date | null;
  last_failed_login: Date | null;
  // E2EE server-side key escrow (key wrapped with user's password, optional)
  e2ee_wrapped_key: { salt: string; iv: string; key: string; fingerprint?: string } | null;
  // Leaderboard opt-in (RGPD)
  leaderboard: { enabled: boolean; pseudonym: string } | null;
  // Stripe
  stripeCustomerId: string | null;
  // Telegram
  telegramChatId: string | null;
  // i18n
  language: string;
  betaUpdates: boolean;
  // Activity tracking (inactivity cleanup)
  lastActivityAt: Date;
  inactivityWarningAt: Date | null;
  // User's default AI model
  defaultModelProvider: 'openai' | 'anthropic' | 'openrouter' | 'ollama' | 'gemini' | 'mistral' | null;
  defaultModel: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true },          // stored encrypted — no unique here (random IV)
  email_hash: { type: String, required: true, unique: true }, // SHA-256 for lookups
  password: { type: String, required: true, minlength: 8 },
  role: { type: String, enum: ['user', 'admin', 'coach'], default: 'user' },
  plan: { type: String, enum: ['free', 'starter', 'pro', 'lifetime'], default: 'free' },
  mfa_enabled: { type: Boolean, default: false },
  mfa_setup_required: { type: Boolean, default: false },
  status: { type: String, enum: ['active', 'suspended', 'deleted', 'pending_deletion'], default: 'active' },
  pushTokens: { type: [String], default: [] },
  timezone: { type: String, default: 'Europe/Paris' },
  aiPermissions: {
    memoryEnabled:   { type: Boolean, default: true },
    analysisEnabled: { type: Boolean, default: true },
    coachEnabled:    { type: Boolean, default: true },
    dreamsEnabled:   { type: Boolean, default: true },
    plannerEnabled:  { type: Boolean, default: true },
    chatEnabled:     { type: Boolean, default: true },
  },
  modulePreferences: {
    type: {
      habitsEnabled: { type: Boolean, default: true },
      ideasEnabled: { type: Boolean, default: true },
      mealsEnabled: { type: Boolean, default: true },
      marketRadarEnabled: { type: Boolean, default: true },
    },
    default: {
      habitsEnabled: true,
      ideasEnabled: true,
      mealsEnabled: true,
      marketRadarEnabled: true,
    },
  },
  mealPreferences: {
    type: {
      allergies: { type: [String], default: [] },
      diet: { type: String, enum: ['omnivore', 'vegetarian', 'vegan', 'pescatarian', 'halal', 'sans-gluten'], default: 'omnivore' },
      familySize: { type: Number, default: 4 },
      dislikes: { type: [String], default: [] },
      preferredDrive: { type: String, default: '' },
      customDescription: { type: String, default: '' },
    },
    default: { allergies: [], diet: 'omnivore', familySize: 4, dislikes: [], preferredDrive: '', customDescription: '' },
  },
  // Coach profile (only for role='coach')
  coachProfile: {
    type: {
      bio: { type: String, default: '' },
      specialties: { type: [String], default: [] },
      maxClients: { type: Number, default: 20 },
      acceptingClients: { type: Boolean, default: true },
      rating: { type: Number, default: 0 },
      reviewCount: { type: Number, default: 0 },
    },
    default: undefined,
  },
  assignedCoach: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  coachConsent: {
    type: {
      enabled: { type: Boolean, default: false },
      acceptedAt: { type: Date, default: null },
      sharedCategories: { type: [String], enum: ['habits', 'meals', 'ideas', 'mood', 'planning'], default: [] },
      revokedAt: { type: Date, default: null },
    },
    default: { enabled: false, sharedCategories: [] },
  },
  // AI global consent
  aiConsented: { type: Boolean, default: false },
  aiConsentedAt: { type: Date, default: null },
  // Brute force protection
  failed_login_attempts: { type: Number, default: 0 },
  locked_until: { type: Date, default: null },
  last_failed_login: { type: Date, default: null },
  // E2EE server-side key escrow (key wrapped with user's password, server never sees plaintext key)
  e2ee_wrapped_key: {
    type: { salt: String, iv: String, key: String, fingerprint: String },
    default: null,
  },
  leaderboard: {
    type: { enabled: { type: Boolean, default: false }, pseudonym: { type: String, default: '' } },
    default: null,
  },
  stripeCustomerId: { type: String, default: null, sparse: true, index: true },
  telegramChatId: { type: String, default: null, sparse: true, index: true },
  language: { type: String, default: 'fr' },
  betaUpdates: { type: Boolean, default: false },
  lastActivityAt: { type: Date, default: Date.now },
  inactivityWarningAt: { type: Date, default: null },
  // User's default AI model (used across all AI calls)
  defaultModelProvider: { type: String, enum: ['openai', 'anthropic', 'openrouter', 'ollama', 'gemini', 'mistral'], default: null },
  defaultModel: { type: String, default: null },
}, { timestamps: true });

// Skill-cron filters active users every tick
userSchema.index({ status: 1 });
// Inactivity cleanup queries
userSchema.index({ status: 1, lastActivityAt: 1, plan: 1 });

export default mongoose.model<IUser>('User', userSchema);
