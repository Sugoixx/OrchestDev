/**
 * RGPD Zod Schemas — Notaly
 * Input validation for RGPD API endpoints.
 */
import { z } from 'zod';

/** POST /rgpd/decrypt/:entityType/:entityId */
export const DecryptFieldsSchema = z.object({
  fields: z.array(z.string()).min(1).max(20),
  reason: z.string().min(5).max(500),
});

/** POST /rgpd/anonymize/:userId */
export const AnonymizeEntitySchema = z.object({
  reason: z.string().min(10).max(1000),
  confirmEmail: z.string().min(1),
});

/** POST /rgpd/requests */
export const RgpdRequestSchema = z.object({
  type: z.enum([
    'access',        // Art. 15
    'rectification', // Art. 16
    'erasure',       // Art. 17
    'portability',   // Art. 20
    'restriction',   // Art. 18
    'objection',     // Art. 21
  ]),
  description: z.string().min(10).max(2000),
  requestedBy: z.string().min(1),
  requestedByType: z.enum(['user']),
});

/** PUT /rgpd/checklist/:itemId */
export const UpdateChecklistItemSchema = z.object({
  completed: z.boolean(),
  notes: z.string().max(500).optional(),
});

/** Per-field retention override */
export const FieldRetentionOverrideSchema = z.object({
  fieldName: z.string().min(1),
  retentionDays: z.number().int().min(1).max(3650),
  legalBasis: z.enum(['consent', 'contract', 'legal_obligation', 'legitimate_interest']),
  justification: z.string().min(10).max(500),
});

/** PUT /rgpd/retention/:userId */
export const EntityRetentionPolicySchema = z.object({
  fieldPolicies: z.array(FieldRetentionOverrideSchema).min(1),
});

/** POST /rgpd/import */
const ImportIdeaSchema = z.object({
  content: z.string().min(1).max(10000),
  type: z.enum(['note', 'deploy']).optional().default('note'),
  backgroundColor: z.string().max(20).nullable().optional(),
  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
}).passthrough();

const ImportHabitSchema = z.object({
  name: z.string().min(1).max(200),
  color: z.string().max(20).optional(),
  goal: z.number().int().min(0).optional(),
  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
}).passthrough();

const ImportWeeklyHabitSchema = z.object({
  name: z.string().min(1).max(200),
  color: z.string().max(20).optional(),
  weeklyGoal: z.number().int().min(1).max(7).optional(),
}).passthrough();

export const ImportDataSchema = z.object({
  ideas: z.array(ImportIdeaSchema).max(1000).optional(),
  habits: z.array(ImportHabitSchema).max(200).optional(),
  weeklyHabits: z.array(ImportWeeklyHabitSchema).max(200).optional(),
}).refine(
  (d) => (d.ideas?.length ?? 0) + (d.habits?.length ?? 0) + (d.weeklyHabits?.length ?? 0) > 0,
  { message: 'Au moins une collection (ideas, habits ou weeklyHabits) est requise.' },
);
