/**
 * RGPD Service — Notaly
 *
 * Core RGPD compliance: checklist, encryption stats, data export,
 * anonymization, audited decryption, RGPD requests, per-field retention.
 */

import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';
import {
  encrypt,
  decrypt,
  isEncrypted,
  decryptSensitiveFields,
  hashForSearch,
  SENSITIVE_FIELDS,
} from '../../shared/utils/encryption.js';
import { FIELD_RETENTION_DEFAULTS, LEGAL_BASIS_RETENTION, RETENTION_POLICIES } from '../../config/retention.config.js';
import { logActivity } from '../activity-logs/activity-log.service.js';
import RgpdRequest from '../../models/RgpdRequest.js';

// ─── Collections to encrypt ──────────────────────────────────

const ENCRYPT_COLLECTIONS: Array<{
  collection: string;
  entityType: keyof typeof SENSITIVE_FIELDS;
  idField: string;
}> = [
  { collection: 'users', entityType: 'user', idField: '_id' },
  { collection: 'ideas', entityType: 'idea', idField: '_id' },
];

// ─── RGPD Compliance Checklist ───────────────────────────────

interface RgpdChecklistItem {
  id: string;
  category: 'consent' | 'security' | 'data_rights' | 'retention' | 'organization' | 'architecture';
  label: string;
  description: string;
  completed: boolean;
  completedAt?: string;
  completedBy?: string;
  notes?: string;
}

const DEFAULT_CHECKLIST: RgpdChecklistItem[] = [
  // Architecture
  { id: 'arch_encryption_at_rest', category: 'architecture', label: 'Chiffrement au repos', description: 'Les données PII sont chiffrées AES-256-GCM en base de données.', completed: false },

  // Consent
  { id: 'consent_explicit', category: 'consent', label: 'Consentement explicite', description: 'Collecte de consentement explicite avant traitement des données personnelles.', completed: false },
  { id: 'consent_purpose', category: 'consent', label: 'Finalité déclarée', description: 'La finalité du traitement est clairement communiquée à l\'utilisateur.', completed: false },
  { id: 'consent_revocable', category: 'consent', label: 'Révocation possible', description: 'L\'utilisateur peut retirer son consentement à tout moment.', completed: false },

  // Security
  { id: 'sec_encryption_transit', category: 'security', label: 'Chiffrement en transit', description: 'HTTPS obligatoire + headers de sécurité (helmet, HSTS).', completed: false },
  { id: 'sec_access_control', category: 'security', label: 'Contrôle d\'accès', description: 'Authentification + autorisation sur toutes les routes manipulant des données personnelles.', completed: false },
  { id: 'sec_audit_trail', category: 'security', label: 'Piste d\'audit', description: 'Audit log pour toutes les actions sensibles (accès, modification, suppression PII).', completed: false },
  { id: 'sec_rate_limiting', category: 'security', label: 'Rate limiting', description: 'Limitation de débit sur les routes API.', completed: false },

  // Data Rights
  { id: 'rights_access', category: 'data_rights', label: 'Droit d\'accès (Art. 15)', description: 'Export des données personnelles via endpoint dédié.', completed: false },
  { id: 'rights_erasure', category: 'data_rights', label: 'Droit à l\'effacement (Art. 17)', description: 'Anonymisation/suppression via endpoint dédié.', completed: false },
  { id: 'rights_portability', category: 'data_rights', label: 'Portabilité (Art. 20)', description: 'Export JSON des données personnelles.', completed: false },
  { id: 'rights_rectification', category: 'data_rights', label: 'Rectification (Art. 16)', description: 'Modification des données personnelles par l\'utilisateur.', completed: false },

  // Retention
  { id: 'ret_policies', category: 'retention', label: 'Politiques de rétention', description: 'Politiques définies pour chaque collection (durées selon type de données).', completed: false },
  { id: 'ret_auto_cleanup', category: 'retention', label: 'Nettoyage automatique', description: 'Job CRON quotidien pour archivage + suppression données expirées.', completed: false },

  // Organization
  { id: 'org_dpo', category: 'organization', label: 'DPO désigné', description: 'Délégué à la protection des données identifié.', completed: false },
  { id: 'org_register', category: 'organization', label: 'Registre des traitements', description: 'Registre CNIL des traitements de données.', completed: false },
  { id: 'org_pia', category: 'organization', label: 'Analyse d\'impact (PIA)', description: 'Analyse d\'impact sur la vie privée réalisée.', completed: false },
];

// ─── RGPD Status ─────────────────────────────────────────────

export async function getRgpdStatus(): Promise<{
  checklist: RgpdChecklistItem[];
  encryptionStats: Record<string, { total: number; encrypted: number; percentage: number }>;
  retentionPolicies: typeof RETENTION_POLICIES;
  fieldRetentionDefaults: typeof FIELD_RETENTION_DEFAULTS;
}> {
  const db = mongoose.connection.db!;

  // Load saved checklist state
  const savedState = await db.collection('rgpd_checklist').find().toArray();
  const savedMap = new Map(savedState.map((s: any) => [s.itemId, s]));

  const checklist = DEFAULT_CHECKLIST.map((item) => {
    const saved = savedMap.get(item.id);
    if (saved) {
      return {
        ...item,
        completed: saved.completed ?? item.completed,
        completedAt: saved.completedAt,
        completedBy: saved.completedBy,
        notes: saved.notes ?? item.notes,
      };
    }
    return item;
  });

  // Encryption statistics per collection
  const encryptionStats: Record<string, { total: number; encrypted: number; percentage: number }> = {};

  for (const cfg of ENCRYPT_COLLECTIONS) {
    const docs = await db.collection(cfg.collection).find().toArray();
    const fields = SENSITIVE_FIELDS[cfg.entityType] || [];
    let encrypted = 0;
    let total = 0;

    for (const doc of docs) {
      for (const field of fields) {
        if (doc[field]) {
          total++;
          if (isEncrypted(doc[field])) encrypted++;
        }
      }
    }

    encryptionStats[cfg.collection] = {
      total,
      encrypted,
      percentage: total > 0 ? Math.round((encrypted / total) * 100) : 100,
    };
  }

  return {
    checklist,
    encryptionStats,
    retentionPolicies: RETENTION_POLICIES,
    fieldRetentionDefaults: FIELD_RETENTION_DEFAULTS,
  };
}

// ─── Update Checklist Item ───────────────────────────────────

export async function updateChecklistItem(
  itemId: string,
  completed: boolean,
  adminId: string,
  notes?: string,
): Promise<void> {
  const db = mongoose.connection.db!;
  const valid = DEFAULT_CHECKLIST.find((i) => i.id === itemId);
  if (!valid) throw new Error(`Unknown checklist item: ${itemId}`);

  await db.collection('rgpd_checklist').updateOne(
    { itemId },
    {
      $set: {
        itemId,
        completed,
        completedAt: completed ? new Date().toISOString() : null,
        completedBy: completed ? adminId : null,
        notes: notes ?? null,
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );

  await logActivity({
    action: 'rgpd:checklist_updated',
    actorId: adminId,
    actorType: 'admin',
    details: { itemId, completed, notes },
  });
}

// ─── Encrypt All Sensitive Data (batch migration) ────────────

export async function encryptAllSensitiveData(): Promise<{
  results: Record<string, { processed: number; encrypted: number; skipped: number; errors: number }>;
}> {
  const db = mongoose.connection.db!;
  const results: Record<string, { processed: number; encrypted: number; skipped: number; errors: number }> = {};

  for (const cfg of ENCRYPT_COLLECTIONS) {
    const stats = { processed: 0, encrypted: 0, skipped: 0, errors: 0 };
    const fields = SENSITIVE_FIELDS[cfg.entityType] || [];

    const cursor = db.collection(cfg.collection).find();
    let doc;
    while ((doc = await cursor.next()) !== null) {
      stats.processed++;
      let needsUpdate = false;
      const updates: Record<string, any> = {};

      for (const field of fields) {
        if (doc[field] && typeof doc[field] === 'string' && !isEncrypted(doc[field])) {
          try {
            updates[field] = encrypt(doc[field]);
            updates[`${field}_hash`] = hashForSearch(doc[field]);
            needsUpdate = true;
          } catch {
            stats.errors++;
          }
        }
      }

      if (needsUpdate) {
        await db.collection(cfg.collection).updateOne(
          { _id: doc._id },
          { $set: { ...updates, updatedAt: new Date() } },
        );
        stats.encrypted++;
      } else {
        stats.skipped++;
      }
    }

    results[cfg.collection] = stats;
  }

  await logActivity({
    action: 'rgpd:encrypt_all',
    actorId: 'system',
    actorType: 'system',
    details: { results },
  });

  return { results };
}

// ─── Export Entity Data (Art. 15, 20) ────────────────────────

export async function exportEntityData(
  userId: string,
  requestedBy: string,
): Promise<Record<string, any>> {
  const db = mongoose.connection.db!;

  const user = await db.collection('users').findOne({ _id: new mongoose.Types.ObjectId(userId) });
  if (!user) throw new Error('User not found');

  // Decrypt user fields for export
  const decryptedUser = decryptSensitiveFields({ ...user }, 'user');

  // Gather all related data
  const userObjId = new mongoose.Types.ObjectId(userId);
  const [ideas, habits, weeklyHabits, trustedDevices, aiMemories, conversations] = await Promise.all([
    db.collection('ideas').find({ userId: userObjId }).toArray(),
    db.collection('habits').find({ userId: userObjId }).toArray(),
    db.collection('weeklyhabits').find({ userId: userObjId }).toArray(),
    db.collection('trusteddevices').find({ user_id: userId }).toArray(),
    db.collection('aimemories').find({ userId: userObjId }).toArray(),
    db.collection('conversations').find({ userId: userObjId }).toArray(),
  ]);

  // Decrypt idea content
  const decryptedIdeas = ideas.map((idea) => {
    const d = decryptSensitiveFields({ ...idea }, 'idea');
    const { _id, ...rest } = d;
    return rest;
  });

  // Log export action (RGPD audit requirement)
  await logActivity({
    action: 'rgpd:data_exported',
    actorId: requestedBy,
    actorType: requestedBy === userId ? 'user' : 'admin',
    details: { userId, exportedCollections: ['users', 'ideas', 'habits', 'weeklyhabits', 'trusteddevices', 'aimemories', 'conversations'] },
  });

  // Remove internal MongoDB fields + password
  const { _id, password, ...cleanUser } = decryptedUser;

  return {
    exportedAt: new Date().toISOString(),
    user: cleanUser,
    ideas: decryptedIdeas,
    habits: habits.map(({ _id, ...rest }: any) => rest),
    weeklyHabits: weeklyHabits.map(({ _id, ...rest }: any) => rest),
    trustedDevices: trustedDevices.map(({ _id, ...rest }: any) => rest),
    aiMemories: aiMemories.map(({ _id, ...rest }: any) => rest),
    conversations: conversations.map(({ _id, ...rest }: any) => rest),
    metadata: {
      format: 'Notaly RGPD Export v1',
      generatedAt: new Date().toISOString(),
      retentionPolicies: RETENTION_POLICIES.map((p) => ({
        collection: p.collectionName,
        retentionDays: p.retentionDays,
      })),
    },
  };
}

// ─── Import Entity Data (Restore) ────────────────────────────

export async function importEntityData(
  userId: string,
  payload: {
    ideas?: Array<Record<string, any>>;
    habits?: Array<Record<string, any>>;
    weeklyHabits?: Array<Record<string, any>>;
  },
): Promise<{ imported: { ideas: number; habits: number; weeklyHabits: number }; skipped: number }> {
  const db = mongoose.connection.db!;
  const userObjId = new mongoose.Types.ObjectId(userId);
  const now = new Date();
  const counts = { ideas: 0, habits: 0, weeklyHabits: 0 };
  let skipped = 0;

  // ── Ideas ──────────────────────────────────────────────────
  if (payload.ideas?.length) {
    // Fetch existing idea content for dedup — decrypt server AES layer first so E2EE
    // ciphertexts (and plaintext) can be compared with incoming content directly.
    const existingIdeas = await db.collection('ideas').find({ userId: userObjId }, { projection: { content: 1 } }).toArray();
    const existingContents = new Set(
      existingIdeas.map((i: any) => {
        try {
          const raw = isEncrypted(i.content) ? decrypt(i.content) : (i.content ?? '');
          return raw.trim().toLowerCase();
        } catch {
          return i.content ?? '';
        }
      }),
    );

    const toInsert: Record<string, any>[] = [];
    for (const idea of payload.ideas) {
      const rawContent: string = idea.content ?? '';
      // Normalise the same way as existingContents (plaintext or E2EE JSON, both lowercased)
      const normalizedKey = rawContent.trim().toLowerCase();
      if (existingContents.has(normalizedKey)) {
        skipped++;
        continue;
      }
      // Re-encrypt at server AES layer — content may be plaintext or E2EE JSON ciphertext
      const encryptedContent = isEncrypted(rawContent) ? rawContent : encrypt(rawContent);
      toInsert.push({
        userId: userObjId,
        content: encryptedContent,
        type: idea.type ?? 'note',
        deployStatus: null,
        deployHistory: [],
        deployedAt: null,
        order: idea.order ?? 0,
        archivedAt: idea.archivedAt ? new Date(idea.archivedAt) : null,
        backgroundColor: idea.backgroundColor ?? null,
        reminderTime: idea.reminderTime ?? null,
        isLocked: false,
        lockPasswordHash: null,
        createdAt: idea.createdAt ? new Date(idea.createdAt) : now,
        updatedAt: now,
      });
      existingContents.add(normalizedKey);
    }
    if (toInsert.length > 0) {
      await db.collection('ideas').insertMany(toInsert, { ordered: false });
      counts.ideas = toInsert.length;
    }
  }

  // ── Habits ─────────────────────────────────────────────────
  if (payload.habits?.length) {
    const existingHabits = await db.collection('habits').find({ userId: userObjId }, { projection: { name: 1 } }).toArray();
    const existingNames = new Set(existingHabits.map((h: any) => h.name?.trim().toLowerCase()));

    const toInsert: Record<string, any>[] = [];
    for (const habit of payload.habits) {
      const nameKey = (habit.name ?? '').trim().toLowerCase();
      if (!nameKey || existingNames.has(nameKey)) { skipped++; continue; }
      toInsert.push({
        userId: userObjId,
        name: habit.name.trim(),
        color: habit.color ?? '#6c63ff',
        goal: habit.goal ?? 0,
        reminderTime: habit.reminderTime ?? null,
        completions: Array.isArray(habit.completions) ? habit.completions.map((d: string) => new Date(d)) : [],
        order: habit.order ?? 0,
        createdAt: habit.createdAt ? new Date(habit.createdAt) : now,
        updatedAt: now,
      });
      existingNames.add(nameKey);
    }
    if (toInsert.length > 0) {
      await db.collection('habits').insertMany(toInsert, { ordered: false });
      counts.habits = toInsert.length;
    }
  }

  // ── Weekly Habits ──────────────────────────────────────────
  if (payload.weeklyHabits?.length) {
    const existingWH = await db.collection('weeklyhabits').find({ userId: userObjId }, { projection: { name: 1 } }).toArray();
    const existingNames = new Set(existingWH.map((h: any) => h.name?.trim().toLowerCase()));

    const toInsert: Record<string, any>[] = [];
    for (const wh of payload.weeklyHabits) {
      const nameKey = (wh.name ?? '').trim().toLowerCase();
      if (!nameKey || existingNames.has(nameKey)) { skipped++; continue; }
      toInsert.push({
        userId: userObjId,
        name: wh.name.trim(),
        color: wh.color ?? '#29b6f6',
        weeklyGoal: wh.weeklyGoal ?? 1,
        completions: Array.isArray(wh.completions) ? wh.completions.map((d: string) => new Date(d)) : [],
        createdAt: wh.createdAt ? new Date(wh.createdAt) : now,
        updatedAt: now,
      });
      existingNames.add(nameKey);
    }
    if (toInsert.length > 0) {
      await db.collection('weeklyhabits').insertMany(toInsert, { ordered: false });
      counts.weeklyHabits = toInsert.length;
    }
  }

  await logActivity({
    action: 'rgpd:data_imported',
    actorId: userId,
    actorType: 'user',
    details: { imported: counts, skipped },
  });

  return { imported: counts, skipped };
}

// ─── Anonymize Entity (Art. 17) ──────────────────────────────

export async function anonymizeEntity(
  userId: string,
  reason: string,
  adminId: string,
): Promise<{ anonymizedCollections: string[] }> {
  const db = mongoose.connection.db!;
  const userObjId = new mongoose.Types.ObjectId(userId);

  const user = await db.collection('users').findOne({ _id: userObjId });
  if (!user) throw new Error('User not found');

  const anonymizedCollections: string[] = [];
  const now = new Date().toISOString();

  // 1. Anonymize user profile
  await db.collection('users').updateOne(
    { _id: userObjId },
    {
      $set: {
        name: `[ANONYMIZED_${userId.substring(0, 8)}]`,
        name_hash: null,
        email: '[ANONYMIZED]',
        email_hash: null,
        password: '[ANONYMIZED]',
        status: 'deleted',
        anonymizedAt: now,
        anonymizedBy: adminId,
        anonymizedReason: reason,
        updatedAt: new Date(),
      },
    },
  );
  anonymizedCollections.push('users');

  // 2. Anonymize ideas (user content)
  await db.collection('ideas').updateMany(
    { userId: userObjId },
    {
      $set: {
        content: '[ANONYMIZED]',
        content_hash: null,
        updatedAt: new Date(),
      },
    },
  );
  anonymizedCollections.push('ideas');

  // 3. Delete habits and weekly habits
  await db.collection('habits').deleteMany({ userId: userObjId });
  anonymizedCollections.push('habits');

  await db.collection('weeklyhabits').deleteMany({ userId: userObjId });
  anonymizedCollections.push('weeklyhabits');

  // 5. Delete trusted devices & sessions
  await db.collection('trusteddevices').deleteMany({ user_id: userId });
  anonymizedCollections.push('trusteddevices');

  // 6. Delete AI memories
  await db.collection('aimemories').deleteMany({ userId: userObjId });
  anonymizedCollections.push('aimemories');

  // 7. Delete conversations
  await db.collection('conversations').deleteMany({ userId: userObjId });
  anonymizedCollections.push('conversations');

  // 6. Log RGPD request as proof of compliance
  await RgpdRequest.create({
    requestId: uuidv4(),
    type: 'erasure',
    status: 'completed',
    description: `Anonymization of user ${userId}: ${reason}`,
    requestedBy: adminId,
    requestedByType: 'admin',
    processedBy: adminId,
    processedAt: now,
    anonymizedCollections,
  });

  await logActivity({
    action: 'rgpd:entity_anonymized',
    actorId: adminId,
    actorType: 'admin',
    details: { userId, reason, anonymizedCollections },
    severity: 'critical',
  });

  return { anonymizedCollections };
}

// ─── Decrypt For Display (audited) ───────────────────────────

export async function decryptForDisplay(
  entityType: keyof typeof SENSITIVE_FIELDS,
  entityId: string,
  fields: string[],
  requestedBy: string,
  reason: string,
): Promise<Record<string, string>> {
  const db = mongoose.connection.db!;

  const cfg = ENCRYPT_COLLECTIONS.find((c) => c.entityType === entityType);
  if (!cfg) throw new Error(`Unknown entity type: ${String(entityType)}`);

  const doc = await db.collection(cfg.collection).findOne({ _id: new mongoose.Types.ObjectId(entityId) });
  if (!doc) throw new Error(`${String(entityType)} not found: ${entityId}`);

  const result: Record<string, string> = {};
  const allowedFields = SENSITIVE_FIELDS[entityType] || [];

  for (const field of fields) {
    if (!allowedFields.includes(field)) {
      result[field] = '[FIELD_NOT_SENSITIVE]';
      continue;
    }
    if (!doc[field]) {
      result[field] = '[EMPTY]';
      continue;
    }
    if (!isEncrypted(doc[field])) {
      result[field] = doc[field];
      continue;
    }
    result[field] = decrypt(doc[field]);
  }

  // ALWAYS log decrypt operations (security audit requirement)
  await logActivity({
    action: 'rgpd:decrypt_for_display',
    actorId: requestedBy,
    actorType: 'admin',
    details: { entityType, entityId, fields, reason },
    severity: 'high',
  });

  return result;
}

// ─── RGPD Requests Management ────────────────────────────────

export async function createRgpdRequest(input: {
  type: string;
  description: string;
  requestedBy: string;
  requestedByType: 'user';
}): Promise<{ requestId: string }> {
  const requestId = uuidv4();
  
  await RgpdRequest.create({
    requestId,
    type: input.type,
    status: 'pending',
    description: input.description,
    requestedBy: input.requestedBy,
    requestedByType: input.requestedByType,
  });

  await logActivity({
    action: 'rgpd:request_created',
    actorId: input.requestedBy,
    actorType: 'user',
    details: { requestId, type: input.type },
  });

  return { requestId };
}

export async function listRgpdRequests(filters?: {
  type?: string;
  status?: string;
  userId?: string;
}): Promise<any[]> {
  const query: Record<string, any> = {};
  if (filters?.type) query.type = filters.type;
  if (filters?.status) query.status = filters.status;
  if (filters?.userId) query.requestedBy = filters.userId;

  return RgpdRequest.find(query)
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
}

export async function updateRgpdRequestStatus(
  requestId: string,
  status: 'in_progress' | 'completed' | 'rejected',
  adminId: string,
  notes?: string,
): Promise<void> {
  await RgpdRequest.findOneAndUpdate(
    { requestId },
    {
      $set: {
        status,
        processedBy: adminId,
        processedAt: new Date(),
        notes,
        updatedAt: new Date(),
      },
    },
  );

  await logActivity({
    action: 'rgpd:request_updated',
    actorId: adminId,
    actorType: 'admin',
    details: { requestId, status, notes },
  });
}

// ─── Per-User Retention Policies ─────────────────────────────

export async function getEntityRetentionPolicy(
  userId: string,
): Promise<Record<string, { retentionDays: number; legalBasis: string; justification?: string }>> {
  const db = mongoose.connection.db!;

  const custom = await db.collection('entity_retention_policies').findOne({ entityId: userId });
  if (!custom) {
    const defaults: Record<string, { retentionDays: number; legalBasis: string }> = {};
    for (const [field, days] of Object.entries(FIELD_RETENTION_DEFAULTS)) {
      defaults[field] = { retentionDays: days, legalBasis: 'consent' };
    }
    return defaults;
  }

  return custom.fieldPolicies;
}

export async function setEntityRetentionPolicy(
  userId: string,
  fieldPolicies: Array<{
    fieldName: string;
    retentionDays: number;
    legalBasis: string;
    justification: string;
  }>,
  updatedBy: string,
  actorRole: 'admin' | 'user' | 'coach' = 'user',
): Promise<void> {
  if (updatedBy !== userId && actorRole !== 'admin') {
    throw new Error('Forbidden: cannot update another user retention policy');
  }

  const db = mongoose.connection.db!;
  const now = new Date().toISOString();

  // Validate each field against RGPD limits
  const policiesMap: Record<string, any> = {};
  for (const policy of fieldPolicies) {
    const maxDays = FIELD_RETENTION_DEFAULTS[policy.fieldName];
    if (!maxDays) {
      throw new Error(`Unknown field: ${policy.fieldName}`);
    }

    const legalBasisConfig = LEGAL_BASIS_RETENTION[policy.legalBasis];
    if (!legalBasisConfig) {
      throw new Error(`Unknown legal basis: ${policy.legalBasis}`);
    }

    if (policy.retentionDays > maxDays) {
      throw new Error(
        `Retention for '${policy.fieldName}' cannot exceed ${maxDays} days (requested: ${policy.retentionDays})`,
      );
    }

    if (policy.retentionDays > legalBasisConfig.maxDays) {
      throw new Error(
        `Legal basis '${policy.legalBasis}' allows max ${legalBasisConfig.maxDays} days (requested: ${policy.retentionDays})`,
      );
    }

    policiesMap[policy.fieldName] = {
      retentionDays: policy.retentionDays,
      legalBasis: policy.legalBasis,
      justification: policy.justification,
    };
  }

  await db.collection('entity_retention_policies').updateOne(
    { entityId: userId },
    {
      $set: {
        entityId: userId,
        fieldPolicies: policiesMap,
        updatedBy,
        updatedAt: now,
      },
    },
    { upsert: true },
  );

  await logActivity({
    action: 'rgpd:retention_policy_updated',
    actorId: updatedBy,
    actorType: 'user',
    details: { userId, fieldCount: fieldPolicies.length },
  });
}
