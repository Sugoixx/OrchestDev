/**
 * Module Registry Service — Core module activation logic
 *
 * 3-level resolution:
 * 1. Global status (saas_module_registry in platform DB)
 * 2. Plan inclusion (SAAS_PLANS.features)
 * 3. Per-tenant overrides (tenant.module_overrides)
 *
 * Resolution order:
 * - Global disabled → disabled (unless admin_override)
 * - Tenant override → apply override
 * - Global beta → available_beta (needs opt-in)
 * - Global active + plan includes → active
 * - Global active + plan excludes → available (purchasable)
 */

import { env, logger } from '../../config';
import { getMongoClient } from '../../config/mongo';
import {
  ModuleRegistryEntry,
  ModuleGlobalStatus,
  ResolvedModule,
  Tenant,
  TenantModuleOverride,
  SAAS_COLLECTIONS,
  SAAS_PLANS,
  DEFAULT_MODULE_REGISTRY,
  SaasPlan,
} from '../../modules/saas/saas.types';

// ─── Cache ────────────────────────────────────────────────────────────────────

let _registryCache: ModuleRegistryEntry[] | null = null;
let _registryCacheAt = 0;
const CACHE_TTL_MS = 60_000; // 60s

function getPlatformDb() {
  return getMongoClient().db(env.SAAS_PLATFORM_DB);
}

export function invalidateModuleRegistryCache(): void {
  _registryCache = null;
  _registryCacheAt = 0;
}

// ─── Registry CRUD ────────────────────────────────────────────────────────────

/**
 * Get the full module registry from platform DB (cached 60s).
 * Falls back to DEFAULT_MODULE_REGISTRY if the collection is empty or unavailable.
 */
export async function getModuleRegistry(): Promise<ModuleRegistryEntry[]> {
  if (_registryCache && Date.now() - _registryCacheAt < CACHE_TTL_MS) {
    return _registryCache;
  }

  try {
    const db = getPlatformDb();
    const entries = await db
      .collection<ModuleRegistryEntry>(SAAS_COLLECTIONS.MODULE_REGISTRY)
      .find({})
      .toArray();

    // Collection vide → auto-seed et retour du registre par défaut
    if (entries.length === 0) {
      logger.warn('⚠️ Module registry empty — auto-seeding with defaults');
      await seedModuleRegistry();
      const now = new Date().toISOString();
      const seeded: ModuleRegistryEntry[] = DEFAULT_MODULE_REGISTRY.map(m => ({
        ...m,
        updated_at: now,
        updated_by: 'system',
      }));
      _registryCache = seeded;
      _registryCacheAt = Date.now();
      return seeded;
    }

    _registryCache = entries;
    _registryCacheAt = Date.now();
    return entries;
  } catch (err: any) {
    // Platform DB indisponible (ex: mode non-SaaS) → fallback statique
    logger.warn(`Module registry DB unavailable, using defaults: ${err.message}`);
    const now = new Date().toISOString();
    return DEFAULT_MODULE_REGISTRY.map(m => ({ ...m, updated_at: now, updated_by: 'system' }));
  }
}

/**
 * Update the global status (+ optional plan/price) for a single module
 */
export async function updateModuleGlobalStatus(
  moduleId: string,
  updates: {
    global_status: ModuleGlobalStatus;
    included_in_plans?: SaasPlan[];
    addon_price_cents?: number | null;
  },
  adminId: string
): Promise<ModuleRegistryEntry | null> {
  const db = getPlatformDb();

  const setFields: Record<string, any> = {
    global_status: updates.global_status,
    updated_at: new Date().toISOString(),
    updated_by: adminId,
  };
  if (updates.included_in_plans !== undefined) {
    setFields.included_in_plans = updates.included_in_plans;
  }
  if (updates.addon_price_cents !== undefined) {
    setFields.addon_price_cents = updates.addon_price_cents;
  }

  const result = await db
    .collection<ModuleRegistryEntry>(SAAS_COLLECTIONS.MODULE_REGISTRY)
    .findOneAndUpdate(
      { module_id: moduleId },
      { $set: setFields },
      { returnDocument: 'after' }
    );

  invalidateModuleRegistryCache();
  return result || null;
}

// ─── Tenant Overrides ─────────────────────────────────────────────────────────

/**
 * Set or update a module override on a specific tenant
 */
export async function setTenantModuleOverride(
  tenantId: string,
  override: TenantModuleOverride
): Promise<void> {
  const db = getPlatformDb();
  const now = new Date().toISOString();

  // Remove existing override for this module (if any), then push new one
  await db.collection(SAAS_COLLECTIONS.TENANTS).updateOne(
    { tenant_id: tenantId },
    { $pull: { module_overrides: { module_id: override.module_id } } as any }
  );

  await db.collection(SAAS_COLLECTIONS.TENANTS).updateOne(
    { tenant_id: tenantId },
    {
      $push: { module_overrides: { ...override, activated_at: override.activated_at || now } } as any,
      $set: { updated_at: now },
    }
  );
}

/**
 * Remove a module override from a tenant (revert to default resolution)
 */
export async function removeTenantModuleOverride(
  tenantId: string,
  moduleId: string
): Promise<void> {
  const db = getPlatformDb();

  await db.collection(SAAS_COLLECTIONS.TENANTS).updateOne(
    { tenant_id: tenantId },
    {
      $pull: { module_overrides: { module_id: moduleId } } as any,
      $set: { updated_at: new Date().toISOString() },
    }
  );
}

// ─── Resolution Logic ─────────────────────────────────────────────────────────

/**
 * Core resolution: compute the effective status of each module for a given tenant.
 *
 * Priority:
 * 1. Tenant override (admin_override) overrides everything, even global disabled
 * 2. Global disabled → disabled
 * 3. Tenant override (purchase, beta_optin) → active
 * 4. Global beta, no override → available_beta
 * 5. Global active + included in plan → active
 * 6. Global active + NOT in plan → available (can purchase)
 */
export async function resolveModulesForTenant(tenant: Tenant): Promise<ResolvedModule[]> {
  const registry = await getModuleRegistry();
  const overrides = tenant.module_overrides || [];
  const overrideMap = new Map(overrides.map(o => [o.module_id, o]));
  const planFeatures = SAAS_PLANS[tenant.plan]?.features || [];
  const now = new Date();

  return registry.map(entry => {
    const override = overrideMap.get(entry.module_id);
    const inPlan = planFeatures.includes(entry.module_id) ||
      entry.included_in_plans.includes(tenant.plan);

    // Check if trial has expired
    const isTrialExpired = override?.reason === 'trial' &&
      override.expires_at && new Date(override.expires_at) <= now;

    let status: ResolvedModule['status'];
    let source: ResolvedModule['source'];
    let trialExpiresAt: string | undefined;

    // 1. Admin override always wins (can force-enable even globally disabled modules)
    if (override?.reason === 'admin_override') {
      status = override.status === 'active' ? 'active' : 'disabled';
      source = 'admin_override';
    }
    // 2. Global disabled → disabled (unless admin override above)
    else if (entry.global_status === 'disabled') {
      status = 'disabled';
      source = 'global_disabled';
    }
    // 3. Trial expired → fall through to normal resolution (ignore override)
    else if (isTrialExpired) {
      if (inPlan) {
        status = entry.global_status === 'beta' ? 'available_beta' : 'active';
        source = entry.global_status === 'beta' ? 'beta' : 'plan';
      } else {
        status = entry.global_status === 'beta' ? 'available_beta' : 'available';
        source = entry.global_status === 'beta' ? 'beta' : 'not_in_plan';
      }
    }
    // 4. Active trial → active with expiration info
    else if (override?.reason === 'trial' && override.status === 'active') {
      status = 'active';
      source = 'trial';
      trialExpiresAt = override.expires_at;
    }
    // 5. Tenant override (purchase or beta_optin) → active
    else if (override?.status === 'active') {
      status = 'active';
      source = override.reason === 'purchase' ? 'purchase' : 'beta_optin';
    }
    // 6. Tenant override set to disabled
    else if (override?.status === 'disabled') {
      status = 'disabled';
      source = 'admin_override';
    }
    // 7. Global beta, no opt-in override → available_beta
    else if (entry.global_status === 'beta') {
      status = 'available_beta';
      source = 'beta';
    }
    // 8. Global active + in plan → active
    else if (entry.global_status === 'active' && inPlan) {
      status = 'active';
      source = 'plan';
    }
    // 9. Global active + NOT in plan → available (purchasable)
    else {
      status = 'available';
      source = 'not_in_plan';
    }

    return {
      module_id: entry.module_id,
      name: entry.name,
      description: entry.description,
      icon: entry.icon,
      category: entry.category,
      status,
      source,
      is_beta: entry.global_status === 'beta',
      addon_price_cents: entry.addon_price_cents,
      ...(trialExpiresAt && { trial_expires_at: trialExpiresAt }),
    };
  });
}

/**
 * Quick boolean check: is a specific module active for a tenant?
 */
export async function isModuleActiveForTenant(
  tenant: Tenant,
  moduleId: string
): Promise<boolean> {
  const resolved = await resolveModulesForTenant(tenant);
  const mod = resolved.find(m => m.module_id === moduleId);
  return mod?.status === 'active';
}

// ─── Seed ─────────────────────────────────────────────────────────────────────

/**
 * Seed the module registry with default entries (upsert — safe to run multiple times).
 * - $setOnInsert : champs structurels créés une seule fois (global_status respecte les overrides admin)
 * - $set : champs merchandising toujours mis à jour (prix, plans, description, icône, routes)
 */
export async function seedModuleRegistry(): Promise<void> {
  const db = getPlatformDb();
  const now = new Date().toISOString();

  for (const entry of DEFAULT_MODULE_REGISTRY) {
    await db.collection<ModuleRegistryEntry>(SAAS_COLLECTIONS.MODULE_REGISTRY).updateOne(
      { module_id: entry.module_id },
      {
        // Champs toujours mis à jour (corrigé en cas de changement de prix / plans)
        $set: {
          name: entry.name,
          description: entry.description,
          icon: entry.icon,
          category: entry.category,
          included_in_plans: entry.included_in_plans,
          addon_price_cents: entry.addon_price_cents,
          requires: entry.requires,
          route_prefixes: entry.route_prefixes,
          updated_at: now,
          updated_by: 'system',
        },
        // Champs créés une seule fois (global_status peut être changé par un admin SaaS)
        $setOnInsert: {
          module_id: entry.module_id,
          global_status: entry.global_status,
        },
      },
      { upsert: true }
    );
  }

  // Create index
  await db
    .collection(SAAS_COLLECTIONS.MODULE_REGISTRY)
    .createIndex({ module_id: 1 }, { unique: true });

  logger.info(`✅ Module registry seeded/updated (${DEFAULT_MODULE_REGISTRY.length} modules)`);
}
