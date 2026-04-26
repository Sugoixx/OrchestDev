/**
 * Skill Guard — Notaly
 *
 * Checks if an AI skill is enabled globally before allowing execution.
 * Reads from AppConfig.skills with 1-minute cache.
 */
import type { ISkillConfig, SkillStatus } from '../models/AppConfig.js';

let cachedSkills: Map<string, ISkillConfig> | null = null;
let cacheTime = 0;
const CACHE_TTL = 60_000; // 1 minute

async function loadSkillMap(): Promise<Map<string, ISkillConfig>> {
  if (cachedSkills && Date.now() - cacheTime < CACHE_TTL) return cachedSkills;

  // Dynamic import to avoid circular dependencies
  const { default: AppConfig } = await import('../models/AppConfig.js');
  const config = await (AppConfig as any).getConfig();
  const map = new Map<string, ISkillConfig>();
  for (const skill of config.skills ?? []) {
    map.set(skill.id, skill);
  }
  cachedSkills = map;
  cacheTime = Date.now();
  return map;
}

/**
 * Returns the skill status: 'active' | 'beta' | 'disabled'.
 * If the skill is not found in config, defaults to 'active' (backwards compatible).
 */
export async function getSkillStatus(skillId: string): Promise<SkillStatus> {
  const map = await loadSkillMap();
  return map.get(skillId)?.status ?? 'active';
}

/**
 * Returns true if the skill can be used (active or beta).
 */
export async function isSkillEnabled(skillId: string): Promise<boolean> {
  const status = await getSkillStatus(skillId);
  return status !== 'disabled';
}

/**
 * Invalidate the skill cache (call after admin updates).
 */
export function invalidateSkillCache(): void {
  cachedSkills = null;
  cacheTime = 0;
}

/**
 * Returns the credit divisor for a skill (e.g. 5 = charge 1/5 of real cost).
 * Defaults to 1 (no adjustment) if not configured.
 */
export async function getSkillCreditDivisor(skillId: string): Promise<number> {
  const map = await loadSkillMap();
  const divisor = map.get(skillId)?.creditDivisor;
  return (divisor && divisor >= 1) ? divisor : 1;
}

/**
 * Returns the full skill config for a given skill ID, or undefined if not found.
 */
export async function getSkillConfig(skillId: string): Promise<ISkillConfig | undefined> {
  const map = await loadSkillMap();
  return map.get(skillId);
}
