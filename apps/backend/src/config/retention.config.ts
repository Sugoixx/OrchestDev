/**
 * Data Retention Policies — RGPD Notaly
 *
 * Source unique pour politiques de rétention des données.
 * OBLIGATION LÉGALE — Modification impacte la compliance légale.
 * Avant modifier : consulter conseil juridique, vérifier CNIL.
 */

export interface RetentionPolicy {
  collectionName: string;
  dataType: string;
  retentionDays: number;
  archiveBeforeDeletion: boolean;
  deleteAfterArchiveDays: number | null;
  query?: Record<string, any>;
  retentionDateField?: string;
}

/**
 * Per-field retention configuration (maximum durations).
 * Adapted for Notaly data model.
 */
export const FIELD_RETENTION_DEFAULTS: Record<string, number> = {
  // Identity — 1 year max
  name: 365,

  // Contact — 6 months max
  email: 180,

  // User content — 2 years max
  content: 730,

  // Behavioral data — 1 year max
  completions: 365,
};

/**
 * Min/max retention by legal basis (RGPD Art. 6).
 */
export const LEGAL_BASIS_RETENTION: Record<string, { minDays: number; maxDays: number; description: string }> = {
  consent: { minDays: 0, maxDays: 365, description: 'Consentement utilisateur (Art. 6.1.a)' },
  contract: { minDays: 0, maxDays: 3650, description: 'Exécution contractuelle (Art. 6.1.b)' },
  legal_obligation: { minDays: 365, maxDays: 3650, description: 'Obligation légale (Art. 6.1.c)' },
  legitimate_interest: { minDays: 0, maxDays: 1095, description: 'Intérêt légitime (Art. 6.1.f)' },
};

/**
 * Retention policies for each Notaly collection.
 */
export const RETENTION_POLICIES: RetentionPolicy[] = [
  // ─── User Profiles ─────────────────────────────────────────
  {
    collectionName: 'users',
    dataType: 'user_profile',
    retentionDays: 365, // 1 year after deletion (was 3 years)
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 90, // purge archive after 90 days
    query: { status: 'deleted' },
    retentionDateField: 'updatedAt',
  },

  // ─── Ideas (user thoughts) ─────────────────────────────────
  {
    collectionName: 'ideas',
    dataType: 'idea',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Habits ────────────────────────────────────────────────
  {
    collectionName: 'habits',
    dataType: 'habit',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Weekly Habits ─────────────────────────────────────────
  {
    collectionName: 'weeklyhabits',
    dataType: 'weekly_habit',
    retentionDays: 365 * 2,
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Activity Logs ─────────────────────────────────────────
  {
    collectionName: 'activity_logs',
    dataType: 'activity_log',
    retentionDays: 365, // 1 year
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    retentionDateField: 'timestamp',
  },

  // ─── RGPD Requests — Permanent Record ─────────────────────
  {
    collectionName: 'rgpd_requests',
    dataType: 'rgpd_request',
    retentionDays: 365 * 10,
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: null, // NEVER permanently delete (proof of compliance)
    retentionDateField: 'createdAt',
  },

  // ─── AI Jobs — Audit Trail ────────────────────────────────
  {
    collectionName: 'aijobs',
    dataType: 'ai_job',
    retentionDays: 365, // 1 year for billing audit
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 180, // Purge archive after 6 months
    retentionDateField: 'completedAt',
  },

  // ─── Conversations — User History ─────────────────────────
  {
    collectionName: 'conversations',
    dataType: 'conversation',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Coach Conversations ──────────────────────────────────
  {
    collectionName: 'coachconversations',
    dataType: 'coach_conversation',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── User API Keys ────────────────────────────────────────
  {
    collectionName: 'userapikeys',
    dataType: 'user_api_key',
    retentionDays: 90, // 90 days after deactivation
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { status: 'inactive' },
    retentionDateField: 'updatedAt',
  },

  // ─── Integrations ─────────────────────────────────────────
  {
    collectionName: 'integrations',
    dataType: 'integration',
    retentionDays: 180, // 180 days after deactivation
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { status: 'inactive' },
    retentionDateField: 'updatedAt',
  },

  // ─── Dream Results ────────────────────────────────────────
  {
    collectionName: 'dreamresults',
    dataType: 'dream_result',
    retentionDays: 365, // 1 year
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 180,
    retentionDateField: 'generatedAt',
  },

  // ─── AI Memories ──────────────────────────────────────────
  {
    collectionName: 'aimemories',
    dataType: 'ai_memory',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Notes ────────────────────────────────────────────────
  {
    collectionName: 'notes',
    dataType: 'note',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Projects ─────────────────────────────────────────────
  {
    collectionName: 'projects',
    dataType: 'project',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Daily Plans ──────────────────────────────────────────
  {
    collectionName: 'dailyplans',
    dataType: 'daily_plan',
    retentionDays: 365, // 1 year
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 180,
    retentionDateField: 'date',
  },

  // ─── Plan Templates ───────────────────────────────────────
  {
    collectionName: 'plantemplates',
    dataType: 'plan_template',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Meals ────────────────────────────────────────────────
  {
    collectionName: 'meals',
    dataType: 'meal',
    retentionDays: 365, // 1 year
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 180,
    retentionDateField: 'date',
  },

  // ─── Coach Applications ───────────────────────────────────
  {
    collectionName: 'coachapplications',
    dataType: 'coach_application',
    retentionDays: 365, // 1 year after decision
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 180,
    query: { status: { $in: ['approved', 'rejected'] } },
    retentionDateField: 'updatedAt',
  },

  // ─── Coach Insights ───────────────────────────────────────
  {
    collectionName: 'coachinsights',
    dataType: 'coach_insight',
    retentionDays: 180, // 6 months (AI-generated profiles)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    retentionDateField: 'generatedAt',
  },

  // ─── Coach Notes ──────────────────────────────────────────
  {
    collectionName: 'coachnotes',
    dataType: 'coach_note',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Messenger Conversations ──────────────────────────────
  {
    collectionName: 'messengerconversations',
    dataType: 'messenger_conversation',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Companions ───────────────────────────────────────────
  {
    collectionName: 'companions',
    dataType: 'companion',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── User Badges ──────────────────────────────────────────
  {
    collectionName: 'userbadges',
    dataType: 'user_badge',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'unlockedAt',
  },

  // ─── Credit Balances ──────────────────────────────────────
  {
    collectionName: 'creditbalances',
    dataType: 'credit_balance',
    retentionDays: 365 * 5, // 5 years for financial records
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365 * 2,
    retentionDateField: 'updatedAt',
  },

  // ─── Credit Transactions ──────────────────────────────────
  {
    collectionName: 'credittransactions',
    dataType: 'credit_transaction',
    retentionDays: 365 * 5, // 5 years for financial audit
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365 * 2,
    retentionDateField: 'createdAt',
  },

  // ─── Coupons ──────────────────────────────────────────────
  {
    collectionName: 'coupons',
    dataType: 'coupon',
    retentionDays: 365, // 1 year after expiration
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { validUntil: { $lt: new Date() } },
    retentionDateField: 'validUntil',
  },

  // ─── Coupon Redemptions ───────────────────────────────────
  {
    collectionName: 'couponredemptions',
    dataType: 'coupon_redemption',
    retentionDays: 365 * 3, // 3 years for marketing audit
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'createdAt',
  },

  // ─── Subscriptions ────────────────────────────────────────
  {
    collectionName: 'subscriptions',
    dataType: 'subscription',
    retentionDays: 365 * 5, // 5 years for billing records
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365 * 2,
    retentionDateField: 'updatedAt',
  },

  // ─── Notifications ────────────────────────────────────────
  {
    collectionName: 'notifications',
    dataType: 'notification',
    retentionDays: 90, // 90 days (already has TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    retentionDateField: 'sentAt',
  },

  // ─── Notification Logs ────────────────────────────────────
  {
    collectionName: 'notificationlogs',
    dataType: 'notification_log',
    retentionDays: 30, // 30 days (already has TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    retentionDateField: 'createdAt',
  },

  // ─── App Config ───────────────────────────────────────────
  {
    collectionName: 'appconfigs',
    dataType: 'app_config',
    retentionDays: 365 * 10, // 10 years (system configuration)
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: null, // Keep archive forever
    retentionDateField: 'updatedAt',
  },

  // ─── App Releases ─────────────────────────────────────────
  {
    collectionName: 'appreleases',
    dataType: 'app_release',
    retentionDays: 365 * 3, // 3 years (version history)
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'createdAt',
  },

  // ─── Publish Checklists ───────────────────────────────────
  {
    collectionName: 'publishchecklists',
    dataType: 'publish_checklist',
    retentionDays: 365 * 3, // 3 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Store Listings ───────────────────────────────────────
  {
    collectionName: 'storelistings',
    dataType: 'store_listing',
    retentionDays: 365 * 3, // 3 years
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365,
    retentionDateField: 'updatedAt',
  },

  // ─── Store Assets ─────────────────────────────────────────
  {
    collectionName: 'storeassets',
    dataType: 'store_asset',
    retentionDays: 365 * 2, // 2 years
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    retentionDateField: 'uploadedAt',
  },

  // ─── Service Keys ─────────────────────────────────────────
  {
    collectionName: 'servicekeys',
    dataType: 'service_key',
    retentionDays: 90, // 90 days after deactivation
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { status: 'inactive' },
    retentionDateField: 'updatedAt',
  },

  // ─── Trusted Devices ──────────────────────────────────────
  {
    collectionName: 'trusteddevices',
    dataType: 'trusted_device',
    retentionDays: 180, // 180 days after trust expires
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { trusted_until: { $lt: new Date() } },
    retentionDateField: 'trusted_until',
  },

  // ─── User Sessions ────────────────────────────────────────
  {
    collectionName: 'user_sessions',
    dataType: 'user_session',
    retentionDays: 30, // 30 days after expiration (already has TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { expires_at: { $lt: new Date() } },
    retentionDateField: 'expires_at',
  },

  // ─── MFA TOTP ─────────────────────────────────────────────
  {
    collectionName: 'mfa_totp',
    dataType: 'mfa_totp',
    retentionDays: 90, // 90 days after user deletion
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { user_id: { $exists: false } }, // Orphaned records
    retentionDateField: 'updatedAt',
  },

  // ─── MFA WebAuthn ─────────────────────────────────────────
  {
    collectionName: 'mfa_webauthn',
    dataType: 'mfa_webauthn',
    retentionDays: 90, // 90 days after user deletion
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { user_id: { $exists: false } }, // Orphaned records
    retentionDateField: 'updatedAt',
  },

  // ─── MFA Challenges ───────────────────────────────────────
  {
    collectionName: 'mfa_challenges',
    dataType: 'mfa_challenge',
    retentionDays: 1, // 1 day after expiration (already has 5min TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { expires_at: { $lt: new Date() } },
    retentionDateField: 'expires_at',
  },

  // ─── MFA Pending Logins ───────────────────────────────────
  {
    collectionName: 'mfa_pending_logins',
    dataType: 'mfa_pending_login',
    retentionDays: 1, // 1 day after expiration (already has 5min TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { expires_at: { $lt: new Date() } },
    retentionDateField: 'expires_at',
  },

  // ─── Mobile Bridge Sessions ───────────────────────────────
  {
    collectionName: 'mobile_bridge_sessions',
    dataType: 'mobile_bridge_session',
    retentionDays: 1, // 1 day after expiration (already has 5min TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { expires_at: { $lt: new Date() } },
    retentionDateField: 'expires_at',
  },

  // ─── Account Deletion Tokens ──────────────────────────────
  {
    collectionName: 'account_deletion_tokens',
    dataType: 'account_deletion_token',
    retentionDays: 2, // 2 days after expiration (already has 24h TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { expires_at: { $lt: new Date() } },
    retentionDateField: 'expires_at',
  },

  // ─── Password Reset Tokens ────────────────────────────────
  {
    collectionName: 'password_reset_tokens',
    dataType: 'password_reset_token',
    retentionDays: 2, // 2 days after expiration (already has 1h TTL)
    archiveBeforeDeletion: false,
    deleteAfterArchiveDays: null,
    query: { expires_at: { $lt: new Date() } },
    retentionDateField: 'expires_at',
  },

  // ─── Migrations ───────────────────────────────────────────
  {
    collectionName: 'migrations',
    dataType: 'migration',
    retentionDays: 365 * 5, // 5 years (system history)
    archiveBeforeDeletion: true,
    deleteAfterArchiveDays: 365 * 2,
    retentionDateField: 'createdAt',
  },
];

/** Cron schedule for retention job — Daily at 3 AM */
export const RETENTION_CRON_SCHEDULE = process.env.RETENTION_CRON || '0 3 * * *';

/** Batch size for archival operations */
export const RETENTION_BATCH_SIZE = 500;

/** Raw AI data (rawInput/rawOutput) retention — purge after 30 days */
export const AI_JOB_RAW_DATA_RETENTION_DAYS = 30;
