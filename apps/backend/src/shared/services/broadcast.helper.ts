/**
 * WebSocket Broadcast Helpers
 * 
 * Utility functions to easily broadcast updates after mutations
 * and invalidate related caches
 */

import { broadcastCollectionUpdate, CollectionName, sendToUsers } from './websocket.service';
// ⚠️ IMPORTANT: utiliser la version Redis (même source que stats.service.ts)
// L'ancienne version in-memory causait un split brain avec les stats
import { invalidateStatsCache } from './statsCache.service.redis';
import { invalidateHttpCache } from '../middlewares/cache.middleware';

type StatsKey = 'attendanceByHour' | 'weeklyTrends' | 'sectionDistribution' | 
                'staffPresentToday' | 'todayAttendance' | 'childrenWithSchedules';

// Mapping of collections to their related stats cache keys
const collectionToCacheKeys: Record<string, StatsKey[]> = {
  children: ['sectionDistribution', 'childrenWithSchedules'],
  attendances: ['attendanceByHour', 'todayAttendance', 'weeklyTrends'],
  staff_schedules: ['staffPresentToday'],
  users: [],
  inscriptions: [],
  notifications: [],
  child_schedules: ['childrenWithSchedules'],
  invoices: [],
  photos: [],
  messages: [],
  daily_logs: [],
  recruitment_offers: [],
  recruitment_candidates: [],
  recruitment_contracts: [],
  recruitment_templates: [],
  recruitment_payrolls: [],
  child_contracts: [],
  parent_financial_info: [],
  staff_documents: [],
};

// Mapping of collections to HTTP cache key patterns to invalidate
const collectionToHttpCachePatterns: Record<string, string[]> = {
  children: ['children*', 'stats*'],
  attendances: ['attendance*', 'stats*'],
  staff_schedules: ['staff*', 'stats*'],
  users: ['users*'],
  inscriptions: ['inscriptions*', 'stats*'],
  notifications: ['notifications*'],
  child_schedules: ['schedules*', 'stats*'],
  child_contracts: ['contracts*', 'stats*'],
  parent_financial_info: ['financial*', 'stats*'],
  invoices: ['invoices*', 'stats*'],
  photos: ['photos*', 'albums*'],
  messages: ['messages*', 'conversations*'],
  daily_logs: ['daily-logs*', 'transmissions*'],
  recruitment_offers: ['recruitment*'],
  recruitment_candidates: ['recruitment*'],
  recruitment_contracts: ['recruitment*'],
  recruitment_templates: ['recruitment*'],
  recruitment_payrolls: ['recruitment*'],
  staff_documents: ['staff-documents*', 'staff*'],
};

/**
 * Broadcast a collection update and invalidate ALL cache layers:
 * - Stats cache (Redis) — used by stats.service.ts
 * - HTTP response cache (LRU) — used by cache.middleware.ts
 */
export function broadcastAndInvalidate(
  collection: CollectionName,
  action: 'create' | 'update' | 'delete',
  documentId?: string,
  data?: any
): void {
  // Broadcast the update to all WebSocket clients
  broadcastCollectionUpdate(collection, action, documentId, data);
  
  // 1. Invalidate stats cache (Redis)
  const cacheKeys = collectionToCacheKeys[collection];
  if (cacheKeys && cacheKeys.length > 0) {
    invalidateStatsCache(cacheKeys);
  }
  
  // 2. Invalidate HTTP response cache (LRU)
  const httpPatterns = collectionToHttpCachePatterns[collection];
  if (httpPatterns && httpPatterns.length > 0) {
    for (const pattern of httpPatterns) {
      invalidateHttpCache(pattern).catch(() => {});
    }
  }
}

/**
 * Helper for child mutations
 */
export function broadcastChildUpdate(
  action: 'create' | 'update' | 'delete',
  childId: string,
  data?: any
): void {
  broadcastAndInvalidate('children', action, childId, data);
}

/**
 * Helper for attendance mutations
 */
export function broadcastAttendanceUpdate(
  action: 'create' | 'update' | 'delete',
  attendanceId: string,
  data?: any
): void {
  broadcastAndInvalidate('attendances', action, attendanceId, data);
}

/**
 * Helper for inscription mutations
 */
export function broadcastInscriptionUpdate(
  action: 'create' | 'update' | 'delete',
  inscriptionId: string,
  data?: any
): void {
  broadcastAndInvalidate('inscriptions', action, inscriptionId, data);
}

/**
 * Helper for notification mutations
 * Sends only to targeted users (user_ids) instead of broadcasting to everyone
 */
export function broadcastNotificationUpdate(
  action: 'create' | 'update' | 'delete',
  notificationId: string,
  data?: any
): void {
  // Extract user_ids from notification data
  const userIds: string[] = data?.user_ids || [];
  
  if (userIds.length > 0) {
    // Send only to targeted users via their user-specific rooms
    const event = {
      collection: 'notifications' as CollectionName,
      action,
      documentId: notificationId,
      data,
      timestamp: new Date().toISOString(),
    };
    sendToUsers(userIds, 'collection_updated', event);
  } else {
    // Fallback to broadcast (e.g., for 'mark all as read' which affects only the requesting user)
    broadcastAndInvalidate('notifications', action, notificationId, data);
  }
}

/**
 * Helper for user mutations
 */
export function broadcastUserUpdate(
  action: 'create' | 'update' | 'delete',
  userId: string,
  data?: any
): void {
  broadcastAndInvalidate('users', action, userId, data);
}

/**
 * Helper for child schedule mutations
 */
export function broadcastScheduleUpdate(
  action: 'create' | 'update' | 'delete',
  scheduleId: string,
  data?: any
): void {
  broadcastAndInvalidate('child_schedules', action, scheduleId, data);
}

/**
 * Helper for recruitment offer mutations
 */
export function broadcastRecruitmentOfferUpdate(
  action: 'create' | 'update' | 'delete',
  offerId: string,
  data?: any
): void {
  broadcastAndInvalidate('recruitment_offers', action, offerId, data);
}

/**
 * Helper for recruitment candidate mutations
 */
export function broadcastRecruitmentCandidateUpdate(
  action: 'create' | 'update' | 'delete',
  candidateId: string,
  data?: any
): void {
  broadcastAndInvalidate('recruitment_candidates', action, candidateId, data);
}

/**
 * Helper for recruitment contract mutations
 */
export function broadcastRecruitmentContractUpdate(
  action: 'create' | 'update' | 'delete',
  contractId: string,
  data?: any
): void {
  broadcastAndInvalidate('recruitment_contracts', action, contractId, data);
}

/**
 * Helper for recruitment template mutations
 */
export function broadcastRecruitmentTemplateUpdate(
  action: 'create' | 'update' | 'delete',
  templateId: string,
  data?: any
): void {
  broadcastAndInvalidate('recruitment_templates', action, templateId, data);
}

/**
 * Helper for recruitment payroll mutations
 */
export function broadcastRecruitmentPayrollUpdate(
  action: 'create' | 'update' | 'delete',
  payrollId: string,
  data?: any
): void {
  broadcastAndInvalidate('recruitment_payrolls', action, payrollId, data);
}

/**
 * Helper for child contract mutations
 */
export function broadcastChildContractUpdate(
  action: 'create' | 'update' | 'delete',
  contractId: string,
  data?: any
): void {
  broadcastAndInvalidate('child_contracts', action, contractId, data);
}

/**
 * Helper for parent financial info mutations
 */
export function broadcastFinancialInfoUpdate(
  action: 'create' | 'update' | 'delete',
  familyId: string,
  data?: any
): void {
  broadcastAndInvalidate('parent_financial_info', action, familyId, data);
}

/**
 * Helper for staff document mutations
 */
export function broadcastStaffDocumentUpdate(
  action: 'create' | 'update' | 'delete',
  documentId: string,
  data?: any
): void {
  broadcastAndInvalidate('staff_documents', action, documentId, data);
}

/**
 * Helper for invoice mutations
 */
export function broadcastInvoiceUpdate(
  action: 'create' | 'update' | 'delete',
  invoiceId: string,
  data?: any
): void {
  broadcastAndInvalidate('invoices', action, invoiceId, data);
}

/**
 * Helper for message/conversation mutations
 */
export function broadcastMessageUpdate(
  action: 'create' | 'update' | 'delete',
  conversationId: string,
  data?: any
): void {
  broadcastAndInvalidate('messages', action, conversationId, data);
}

/**
 * Helper for daily log mutations
 */
export function broadcastDailyLogUpdate(
  action: 'create' | 'update' | 'delete',
  logId: string,
  data?: any
): void {
  broadcastAndInvalidate('daily_logs', action, logId, data);
}

/**
 * Helper for photo mutations
 */
export function broadcastPhotoUpdate(
  action: 'create' | 'update' | 'delete',
  photoId: string,
  data?: any
): void {
  broadcastAndInvalidate('photos', action, photoId, data);
}

/**
 * Helper for staff schedule mutations
 */
export function broadcastStaffScheduleUpdate(
  action: 'create' | 'update' | 'delete',
  scheduleId: string,
  data?: any
): void {
  broadcastAndInvalidate('staff_schedules', action, scheduleId, data);
}

export default {
  broadcastAndInvalidate,
  broadcastChildUpdate,
  broadcastAttendanceUpdate,
  broadcastInscriptionUpdate,
  broadcastNotificationUpdate,
  broadcastUserUpdate,
  broadcastScheduleUpdate,
  broadcastChildContractUpdate,
  broadcastFinancialInfoUpdate,
  broadcastStaffDocumentUpdate,
  broadcastInvoiceUpdate,
  broadcastMessageUpdate,
  broadcastDailyLogUpdate,
  broadcastPhotoUpdate,
  broadcastStaffScheduleUpdate,
  broadcastRecruitmentOfferUpdate,
  broadcastRecruitmentCandidateUpdate,
  broadcastRecruitmentContractUpdate,
  broadcastRecruitmentTemplateUpdate,
  broadcastRecruitmentPayrollUpdate,
};
