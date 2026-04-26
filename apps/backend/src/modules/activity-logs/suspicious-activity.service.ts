/**
 * Suspicious Activity Analyzer Service — Notaly
 * Détecte les comportements suspects dans les activity logs
 * Adapted from VIERGE_PROJECT
 */

import crypto from 'crypto';
import ActivityLog from './activity-log.model.js';
import User from '../../models/User.js';
import CreditTransaction from '../../models/CreditTransaction.js';
import Session from '../../models/Session.js';
import { decrypt } from '../../shared/utils/encryption.js';
import type {
  SuspiciousAlert,
  AnalysisThresholds,
  SuspiciousActivitySummary,
  UserRiskScore,
  AlertSeverity,
  AlertCategory,
  DEFAULT_THRESHOLDS,
} from './suspicious-activity.types.js';

/* ===== HELPERS ===== */

function generateAlertId(category: string, userId: string, distinctKey: string = ''): string {
  const input = `${category}:${userId}:${distinctKey}`;
  return crypto.createHash('sha256').update(input).digest('hex').substring(0, 16);
}

function getSeverity(ratio: number): AlertSeverity {
  if (ratio >= 3) return 'critical';
  if (ratio >= 2) return 'high';
  if (ratio >= 1.5) return 'medium';
  return 'low';
}

function getRiskLevel(score: number): 'normal' | 'elevated' | 'high' | 'critical' {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'elevated';
  return 'normal';
}

/* ===== DETECTION: Excessive RGPD Decryption ===== */

async function detectExcessiveDecryption(
  windowStart: Date,
  windowEnd: Date,
  thresholds: AnalysisThresholds,
  userId?: string
): Promise<SuspiciousAlert[]> {
  const alerts: SuspiciousAlert[] = [];
  
  const match: any = {
    action: 'rgpd_decrypt_view',
    timestamp: { $gte: windowStart, $lte: windowEnd },
    status: 'success',
  };
  if (userId) match.userId = userId;
  
  // Hourly check
  const hourlyResults = await ActivityLog.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          userId: '$userId',
          hour: { $dateToString: { format: '%Y-%m-%dT%H', date: '$timestamp' } },
        },
        userName: { $first: '$userName' },
        userRole: { $first: '$userRole' },
        count: { $sum: 1 },
        firstTs: { $min: '$timestamp' },
        lastTs: { $max: '$timestamp' },
        resourceTypes: { $addToSet: '$resourceType' },
      },
    },
    { $match: { count: { $gte: thresholds.decryption_per_hour } } },
    { $sort: { count: -1 } },
  ]);
  
  for (const r of hourlyResults) {
    const ratio = r.count / thresholds.decryption_per_hour;
    alerts.push({
      id: generateAlertId('excessive_decryption_hourly', r._id.userId.toString(), r._id.hour),
      category: 'excessive_decryption',
      severity: getSeverity(ratio),
      userId: r._id.userId.toString(),
      userName: r.userName,
      userRole: r.userRole,
      title: `Déchiffrements excessifs (${r.count} en 1h)`,
      description: `L'utilisateur ${r.userName} a déchiffré ${r.count} champs en une heure (seuil: ${thresholds.decryption_per_hour}). Types: ${r.resourceTypes.join(', ')}.`,
      count: r.count,
      threshold: thresholds.decryption_per_hour,
      timestamp: r.lastTs,
      windowStart: r.firstTs,
      windowEnd: r.lastTs,
    });
  }
  
  return alerts;
}

/* ===== DETECTION: Mass Data Access ===== */

async function detectMassDataAccess(
  windowStart: Date,
  windowEnd: Date,
  thresholds: AnalysisThresholds,
  userId?: string
): Promise<SuspiciousAlert[]> {
  const alerts: SuspiciousAlert[] = [];
  
  const match: any = {
    timestamp: { $gte: windowStart, $lte: windowEnd },
    resourceId: { $exists: true, $ne: null },
  };
  if (userId) match.userId = userId;
  
  const results = await ActivityLog.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          userId: '$userId',
          hour: { $dateToString: { format: '%Y-%m-%dT%H', date: '$timestamp' } },
        },
        userName: { $first: '$userName' },
        userRole: { $first: '$userRole' },
        distinctResources: { $addToSet: '$resourceId' },
        firstTs: { $min: '$timestamp' },
        lastTs: { $max: '$timestamp' },
      },
    },
    {
      $addFields: {
        distinctCount: { $size: '$distinctResources' },
      },
    },
    { $match: { distinctCount: { $gte: thresholds.distinct_resources_per_hour } } },
    { $sort: { distinctCount: -1 } },
  ]);
  
  for (const r of results) {
    const ratio = r.distinctCount / thresholds.distinct_resources_per_hour;
    alerts.push({
      id: generateAlertId('mass_data_access', r._id.userId.toString(), r._id.hour),
      category: 'mass_data_access',
      severity: getSeverity(ratio),
      userId: r._id.userId.toString(),
      userName: r.userName,
      userRole: r.userRole,
      title: `Accès massif (${r.distinctCount} ressources)`,
      description: `Accès à ${r.distinctCount} ressources distinctes en 1h (seuil: ${thresholds.distinct_resources_per_hour}).`,
      count: r.distinctCount,
      threshold: thresholds.distinct_resources_per_hour,
      timestamp: r.lastTs,
      windowStart: r.firstTs,
      windowEnd: r.lastTs,
    });
  }
  
  return alerts;
}

/* ===== DETECTION: Failed Login Attempts ===== */

async function detectFailedLogins(
  windowStart: Date,
  windowEnd: Date,
  thresholds: AnalysisThresholds,
  userId?: string
): Promise<SuspiciousAlert[]> {
  const alerts: SuspiciousAlert[] = [];
  
  const match: any = {
    action: 'auth_login',
    status: 'error',
    timestamp: { $gte: windowStart, $lte: windowEnd },
  };
  if (userId) match.userId = userId;
  
  const results = await ActivityLog.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          userId: '$userId',
          hour: { $dateToString: { format: '%Y-%m-%dT%H', date: '$timestamp' } },
        },
        userName: { $first: '$userName' },
        userRole: { $first: '$userRole' },
        count: { $sum: 1 },
        ips: { $addToSet: '$ipAddress' },
        firstTs: { $min: '$timestamp' },
        lastTs: { $max: '$timestamp' },
      },
    },
    { $match: { count: { $gte: thresholds.failed_login_per_hour } } },
    { $sort: { count: -1 } },
  ]);
  
  for (const r of results) {
    const ratio = r.count / thresholds.failed_login_per_hour;
    alerts.push({
      id: generateAlertId('failed_login_attempts', r._id.userId.toString(), r._id.hour),
      category: 'failed_login_attempts',
      severity: getSeverity(ratio),
      userId: r._id.userId.toString(),
      userName: r.userName,
      userRole: r.userRole,
      title: `Tentatives connexion échouées (${r.count})`,
      description: `${r.count} tentatives de connexion échouées en 1h depuis ${r.ips.length} IP(s) différentes (seuil: ${thresholds.failed_login_per_hour}).`,
      count: r.count,
      threshold: thresholds.failed_login_per_hour,
      timestamp: r.lastTs,
      windowStart: r.firstTs,
      windowEnd: r.lastTs,
      metadata: { ips: r.ips },
    });
  }
  
  return alerts;
}

/* ===== DETECTION: Suspicious IP Changes ===== */

async function detectSuspiciousIpChanges(
  windowStart: Date,
  windowEnd: Date,
  thresholds: AnalysisThresholds,
  userId?: string
): Promise<SuspiciousAlert[]> {
  const alerts: SuspiciousAlert[] = [];
  
  const match: any = {
    timestamp: { $gte: windowStart, $lte: windowEnd },
    ipAddress: { $exists: true, $ne: null },
  };
  if (userId) match.userId = userId;
  
  const results = await Session.aggregate([
    { $match: { createdAt: { $gte: windowStart, $lte: windowEnd } } },
    {
      $group: {
        _id: '$userId',
        ips: { $addToSet: '$ipAddress' },
        sessions: { $sum: 1 },
      },
    },
    {
      $addFields: {
        ipCount: { $size: '$ips' },
      },
    },
    { $match: { ipCount: { $gte: thresholds.ip_changes_per_day } } },
  ]);
  
  for (const r of results) {
    const user = await User.findById(r._id).select('name email role').lean();
    if (!user) continue;
    
    const ratio = r.ipCount / thresholds.ip_changes_per_day;
    alerts.push({
      id: generateAlertId('suspicious_ip_change', r._id.toString()),
      category: 'suspicious_ip_change',
      severity: getSeverity(ratio),
      userId: r._id.toString(),
      userName: user.name,
      userRole: user.role,
      title: `Multiples IPs (${r.ipCount} IPs)`,
      description: `${r.ipCount} adresses IP différentes en 24h (${r.sessions} sessions, seuil: ${thresholds.ip_changes_per_day}).`,
      count: r.ipCount,
      threshold: thresholds.ip_changes_per_day,
      timestamp: windowEnd,
      windowStart,
      windowEnd,
      metadata: { ips: r.ips },
    });
  }
  
  return alerts;
}

/* ===== DETECTION: Credit Fraud Pattern ===== */

async function detectCreditFraud(
  windowStart: Date,
  windowEnd: Date,
  thresholds: AnalysisThresholds,
  userId?: string
): Promise<SuspiciousAlert[]> {
  const alerts: SuspiciousAlert[] = [];
  
  const match: any = {
    type: 'purchase',
    createdAt: { $gte: windowStart, $lte: windowEnd },
  };
  if (userId) match.userId = userId;
  
  const results = await CreditTransaction.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$userId',
        purchases: { $sum: 1 },
        totalCredits: { $sum: '$amount' },
        firstPurchase: { $min: '$createdAt' },
        lastPurchase: { $max: '$createdAt' },
      },
    },
    { $match: { purchases: { $gte: thresholds.credits_purchase_per_day } } },
  ]);
  
  for (const r of results) {
    const user = await User.findById(r._id).select('name email role').lean();
    if (!user) continue;
    
    const ratio = r.purchases / thresholds.credits_purchase_per_day;
    alerts.push({
      id: generateAlertId('credit_fraud_pattern', r._id.toString()),
      category: 'credit_fraud_pattern',
      severity: getSeverity(ratio),
      userId: r._id.toString(),
      userName: user.name,
      userRole: user.role,
      title: `Achats suspects (${r.purchases} achats)`,
      description: `${r.purchases} achats de crédits en 24h (${r.totalCredits} crédits, seuil: ${thresholds.credits_purchase_per_day}). Possible fraude.`,
      count: r.purchases,
      threshold: thresholds.credits_purchase_per_day,
      timestamp: r.lastPurchase,
      windowStart: r.firstPurchase,
      windowEnd: r.lastPurchase,
    });
  }
  
  return alerts;
}

/* ===== MAIN ANALYSIS ===== */

export async function analyzeSuspiciousActivity(
  windowHours: number = 24,
  thresholds: AnalysisThresholds = { decryption_per_hour: 50, decryption_per_day: 200, distinct_resources_per_hour: 100, failed_login_per_hour: 5, api_calls_per_minute: 120, ip_changes_per_day: 3, credits_purchase_per_day: 5 },
  userId?: string
): Promise<SuspiciousActivitySummary> {
  const windowEnd = new Date();
  const windowStart = new Date(windowEnd.getTime() - windowHours * 3600000);
  
  const [
    decryptionAlerts,
    massAccessAlerts,
    failedLoginAlerts,
    ipChangeAlerts,
    creditFraudAlerts,
  ] = await Promise.all([
    detectExcessiveDecryption(windowStart, windowEnd, thresholds, userId),
    detectMassDataAccess(windowStart, windowEnd, thresholds, userId),
    detectFailedLogins(windowStart, windowEnd, thresholds, userId),
    detectSuspiciousIpChanges(windowStart, windowEnd, thresholds, userId),
    detectCreditFraud(windowStart, windowEnd, thresholds, userId),
  ]);
  
  const allAlerts = [
    ...decryptionAlerts,
    ...massAccessAlerts,
    ...failedLoginAlerts,
    ...ipChangeAlerts,
    ...creditFraudAlerts,
  ];
  
  // Count by severity
  let critical = 0, high = 0, medium = 0, low = 0;
  for (const alert of allAlerts) {
    if (alert.severity === 'critical') critical++;
    else if (alert.severity === 'high') high++;
    else if (alert.severity === 'medium') medium++;
    else low++;
  }
  
  // Count by category
  const categories: any = {};
  for (const alert of allAlerts) {
    categories[alert.category] = (categories[alert.category] || 0) + 1;
  }
  
  // Affected users
  const affectedUserIds = new Set(allAlerts.map((a) => a.userId));
  
  return {
    totalAlerts: allAlerts.length,
    criticalAlerts: critical,
    highAlerts: high,
    mediumAlerts: medium,
    lowAlerts: low,
    affectedUsers: affectedUserIds.size,
    categories,
    alerts: allAlerts.sort((a, b) => {
      const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      return severityOrder[b.severity] - severityOrder[a.severity];
    }),
  };
}

/* ===== USER RISK SCORING ===== */

export async function calculateUserRiskScore(userId: string): Promise<UserRiskScore> {
  const summary = await analyzeSuspiciousActivity(168, { decryption_per_hour: 50, decryption_per_day: 200, distinct_resources_per_hour: 100, failed_login_per_hour: 5, api_calls_per_minute: 120, ip_changes_per_day: 3, credits_purchase_per_day: 5 }, userId); // 7 days
  
  const user = await User.findById(userId).select('name').lean();
  const userName = user?.name || 'Unknown';
  
  let riskScore = 0;
  const factors: Array<{ factor: string; score: number; description: string }> = [];
  
  // Critical alerts: +30 each
  if (summary.criticalAlerts > 0) {
    const score = summary.criticalAlerts * 30;
    riskScore += score;
    factors.push({
      factor: 'critical_alerts',
      score,
      description: `${summary.criticalAlerts} alerte(s) critique(s)`,
    });
  }
  
  // High alerts: +15 each
  if (summary.highAlerts > 0) {
    const score = summary.highAlerts * 15;
    riskScore += score;
    factors.push({
      factor: 'high_alerts',
      score,
      description: `${summary.highAlerts} alerte(s) haute(s)`,
    });
  }
  
  // Medium alerts: +5 each
  if (summary.mediumAlerts > 0) {
    const score = summary.mediumAlerts * 5;
    riskScore += score;
    factors.push({
      factor: 'medium_alerts',
      score,
      description: `${summary.mediumAlerts} alerte(s) moyenne(s)`,
    });
  }
  
  // Cap at 100
  riskScore = Math.min(100, riskScore);
  
  return {
    userId,
    userName,
    riskScore,
    riskLevel: getRiskLevel(riskScore),
    factors,
    recentAlerts: summary.alerts.slice(0, 5),
  };
}
