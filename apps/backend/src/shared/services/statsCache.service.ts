/**
 * Stats Cache Service - In-memory cache for expensive statistics
 * 
 * Caches computed statistics to avoid recalculating on every request.
 * Cache is invalidated when underlying data changes.
 */

import { getDb } from '../../config/mongo';
import { logger } from '../../config';
import { STATS_CACHE_DEFAULT_TTL_MS, STATS_CACHE_LONG_TTL_MS } from '../../config/cache.config';
import { getDateOnly } from '../utils/date';

interface CacheEntry<T> {
  data: T;
  timestamp: Date;
  expiresAt: Date;
}

interface StatsCache {
  attendanceByHour: CacheEntry<any[]> | null;
  weeklyTrends: CacheEntry<any[]> | null;
  sectionDistribution: CacheEntry<any[]> | null;
  staffPresentToday: CacheEntry<number> | null;
  todayAttendance: CacheEntry<any[]> | null;
  childrenWithSchedules: CacheEntry<any[]> | null;
}

const IS_DEV = process.env.NODE_ENV === 'development';

// TTLs centralisés dans config/cache.config.ts
const DEFAULT_TTL_MS = STATS_CACHE_DEFAULT_TTL_MS;
const LONG_TTL_MS = STATS_CACHE_LONG_TTL_MS;

let cache: StatsCache = {
  attendanceByHour: null,
  weeklyTrends: null,
  sectionDistribution: null,
  staffPresentToday: null,
  todayAttendance: null,
  childrenWithSchedules: null,
};

/**
 * Check if cache entry is still valid
 */
function isValid<T>(entry: CacheEntry<T> | null): boolean {
  // Cache désactivé en dev — toujours recalculer depuis la DB
  if (IS_DEV) return false;
  if (!entry) return false;
  return new Date() < entry.expiresAt;
}

/**
 * Create a cache entry with TTL
 */
function createEntry<T>(data: T, ttlMs: number = DEFAULT_TTL_MS): CacheEntry<T> {
  const now = new Date();
  return {
    data,
    timestamp: now,
    expiresAt: new Date(now.getTime() + ttlMs),
  };
}

/**
 * Invalidate specific cache entries
 */
export function invalidateStatsCache(keys: (keyof StatsCache)[]): void {
  keys.forEach(key => {
    cache[key] = null;
  });
  logger.debug(`Stats cache invalidated: ${keys.join(', ')}`);
}

// Backward compat alias
export const invalidateCache = invalidateStatsCache;

/**
 * Invalidate all cache entries
 */
export function invalidateAllStatsCache(): void {
  cache = {
    attendanceByHour: null,
    weeklyTrends: null,
    sectionDistribution: null,
    staffPresentToday: null,
    todayAttendance: null,
    childrenWithSchedules: null,
  };
  logger.debug('All stats cache invalidated');
}

// Backward compat alias
export const invalidateAllCache = invalidateAllStatsCache;

/**
 * Get attendance by hour stats (cached)
 */
export async function getAttendanceByHour(): Promise<any[]> {
  if (isValid(cache.attendanceByHour)) {
    return cache.attendanceByHour!.data;
  }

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

    cache.attendanceByHour = createEntry(result);
    return result;
  } catch (error) {
    logger.error('Error calculating attendance by hour:', error);
    return [];
  }
}

/**
 * Get weekly trends (cached)
 */
export async function getWeeklyTrends(): Promise<any[]> {
  if (isValid(cache.weeklyTrends)) {
    return cache.weeklyTrends!.data;
  }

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
      const expected = attendances.length; // Total records for that day
      
      days.push({
        day: dayNames[date.getDay()],
        presence,
        expected,
        activities: Math.floor(presence * 0.8), // Placeholder for activities
      });
    }

    cache.weeklyTrends = createEntry(days, LONG_TTL_MS);
    return days;
  } catch (error) {
    logger.error('Error calculating weekly trends:', error);
    return [];
  }
}

/**
 * Get section distribution (cached)
 */
export async function getSectionDistribution(): Promise<any[]> {
  if (isValid(cache.sectionDistribution)) {
    return cache.sectionDistribution!.data;
  }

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

    cache.sectionDistribution = createEntry(result, LONG_TTL_MS);
    return result;
  } catch (error) {
    logger.error('Error calculating section distribution:', error);
    return [];
  }
}

/**
 * Get today's attendance records (cached)
 */
export async function getTodayAttendance(): Promise<any[]> {
  if (isValid(cache.todayAttendance)) {
    return cache.todayAttendance!.data;
  }

  const db = getDb();
  const today = getDateOnly();

  try {
    const attendances = await db.collection('attendance')
      .find({ date: today })
      .toArray();

    cache.todayAttendance = createEntry(attendances);
    return attendances;
  } catch (error) {
    logger.error('Error fetching today attendance:', error);
    return [];
  }
}

/**
 * Get staff present today count (cached)
 */
export async function getStaffPresentToday(): Promise<number> {
  if (isValid(cache.staffPresentToday)) {
    return cache.staffPresentToday!.data;
  }

  const db = getDb();
  const today = getDateOnly();

  try {
    const staffSchedules = await db.collection('staff_schedules')
      .find({ date: today, status: 'present', presence_type: { $ne: 'bureau' } })
      .toArray();

    const count = staffSchedules.length;
    cache.staffPresentToday = createEntry(count);
    return count;
  } catch (error) {
    logger.error('Error counting staff present:', error);
    return 0;
  }
}

/**
 * Get children with their approved schedules (cached)
 */
export async function getChildrenWithSchedules(): Promise<any[]> {
  if (isValid(cache.childrenWithSchedules)) {
    return cache.childrenWithSchedules!.data;
  }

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

    cache.childrenWithSchedules = createEntry(result, LONG_TTL_MS);
    return result;
  } catch (error) {
    logger.error('Error fetching children with schedules:', error);
    return [];
  }
}

/**
 * Get all dashboard stats (bundled, cached)
 */
export async function getDashboardStats(): Promise<{
  attendanceByHour: any[];
  weeklyTrends: any[];
  sectionDistribution: any[];
  todayAttendance: any[];
  staffPresentToday: number;
  childrenWithSchedules: any[];
}> {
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
