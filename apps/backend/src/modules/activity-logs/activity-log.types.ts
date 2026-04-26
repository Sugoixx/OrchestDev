import { Types } from 'mongoose';

/**
 * Activity Logs Module — Types & Interfaces
 * Notaly adaptation from VIERGE_PROJECT
 */

export interface ActivityLog {
  userId: Types.ObjectId;
  userName: string;
  userRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details: Record<string, any>;
  timestamp: Date;
  ipAddress?: string;
  status: 'success' | 'error';
  errorMessage?: string;
}

export interface ActivityLogFilters {
  userId?: string;
  resourceType?: string;
  action?: string;
  startDate?: Date;
  endDate?: Date;
  status?: 'success' | 'error';
}

export const RESOURCE_TYPES = [
  'user',
  'habit',
  'idea',
  'note',
  'project',
  'daily_plan',
  'ai_job',
  'ai_chat',
  'subscription',
  'credit_transaction',
  'notification',
  'config',
] as const;

export type ResourceType = typeof RESOURCE_TYPES[number];

export const LOG_ACTIONS = [
  // Auth
  'auth_login',
  'auth_logout',
  'auth_register',
  'auth_mfa_enable',
  'auth_mfa_disable',
  'auth_webauthn_register',
  'auth_webauthn_verify',
  'auth_password_reset',
  
  // CRUD operations
  'create',
  'read',
  'update',
  'delete',
  'bulk_delete',
  
  // RGPD
  'rgpd_decrypt_view',
  'rgpd_export_data',
  'rgpd_anonymize',
  'rgpd_delete_account',
  
  // AI operations
  'ai_job_create',
  'ai_job_complete',
  'ai_chat_message',
  'ai_deploy',
  
  // Admin
  'admin_config_update',
  'admin_user_suspend',
  'admin_user_unsuspend',
  'admin_credits_adjust',
  'admin_message_sent',
  
  // Subscriptions
  'subscription_create',
  'subscription_update',
  'subscription_cancel',
  
  // Credits
  'credits_purchase',
  'credits_deduct',
  'credits_refund',
] as const;

export type LogAction = typeof LOG_ACTIONS[number];
