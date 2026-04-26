/**
 * Suspicious Activity Types — Notaly
 * Adapted from VIERGE_PROJECT
 */

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';
export type AlertCategory = 
  | 'excessive_decryption'
  | 'mass_data_access'
  | 'failed_login_attempts'
  | 'suspicious_ip_change'
  | 'unusual_api_usage'
  | 'rapid_account_creation'
  | 'credit_fraud_pattern';

export interface SuspiciousAlert {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  userId: string;
  userName: string;
  userRole: string;
  title: string;
  description: string;
  count: number;
  threshold: number;
  timestamp: Date;
  windowStart: Date;
  windowEnd: Date;
  metadata?: Record<string, any>;
}

export interface AnalysisThresholds {
  decryption_per_hour: number;
  decryption_per_day: number;
  distinct_resources_per_hour: number;
  failed_login_per_hour: number;
  api_calls_per_minute: number;
  ip_changes_per_day: number;
  credits_purchase_per_day: number;
}

export const DEFAULT_THRESHOLDS: AnalysisThresholds = {
  decryption_per_hour: 50,
  decryption_per_day: 200,
  distinct_resources_per_hour: 100,
  failed_login_per_hour: 5,
  api_calls_per_minute: 120,
  ip_changes_per_day: 3,
  credits_purchase_per_day: 5,
};

export interface SuspiciousActivitySummary {
  totalAlerts: number;
  criticalAlerts: number;
  highAlerts: number;
  mediumAlerts: number;
  lowAlerts: number;
  affectedUsers: number;
  categories: Record<AlertCategory, number>;
  alerts: SuspiciousAlert[];
}

export interface UserRiskScore {
  userId: string;
  userName: string;
  riskScore: number; // 0-100
  riskLevel: 'normal' | 'elevated' | 'high' | 'critical';
  factors: Array<{ factor: string; score: number; description: string }>;
  recentAlerts: SuspiciousAlert[];
}
