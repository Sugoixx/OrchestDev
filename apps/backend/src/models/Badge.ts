import mongoose, { Schema, Document } from 'mongoose';

/* ===== Badge Catalog (static, not in DB) ===== */

export type BadgeCategory = 'mood' | 'habit' | 'planning' | 'coach' | 'social';
export type BadgeRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface IBadgeDef {
  id: string;
  name: string;
  emoji: string;
  description: string;
  category: BadgeCategory;
  rarity: BadgeRarity;
}

export const BADGE_CATALOG: IBadgeDef[] = [
  // ── Mood ──
  { id: 'mood_3_days',   name: 'Mood Starter',      emoji: '💗', description: 'Mood renseigné 3 jours consécutifs',          category: 'mood', rarity: 'common' },
  { id: 'mood_7_days',   name: 'Mood Tracker',       emoji: '💖', description: 'Mood renseigné 7 jours consécutifs',          category: 'mood', rarity: 'rare' },
  { id: 'mood_30_days',  name: 'Mood Master',        emoji: '💝', description: 'Mood renseigné 30 jours consécutifs',         category: 'mood', rarity: 'epic' },
  { id: 'mood_rainbow',  name: 'Arc-en-ciel',        emoji: '🌈', description: 'Les 3 couleurs de mood en 1 semaine',         category: 'mood', rarity: 'rare' },
  { id: 'mood_improver', name: 'Remontée',           emoji: '🌅', description: '3 verts consécutifs après un rouge',           category: 'mood', rarity: 'epic' },
  // ── Habits ──
  { id: 'first_habit',   name: 'Premier Pas',        emoji: '🌱', description: 'Première habitude complétée',                 category: 'habit', rarity: 'common' },
  { id: 'streak_7',      name: 'Semaine Parfaite',   emoji: '🔥', description: 'Série de 7 jours sur une habitude',           category: 'habit', rarity: 'common' },
  { id: 'streak_30',     name: 'Mois de Fer',        emoji: '⚡', description: 'Série de 30 jours sur une habitude',          category: 'habit', rarity: 'rare' },
  { id: 'streak_100',    name: 'Centurion',          emoji: '👑', description: 'Série de 100 jours sur une habitude',         category: 'habit', rarity: 'legendary' },
  { id: 'all_done_day',  name: 'Journée Parfaite',   emoji: '⭐', description: 'Toutes les habitudes complétées en 1 jour',   category: 'habit', rarity: 'rare' },
  // ── Planning ──
  { id: 'planner_3_days',       name: 'Planificateur',       emoji: '📋', description: 'Planning complété 3 jours consécutifs',           category: 'planning', rarity: 'common' },
  { id: 'planner_perfect_week', name: 'Semaine Organisée',   emoji: '🗓️', description: 'Tous les créneaux cochés pendant 1 semaine',      category: 'planning', rarity: 'epic' },
  // ── Coach ──
  { id: 'first_coach_reply',    name: 'Premier Échange',     emoji: '💬', description: 'Première conversation avec le coach IA',          category: 'coach', rarity: 'common' },
  { id: 'coach_10_chats',       name: 'Bavard',              emoji: '🗣️', description: '10 conversations avec le coach IA',               category: 'coach', rarity: 'rare' },
];

export const BADGE_MAP = new Map(BADGE_CATALOG.map((b) => [b.id, b]));

/* ===== User Badge (unlocked instance in DB) ===== */

export interface IUserBadge extends Document {
  userId: mongoose.Types.ObjectId;
  badgeId: string;
  unlockedAt: Date;
  seen: boolean;
}

const userBadgeSchema = new Schema<IUserBadge>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    badgeId: { type: String, required: true },
    unlockedAt: { type: Date, default: Date.now },
    seen: { type: Boolean, default: false },
  },
  { timestamps: true },
);

userBadgeSchema.index({ userId: 1, badgeId: 1 }, { unique: true });

export default mongoose.model<IUserBadge>('UserBadge', userBadgeSchema);
