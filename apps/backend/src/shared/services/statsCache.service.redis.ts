/**
 * Stats Cache Service - Redis version (UPGRADED)
 *
 * Remplace le cache en mémoire par Redis pour:
 * - Meilleure performance
 * - Persistance (survit aux redémarrages)
 * - Partage entre instances (horizontal scaling)
 * - TTL plus longs
 */

import { getDb } from '../../config/mongo';
import { logger } from '../../config';
import { CacheService } from './cache.service';
import { REDIS_STATS_TTL } from '../../config/cache.config';
import { getDateOnly } from '../utils/date';

// TTLs centralisés dans config/cache.config.ts
const TTL = REDIS_STATS_TTL;

/**
 * Invalidate specific cache entries
 */
export function invalidateStatsCache(keys: string[]): void {
  keys.forEach(key => {
    CacheService.delete(`stats:${key}`);
  });
  logger.debug(`Redis stats cache invalidated: ${keys.join(', ')}`);
}

// Backward compat alias
export const invalidateCache = invalidateStatsCache;

/**
 * Invalidate all stats cache
 */
export function invalidateAllStatsCache(): void {
  CacheService.invalidate('stats:*');
  logger.debug('All Redis stats cache invalidated');
}

// Backward compat alias
export const invalidateAllCache = invalidateAllStatsCache;

/**
 * Get attendance by hour stats (Redis cached)
 */
export async function getAttendanceByHour(): Promise<any[]> {
  const cacheKey = 'attendanceByHour';

  // Essayer le cache
  const cached = await CacheService.getStats(cacheKey);
  if (cached) {
    logger.debug(`✅ Cache HIT: ${cacheKey}`);
    return cached;
  }

  logger.debug(`❌ Cache MISS: ${cacheKey}, calculating...`);

  const db = getDb();
  const today = getDateOnly();

  try {
    const attendances = await db.collection('attendance')
      .find({ date: today })
      .toArray();

    // Calculate entries/exits by hour
    const hourlyData: Record<number, { entries: number; exits: number }> = {};

    // Initialize hours 7-19
    for (let h = 7; h <= 19; h++) {
      hourlyData[h] = { entries: 0, exits: 0 };
    }

    attendances.forEach((att: any) => {
      if (att.check_in_time) {
        const hour = parseInt(att.check_in_time.split(':')[0]);
        if (hourlyData[hour]) hourlyData[hour].entries++;
      }
      if (att.check_out_time) {
        const hour = parseInt(att.check_out_time.split(':')[0]);
        if (hourlyData[hour]) hourlyData[hour].exits++;
      }
    });

    const result = Object.entries(hourlyData).map(([hour, data]) => ({
      time: `${hour}h`,
      entries: data.entries,
      exits: data.exits,
    }));

    // Sauver dans Redis
    await CacheService.cacheStats(cacheKey, result);

    return result;
  } catch (error) {
    logger.error('Error calculating attendance by hour:', error);
    return [];
  }
}

/**
 * Get weekly trends (Redis cached)
 */
export async function getWeeklyTrends(): Promise<any[]> {
  const cacheKey = 'weeklyTrends';

  const cached = await CacheService.getStats(cacheKey);
  if (cached) {
    logger.debug(`✅ Cache HIT: ${cacheKey}`);
    return cached;
  }

  logger.debug(`❌ Cache MISS: ${cacheKey}, calculating...`);

  const db = getDb();

  try {
    // Get last 7 days
    const days = [];
    const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = getDateOnly(date);

      const attendances = await db.collection('attendance')
        .find({ date: dateStr })
        .toArray();

      const presence = attendances.filter((a: any) => a.check_in_time && !a.marked_absent_by).length;
      const expected = attendances.length;

      days.push({
        day: dayNames[date.getDay()],
        presence,
        expected,
        activities: Math.floor(presence * 0.8),
      });
    }

    await CacheService.cacheStats(cacheKey, days);
    return days;
  } catch (error) {
    logger.error('Error calculating weekly trends:', error);
    return [];
  }
}

/**
 * Get section distribution (Redis cached)
 */
export async function getSectionDistribution(): Promise<any[]> {
  const cacheKey = 'sectionDistribution';

  const cached = await CacheService.getStats(cacheKey);
  if (cached) {
    logger.debug(`✅ Cache HIT: ${cacheKey}`);
    return cached;
  }

  logger.debug(`❌ Cache MISS: ${cacheKey}, calculating...`);

  const db = getDb();

  try {
    const children = await db.collection('children')
      .find({ status: 'active' })
      .toArray();

    const sectionColors: Record<string, string> = {
      'Bébés': '#a78bfa',
      'Moyens': '#60a5fa',
      'Grands': '#34d399',
      'Non assigné': '#9ca3af',
    };

    const sectionCounts: Record<string, number> = {};

    children.forEach((child: any) => {
      const section = child.section || 'Non assigné';
      sectionCounts[section] = (sectionCounts[section] || 0) + 1;
    });

    const result = Object.entries(sectionCounts).map(([name, value]) => ({
      name,
      value,
      color: sectionColors[name] || '#9ca3af',
    }));

    await CacheService.cacheStats(cacheKey, result);
    return result;
  } catch (error) {
    logger.error('Error calculating section distribution:', error);
    return [];
  }
}

/**
 * Get today's attendance records (Redis cached)
 */
export async function getTodayAttendance(): Promise<any[]> {
  const today = getDateOnly();
  const cacheKey = `todayAttendance:${today}`;

  const cached = await CacheService.getStats(cacheKey);
  if (cached) {
    logger.debug(`✅ Cache HIT: ${cacheKey}`);
    return cached;
  }

  logger.debug(`❌ Cache MISS: ${cacheKey}, fetching...`);

  const db = getDb();

  try {
    const attendances = await db.collection('attendance')
      .find({ date: today })
      .toArray();

    await CacheService.cacheStats(cacheKey, attendances);
    return attendances;
  } catch (error) {
    logger.error('Error fetching today attendance:', error);
    return [];
  }
}

/**
 * Get staff present today count (Redis cached)
 */
export async function getStaffPresentToday(): Promise<number> {
  const today = getDateOnly();
  const cacheKey = `staffPresent:${today}`;

  const cached = await CacheService.getStats(cacheKey);
  if (cached !== null) {
    logger.debug(`✅ Cache HIT: ${cacheKey}`);
    return cached;
  }

  logger.debug(`❌ Cache MISS: ${cacheKey}, counting...`);

  const db = getDb();

  try {
    const staffSchedules = await db.collection('staff_schedules')
      .find({ date: today, status: 'present', presence_type: { $ne: 'bureau' } })
      .toArray();

    const count = staffSchedules.length;
    await CacheService.cacheStats(cacheKey, count);
    return count;
  } catch (error) {
    logger.error('Error counting staff present:', error);
    return 0;
  }
}

/**
 * Get children with their approved schedules (Redis cached)
 */
export async function getChildrenWithSchedules(): Promise<any[]> {
  const cacheKey = 'childrenWithSchedules';

  const cached = await CacheService.getStats(cacheKey);
  if (cached) {
    logger.debug(`✅ Cache HIT: ${cacheKey}`);
    return cached;
  }

  logger.debug(`❌ Cache MISS: ${cacheKey}, fetching...`);

  const db = getDb();

  try {
    const children = await db.collection('children')
      .find({ status: 'active' })
      .toArray();

    const childSchedules = await db.collection('child_schedules')
      .find({ status: 'approved' })
      .toArray();

    // Map schedules by child_id
    const scheduleMap = new Map();
    childSchedules.forEach((schedule: any) => {
      scheduleMap.set(schedule.child_id, schedule);
    });

    const result = children.map((child: any) => ({
      ...child,
      approvedSchedule: scheduleMap.get(child.child_id) || null,
    }));

    await CacheService.cacheStats(cacheKey, result);
    return result;
  } catch (error) {
    logger.error('Error fetching children with schedules:', error);
    return [];
  }
}

/**
 * Get all dashboard stats (bundled, Redis cached)
 * Cette fonction est appelée par le dashboard - CRITIQUE pour perf
 */
export async function getDashboardStats(): Promise<{
  attendanceByHour: any[];
  weeklyTrends: any[];
  sectionDistribution: any[];
  todayAttendance: any[];
  staffPresentToday: number;
  childrenWithSchedules: any[];
}> {
  const startTime = Date.now();

  // Exécuter en parallèle (Promise.all)
  const [
    attendanceByHour,
    weeklyTrends,
    sectionDistribution,
    todayAttendance,
    staffPresentToday,
    childrenWithSchedules,
  ] = await Promise.all([
    getAttendanceByHour(),
    getWeeklyTrends(),
    getSectionDistribution(),
    getTodayAttendance(),
    getStaffPresentToday(),
    getChildrenWithSchedules(),
  ]);

  const duration = Date.now() - startTime;
  logger.info(`📊 Dashboard stats computed in ${duration}ms`);

  return {
    attendanceByHour,
    weeklyTrends,
    sectionDistribution,
    todayAttendance,
    staffPresentToday,
    childrenWithSchedules,
  };
}

export default {
  invalidateCache,
  invalidateAllCache,
  getAttendanceByHour,
  getWeeklyTrends,
  getSectionDistribution,
  getTodayAttendance,
  getStaffPresentToday,
  getChildrenWithSchedules,
  getDashboardStats,
};
