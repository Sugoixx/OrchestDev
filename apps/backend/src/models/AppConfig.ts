/**
 * AppConfig Model — Notaly
 *
 * Stores all dynamic application configuration.
 * Single document pattern (one document with key: 'main').
 * Used by the admin dashboard to override defaults.
 */
import mongoose, { Schema, Document } from 'mongoose';

export interface IPlanConfig {
  maxHabits: number;
  aiRequestsPerMonth: number;
  creditsPerMonth?: number;
  features: string[];
  price?: { monthly?: number; yearly?: number; lifetime?: number };
}

export interface ICreditPackConfig {
  id: string;
  credits: number;
  priceEUR: number;
  label: string;
  popular?: boolean;
  active: boolean;
  rcProductId?: string;
}

export interface IAIModelConfig {
  id: string;
  provider: 'openai' | 'anthropic' | 'openrouter' | 'ollama' | 'gemini';
  name: string;
  description: string;
  modes: ('realtime' | 'batch')[];
  batchOnly: boolean;
  costTier: 1 | 2 | 3;
  costPerMTok?: { input: number; output: number };
  active: boolean;
}

export type PlanKey = 'free' | 'starter' | 'pro' | 'lifetime';

export interface IFeatureFlag {
  key: string;
  label: string;
  enabled: boolean;
  rolloutPercentage: number;
  targetPlans: PlanKey[];
  description?: string;
}

export interface IPlugin {
  id: string;
  name: string;
  description: string;
  requiredPlan: PlanKey;
  enabled: boolean;
  config?: Record<string, unknown>;
}

export type ExternalApiStatus = 'unknown' | 'ok' | 'error';

export interface IExternalApiFieldValue {
  value: string;
  updatedAt?: Date;
}

export interface IExternalApiConfig {
  id: string;
  enabled: boolean;
  fields: Record<string, IExternalApiFieldValue>;
  status: ExternalApiStatus;
  lastError?: string;
  lastTestedAt?: Date;
}

export type SkillStatus = 'active' | 'beta' | 'disabled';

export interface ISkillConfig {
  id: string;
  label: string;
  description: string;
  status: SkillStatus;
  icon?: string;
  /** Cron scheduling (only for server-initiated skills like notifications) */
  cronEnabled?: boolean;
  cronExpression?: string; // e.g. '* * * * *' or '0 * * * *'
  /** AI model to use (e.g. 'claude-3.5-haiku', 'gpt-5.4-nano') — empty = default */
  model?: string;
  /** Processing mode */
  mode?: 'realtime' | 'batch' | '';
  /** Monthly budget cap in USD for this skill globally (0 = unlimited) */
  budgetMonthlyUSD?: number;
  /** Per-user daily budget cap in USD (0 = unlimited) */
  budgetPerUserDailyUSD?: number;
  /** Credit divisor for billing adjustment (e.g. 5 = charge 1/5 of calculated cost, 1 = no adjustment) */
  creditDivisor?: number;
  /** Minimum plan required to receive LLM-generated content ('starter' | 'pro') */
  requiredPlan?: PlanKey;
}

export interface IAppConfig extends Document {
  key: string;
  plans: {
    free: IPlanConfig;
    starter: IPlanConfig;
    pro: IPlanConfig;
    lifetime: IPlanConfig;
  };
  prompts: {
    deploy: string;
    coach: string;
    ideaSuggestion: string;
    dailyPlanGenerate: string;
    ideaReformulate: string;
    noteReformulate: string;
    weeklyReview: string;
    motivationBoost: string;
    habitOptimizer: string;
    goalDecomposition: string;
    dreamGenerate: string;
    smartCoach: string;
    aiCoach: string;
    chatGeneral: string;
    chatHabits: string;
    chatIdeas: string;
    chatCoaching: string;
    habitSuggestion: string;
    mealSuggestion: string;
    mealPlan: string;
    mealShoppingList: string;
    dailyPlanSuggestion: string;
    memoryExtraction: string;
    memoryBackgroundExtraction: string;
    memorySelection: string;
  };
  features: {
    registrationEnabled: boolean;
    maintenanceMode: boolean;
    byokEnabled: boolean;
    ollamaEnabled: boolean;
    lifetimePlanEnabled: boolean;
    mealsEnabled: boolean;
    mealsBetaMode: boolean;
    marketRadarEnabled: boolean;
    marketRadarMinPlan: PlanKey;
    marketRadarCronEnabled: boolean;
    marketRadarCronExpression: string;
    n8nWebhookUrl: string;
    n8nCoachWebhookUrl: string;
    n8nCallbackSecret: string;
  };
  featureFlags: IFeatureFlag[];
  plugins: IPlugin[];
  skills: ISkillConfig[];
  externalApis: IExternalApiConfig[];
  branding: {
    appName: string;
    tagline: string;
  };
  pushConfig: {
    expoProjectId: string;
    expoAccessToken: string;
    firebaseProjectId: string;
    firebaseApiKey: string;
    firebaseMobileSdkAppId: string;
    firebaseProjectNumber: string;
    firebaseStorageBucket: string;
    googleServicesJson: string;
  };
  telegram: {
    enabled: boolean;
    botUsername: string;
    webhookUrl: string;
  };
  ota: {
    /** Strategy: 'self-hosted' = use our server, 'eas' = use Expo.dev, 'auto' = use self-hosted if available else EAS */
    strategy: 'self-hosted' | 'eas' | 'auto';
    /** EAS Updates project ID (for fallback strategy='eas' or 'auto') */
    easProjectId: string;
    /** Enable self-hosted OTA when strategy='self-hosted' or 'auto' */
    selfHostedEnabled: boolean;
  };
  notifications: {
    dailyReminderEnabled: boolean;
    dailyReminderTime: string;
    weeklyReviewDay: number;
    weeklyReviewTime: string;
    cronConcurrency: number;
    debugLogging: boolean;
  };
  rgpd: {
    retentionDays: number;
    autoAnonymize: boolean;
  };
  marginConfig: {
    stripeFeePercent: number;
    stripeFeeFixed: number;
    usdPerCredit: number;
    eurToUsd: number;
  };
  creditPacks: ICreditPackConfig[];
  batchCollector: {
    windowMs: number;
    adaptiveMin: number;
    adaptiveMax: number;
    adaptiveBuffer: number;
    emaAlpha: number;
    rateBucketSec: number;
    rateBuckets: number;
    chunkSize: number;
    maxConcurrentChunks: number;
  };
  adaptiveLearning: {
    hourlyAvg: number[];
    hourlyCount: number[];
    totalFlushes: number;
    lastSavedAt?: Date;
  };
  aiModels: {
    models: IAIModelConfig[];
    autoUpdate: boolean;
    lastRefreshed?: Date;
    defaultModel?: string;
  };
  updatedAt: Date;
  createdAt: Date;
}

const planConfigSchema = new Schema<IPlanConfig>({
  maxHabits: { type: Number, required: true },
  aiRequestsPerMonth: { type: Number, required: true },
  creditsPerMonth: { type: Number },
  features: [{ type: String }],
  price: {
    monthly: { type: Number },
    yearly: { type: Number },
    lifetime: { type: Number },
  },
}, {
  _id: false,
  toJSON: {
    transform(_doc, ret) {
      // Infinity is not valid JSON — convert to -1 for API responses
      if (ret.maxHabits === Infinity || ret.maxHabits === null) ret.maxHabits = -1;
      if (ret.aiRequestsPerMonth === Infinity || ret.aiRequestsPerMonth === null) ret.aiRequestsPerMonth = -1;
      return ret;
    },
  },
});

const creditPackConfigSchema = new Schema({
  id: { type: String, required: true },
  credits: { type: Number, required: true },
  priceEUR: { type: Number, required: true },
  label: { type: String, required: true },
  popular: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  rcProductId: { type: String, default: '' },
}, { _id: false });

const aiModelConfigSchema = new Schema({
  id: { type: String, required: true },
  provider: { type: String, enum: ['openai', 'anthropic', 'openrouter', 'ollama', 'gemini', 'mistral'], required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  modes: [{ type: String, enum: ['realtime', 'batch'] }],
  batchOnly: { type: Boolean, default: false },
  costTier: { type: Number, enum: [1, 2, 3], default: 1 },
  costPerMTok: {
    input: { type: Number },
    output: { type: Number },
  },
  active: { type: Boolean, default: true },
}, { _id: false });

const featureFlagSchema = new Schema({
  key: { type: String, required: true },
  label: { type: String, required: true },
  enabled: { type: Boolean, default: false },
  rolloutPercentage: { type: Number, default: 100, min: 0, max: 100 },
  targetPlans: [{ type: String, enum: ['free', 'starter', 'pro', 'lifetime'] }],
  description: { type: String, default: '' },
}, { _id: false });

const skillConfigSchema = new Schema({
  id: { type: String, required: true },
  label: { type: String, required: true },
  description: { type: String, default: '' },
  status: { type: String, enum: ['active', 'beta', 'disabled'], default: 'active' },
  icon: { type: String, default: '' },
  cronEnabled: { type: Boolean, default: false },
  cronExpression: { type: String, default: '' },
  model: { type: String, default: '' },
  mode: { type: String, enum: ['realtime', 'batch', ''], default: '' },
  budgetMonthlyUSD: { type: Number, default: 0 },
  budgetPerUserDailyUSD: { type: Number, default: 0 },
  creditDivisor: { type: Number, default: 1, min: 1 },
  requiredPlan: { type: String, enum: ['free', 'starter', 'pro', 'lifetime', ''], default: 'starter' },
}, { _id: false });

const pluginSchema = new Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  requiredPlan: { type: String, enum: ['free', 'starter', 'pro', 'lifetime'], default: 'starter' },
  enabled: { type: Boolean, default: true },
  config: { type: Schema.Types.Mixed, default: {} },
}, { _id: false });

const externalApiFieldSchema = new Schema({
  value: { type: String, default: '' },
  updatedAt: { type: Date },
}, { _id: false });

const externalApiConfigSchema = new Schema({
  id: { type: String, required: true },
  enabled: { type: Boolean, default: false },
  fields: { type: Map, of: externalApiFieldSchema, default: {} },
  status: { type: String, enum: ['unknown', 'ok', 'error'], default: 'unknown' },
  lastError: { type: String, default: '' },
  lastTestedAt: { type: Date },
}, { _id: false });

/** Default skills — single source of truth for create + auto-migration */
const DEFAULT_SKILLS: ISkillConfig[] = [
  // User-triggered skills (no cron) — mode: '' = auto (user decides)
  { id: 'ai_chat',             label: 'Chat IA',                    description: 'Conversation IA contextuelle avec outils',    status: 'active', icon: 'MessageSquare', mode: '', creditDivisor: 5 },
  { id: 'idea_deploy',         label: 'Deploy d\'idée',             description: 'Analyse et structuration IA d\'une idée',     status: 'active', icon: 'Rocket',        mode: '' },
  { id: 'idea_suggest',        label: 'Suggestion d\'idées',        description: 'Brainstorming IA créatif',                    status: 'active', icon: 'Lightbulb',     mode: '' },
  { id: 'idea_reformulate',    label: 'Reformulation d\'idée',      description: 'Reformulation IA du texte d\'une idée',       status: 'active', icon: 'PenLine',       mode: '' },
  { id: 'note_reformulate',    label: 'Reformulation de note',      description: 'Reformulation IA du texte d\'une note',       status: 'active', icon: 'PenLine',       mode: '' },
  { id: 'habit_suggest',       label: 'Suggestion d\'habitudes',    description: 'Suggestions IA d\'habitudes à créer',         status: 'active', icon: 'ListChecks',    mode: '' },
  { id: 'daily_plan_generate', label: 'Planning quotidien',         description: 'Génération IA d\'un planning personnalisé',   status: 'active', icon: 'CalendarDays',  mode: '' },
  { id: 'meal_plan_generate',  label: 'Planning repas',             description: 'Génération IA d\'un plan repas',               status: 'active', icon: 'UtensilsCrossed', mode: '' },
  { id: 'meal_suggest',        label: 'Suggestions repas',          description: 'Suggestions IA de repas',                        status: 'active', icon: 'Soup',         mode: '' },
  { id: 'meal_shopping_list',  label: 'Liste de courses IA',        description: 'Génération IA de liste de courses',             status: 'active', icon: 'ShoppingCart', mode: '' },
  { id: 'coach_review',        label: 'Coach hebdomadaire',         description: 'Coaching IA personnalisé chaque semaine',     status: 'active', icon: 'Award',         mode: '' },
  { id: 'coach_client_summary',label: 'Analyse client coach',       description: 'Synthèse IA d\'un client pour le coach',      status: 'active', icon: 'Brain',         mode: 'batch' },
  { id: 'weekly_review',       label: 'Review hebdomadaire',        description: 'Analyse IA complète de la semaine',           status: 'active', icon: 'BarChart3',     mode: '' },
  { id: 'motivation_boost',    label: 'Boost de motivation',        description: 'Message motivant IA personnalisé',            status: 'active', icon: 'Zap',           mode: '' },
  { id: 'habit_optimizer',     label: 'Optimiseur d\'habitudes',    description: 'Analyse et optimisation IA des habitudes',    status: 'active', icon: 'Settings',      mode: '' },
  { id: 'goal_decomposition',  label: 'Décomposition d\'objectif',  description: 'Décomposition IA d\'un objectif en étapes',   status: 'active', icon: 'Target',        mode: '' },
  { id: 'voice_transcription', label: 'Transcription vocale',       description: 'Transcription automatique Whisper',           status: 'active', icon: 'Mic',           mode: '' },
  // Cron-based skills (server-initiated)
  { id: 'dream_generate',      label: 'Dream Mode',                 description: 'Suggestions IA nocturnes créatives',          status: 'active', icon: 'Moon',    cronEnabled: true, cronExpression: '0 3 * * *',      mode: 'batch', requiredPlan: 'pro' },
  { id: 'habit_reminder',      label: 'Rappel d\'habitude',         description: 'Rappel IA personnalisé pour chaque habitude', status: 'active', icon: 'Bell',    cronEnabled: true, cronExpression: '* * * * *', mode: 'batch', requiredPlan: 'starter' },
  { id: 'streak_protector',    label: 'Protecteur de série',        description: 'Alerte IA pour séries en danger',             status: 'active', icon: 'Shield',  cronEnabled: true, cronExpression: '0 18 * * *',     mode: 'batch', requiredPlan: 'starter' },
  { id: 'morning_briefing',    label: 'Briefing matinal',           description: 'Message motivant IA chaque matin',            status: 'active', icon: 'Sunrise', cronEnabled: true, cronExpression: '0 7 * * *',      mode: 'batch', requiredPlan: 'starter' },
  { id: 'evening_summary',     label: 'Bilan du soir',              description: 'Résumé IA de fin de journée',                 status: 'active', icon: 'Moon',    cronEnabled: true, cronExpression: '0 21 * * *',     mode: 'batch', requiredPlan: 'starter' },
  { id: 'coach_checkin',       label: 'Check-in coach',             description: 'Check-in proactif IA en journée',             status: 'active', icon: 'Heart',   cronEnabled: true, cronExpression: '0 14 * * *',     mode: 'batch', requiredPlan: 'starter' },
  { id: 'idea_reminder',        label: 'Rappel d\'idée',             description: 'Rappel pour les idées avec heure programmée', status: 'active', icon: 'Lightbulb', cronEnabled: true, cronExpression: '* * * * *', mode: 'realtime', requiredPlan: 'free' },
];

const appConfigSchema = new Schema<IAppConfig>({
  key: { type: String, unique: true, default: 'main' },
  plans: {
    free: { type: planConfigSchema, required: true },
    starter: { type: planConfigSchema, required: true },
    pro: { type: planConfigSchema, required: true },
    lifetime: { type: planConfigSchema, required: true },
  },
  prompts: {
    deploy: { type: String, default: '' },
    coach: { type: String, default: '' },
    ideaSuggestion: { type: String, default: '' },
    dailyPlanGenerate: { type: String, default: '' },
    ideaReformulate: { type: String, default: '' },
    noteReformulate: { type: String, default: '' },
    weeklyReview: { type: String, default: '' },
    motivationBoost: { type: String, default: '' },
    habitOptimizer: { type: String, default: '' },
    goalDecomposition: { type: String, default: '' },
    dreamGenerate: { type: String, default: '' },
    smartCoach: { type: String, default: '' },
    aiCoach: { type: String, default: '' },
    chatGeneral: { type: String, default: '' },
    chatHabits: { type: String, default: '' },
    chatIdeas: { type: String, default: '' },
    chatCoaching: { type: String, default: '' },
    habitSuggestion: { type: String, default: '' },
    mealSuggestion: { type: String, default: '' },
    mealPlan: { type: String, default: '' },
    mealShoppingList: { type: String, default: '' },
    dailyPlanSuggestion: { type: String, default: '' },
    memoryExtraction: { type: String, default: '' },
    memoryBackgroundExtraction: { type: String, default: '' },
    memorySelection: { type: String, default: '' },
  },
  features: {
    registrationEnabled: { type: Boolean, default: true },
    maintenanceMode: { type: Boolean, default: false },
    byokEnabled: { type: Boolean, default: true },
    ollamaEnabled: { type: Boolean, default: false },
    lifetimePlanEnabled: { type: Boolean, default: false },
    mealsEnabled: { type: Boolean, default: true },
    mealsBetaMode: { type: Boolean, default: false },
    marketRadarEnabled: { type: Boolean, default: true },
    marketRadarMinPlan: { type: String, enum: ['free', 'starter', 'pro', 'lifetime'], default: 'pro' },
    marketRadarCronEnabled: { type: Boolean, default: false },
    marketRadarCronExpression: { type: String, default: '0 * * * *' },
    n8nWebhookUrl: { type: String, default: '' },
    n8nCoachWebhookUrl: { type: String, default: '' },
    n8nCallbackSecret: { type: String, default: '' },
  },
  featureFlags: { type: [featureFlagSchema], default: [] },
  plugins: { type: [pluginSchema], default: [] },
  skills: { type: [skillConfigSchema], default: [] },
  externalApis: { type: [externalApiConfigSchema], default: [] },
  branding: {
    appName: { type: String, default: 'Notaly' },
    tagline: { type: String, default: 'Transforme tes idées en actions' },
  },
  pushConfig: {
    expoProjectId: { type: String, default: '' },
    expoAccessToken: { type: String, default: '' },
    firebaseProjectId: { type: String, default: '' },
    firebaseApiKey: { type: String, default: '' },
    firebaseMobileSdkAppId: { type: String, default: '' },
    firebaseProjectNumber: { type: String, default: '' },
    firebaseStorageBucket: { type: String, default: '' },
    googleServicesJson: { type: String, default: '' },
  },
  telegram: {
    enabled: { type: Boolean, default: false },
    botUsername: { type: String, default: '' },
    webhookUrl: { type: String, default: '' },
  },
  ota: {
    strategy: { type: String, enum: ['self-hosted', 'eas', 'auto'], default: 'self-hosted' },
    easProjectId: { type: String, default: 'f900fdb9-4853-4421-a8f5-1b70ba724c41' },
    selfHostedEnabled: { type: Boolean, default: true },
  },
  notifications: {
    dailyReminderEnabled: { type: Boolean, default: true },
    dailyReminderTime: { type: String, default: '08:00' },
    weeklyReviewDay: { type: Number, default: 0 }, // 0=Sunday
    weeklyReviewTime: { type: String, default: '19:00' },
    cronConcurrency: { type: Number, default: 10, min: 1, max: 100 },
    debugLogging: { type: Boolean, default: false },
  },
  rgpd: {
    retentionDays: { type: Number, default: 365 },
    autoAnonymize: { type: Boolean, default: false },
  },
  marginConfig: {
    stripeFeePercent: { type: Number, default: 2.9 },
    stripeFeeFixed: { type: Number, default: 0.25 },
    usdPerCredit: { type: Number, default: 0.001 },
    eurToUsd: { type: Number, default: 0.93 },
  },
  creditPacks: { type: [creditPackConfigSchema], default: [] },
  batchCollector: {
    windowMs:            { type: Number, default: 30000, min: 5000, max: 300000 },
    adaptiveMin:         { type: Number, default: 20, min: 1, max: 1000 },
    adaptiveMax:         { type: Number, default: 5000, min: 100, max: 100000 },
    adaptiveBuffer:      { type: Number, default: 1.3, min: 1.0, max: 3.0 },
    emaAlpha:            { type: Number, default: 0.3, min: 0.01, max: 1.0 },
    rateBucketSec:       { type: Number, default: 10, min: 1, max: 60 },
    rateBuckets:         { type: Number, default: 30, min: 5, max: 120 },
    chunkSize:           { type: Number, default: 20000, min: 100, max: 100000 },
    maxConcurrentChunks: { type: Number, default: 3, min: 1, max: 10 },
  },
  adaptiveLearning: {
    hourlyAvg:   { type: [Number], default: () => new Array(24).fill(0) },
    hourlyCount: { type: [Number], default: () => new Array(24).fill(0) },
    totalFlushes: { type: Number, default: 0 },
    lastSavedAt: { type: Date },
  },
  aiModels: {
    models: { type: [aiModelConfigSchema], default: [] },
    autoUpdate: { type: Boolean, default: false },
    lastRefreshed: { type: Date },
    defaultModel: { type: String, default: '' },
  },
}, { timestamps: true });

/**
 * Get the singleton config document, creating it with defaults if it doesn't exist.
 * Also merges any missing default skills into existing configs (auto-migration).
 */
appConfigSchema.statics.getConfig = async function (): Promise<IAppConfig> {
  let config = await this.findOne({ key: 'main' });
  if (!config) {
    config = await this.create({
      key: 'main',
      plans: {
        free:     { maxHabits: 5,  aiRequestsPerMonth: 0,  creditsPerMonth: 0,   features: ['habits_basic', 'ideas_unlimited', 'ai_credits', 'ai_deploy', 'ai_coach'], price: { monthly: 0, yearly: 0 } },
        starter:  { maxHabits: -1, aiRequestsPerMonth: 0,  creditsPerMonth: 100, features: ['habits_unlimited', 'ideas_unlimited', 'ai_deploy', 'ai_coach', 'ai_credits', 'analytics_advanced'], price: { monthly: 3.99, yearly: 37.99 } },
        pro:      { maxHabits: -1, aiRequestsPerMonth: 0,  creditsPerMonth: 400, features: ['habits_unlimited', 'ideas_unlimited', 'ai_deploy', 'ai_coach', 'analytics_advanced', 'model_choice', 'ai_credits'], price: { monthly: 9.99, yearly: 95.99 } },
        lifetime: { maxHabits: -1, aiRequestsPerMonth: -1, creditsPerMonth: 0,   features: ['habits_unlimited', 'ideas_unlimited', 'ai_deploy', 'ai_coach', 'analytics_advanced', 'byok', 'model_choice', 'ai_credits'], price: { lifetime: 5 } },
      },
      prompts: { deploy: '', coach: '', ideaSuggestion: '' },
      features: {
        registrationEnabled: true,
        maintenanceMode: false,
        byokEnabled: true,
        ollamaEnabled: false,
        lifetimePlanEnabled: false,
        mealsEnabled: true,
        mealsBetaMode: false,
        marketRadarEnabled: true,
        marketRadarMinPlan: 'pro',
        marketRadarCronEnabled: false,
        marketRadarCronExpression: '0 * * * *',
        n8nWebhookUrl: '',
        n8nCoachWebhookUrl: '',
        n8nCallbackSecret: '',
      },
      branding: { appName: 'Notaly', tagline: 'Transforme tes idées en actions' },
      pushConfig: { expoProjectId: '', expoAccessToken: '', firebaseProjectId: '', firebaseApiKey: '', firebaseMobileSdkAppId: '', firebaseProjectNumber: '', firebaseStorageBucket: '', googleServicesJson: '' },
      telegram: { enabled: false, botUsername: '', webhookUrl: '' },
      ota: { strategy: 'self-hosted', easProjectId: 'f900fdb9-4853-4421-a8f5-1b70ba724c41', selfHostedEnabled: true },
      notifications: { dailyReminderEnabled: true, dailyReminderTime: '08:00', weeklyReviewDay: 0, weeklyReviewTime: '19:00', cronConcurrency: 10, debugLogging: false },
      rgpd: { retentionDays: 365, autoAnonymize: false },
      creditPacks: [
        { id: 'pack_50',   credits: 50,   priceEUR: 0.99,  label: '50 crédits',   popular: false, active: true, rcProductId: 'notaly_credits_50' },
        { id: 'pack_200',  credits: 200,  priceEUR: 2.99,  label: '200 crédits',  popular: true,  active: true, rcProductId: 'notaly_credits_200' },
        { id: 'pack_500',  credits: 500,  priceEUR: 5.99,  label: '500 crédits',  popular: false, active: true, rcProductId: 'notaly_credits_500' },
        { id: 'pack_1500', credits: 1500, priceEUR: 14.99, label: '1500 crédits', popular: false, active: true, rcProductId: 'notaly_credits_1500' },
      ],
      aiModels: { models: [], autoUpdate: false },
      batchCollector: { windowMs: 30000, adaptiveMin: 20, adaptiveMax: 5000, adaptiveBuffer: 1.3, emaAlpha: 0.3, rateBucketSec: 10, rateBuckets: 30, chunkSize: 20000, maxConcurrentChunks: 3 },
      adaptiveLearning: { hourlyAvg: new Array(24).fill(0), hourlyCount: new Array(24).fill(0), totalFlushes: 0 },
      externalApis: [],
      plugins: [
        { id: 'voice-input',        name: 'Saisie Vocale',        description: 'Ajouter des idées par la voix (Whisper)',     requiredPlan: 'starter' as const, enabled: true },
        { id: 'dream-mode',         name: 'Dream Mode',           description: 'Suggestions IA nocturnes personnalisées',     requiredPlan: 'pro' as const,     enabled: true },
        { id: 'companion',          name: 'Buddy Virtuel',        description: 'Compagnon de motivation avec système XP',     requiredPlan: 'free' as const,    enabled: true },
        { id: 'analytics-advanced', name: 'Analytics Avancés',    description: 'Statistiques détaillées et tendances',        requiredPlan: 'pro' as const,     enabled: true },
      ],
      skills: DEFAULT_SKILLS,
    });
  } else {
    const featureDefaults: Partial<IAppConfig['features']> = {
      marketRadarEnabled: true,
      marketRadarMinPlan: 'pro',
      marketRadarCronEnabled: false,
      marketRadarCronExpression: '0 * * * *',
    };
    let featureNeedsSave = false;
    for (const [key, value] of Object.entries(featureDefaults)) {
      if ((config.features as Record<string, unknown>)[key] === undefined) {
        (config.features as Record<string, unknown>)[key] = value;
        featureNeedsSave = true;
      }
    }

    // Auto-migrate: merge missing default skills into existing config
    const existingIds = new Set((config.skills ?? []).map((s: { id: string }) => s.id));
    const missing = DEFAULT_SKILLS.filter((s) => !existingIds.has(s.id));

    // Auto-migrate: backfill missing fields on existing skills from defaults
    let needsSave = missing.length > 0 || featureNeedsSave;
    const defaultMap = new Map(DEFAULT_SKILLS.map((s) => [s.id, s]));
    const SYNC_FIELDS = ['cronEnabled', 'cronExpression', 'model', 'mode', 'budgetMonthlyUSD', 'budgetPerUserDailyUSD', 'requiredPlan'] as const;
    for (const skill of (config.skills ?? []) as Array<Record<string, unknown>>) {
      const def = defaultMap.get(skill.id as string);
      if (!def) continue;
      // Backfill only truly missing fields (undefined/null) — never overwrite admin customizations
      for (const field of SYNC_FIELDS) {
        if ((skill[field] === undefined || skill[field] === null) && def[field] !== undefined) {
          skill[field] = def[field];
          needsSave = true;
        }
      }
      // (removed: one-time batch fix — no longer needed, admin can now set mode freely)
    }

    if (missing.length > 0) {
      config.skills = [...(config.skills ?? []), ...missing];
    }
    if (needsSave) {
      if (featureNeedsSave) config.markModified('features');
      config.markModified('skills');
      await config.save();
    }
  }
  return config;
};

export interface IAppConfigModel extends mongoose.Model<IAppConfig> {
  getConfig(): Promise<IAppConfig>;
}

export default mongoose.model<IAppConfig, IAppConfigModel>('AppConfig', appConfigSchema);
