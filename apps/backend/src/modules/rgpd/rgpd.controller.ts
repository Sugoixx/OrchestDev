/**
 * RGPD Controller — Notaly
 */
import type { Response } from 'express';
import type { AuthRequest } from '../../middleware/auth.js';
import {
  getRgpdStatus,
  updateChecklistItem,
  encryptAllSensitiveData,
  exportEntityData,
  importEntityData,
  anonymizeEntity,
  decryptForDisplay,
  createRgpdRequest,
  listRgpdRequests,
  updateRgpdRequestStatus,
  getEntityRetentionPolicy,
  setEntityRetentionPolicy,
} from './rgpd.service.js';
import {
  DecryptFieldsSchema,
  AnonymizeEntitySchema,
  UpdateChecklistItemSchema,
  RgpdRequestSchema,
  EntityRetentionPolicySchema,
  ImportDataSchema,
} from './rgpd.schema.js';
import {
  createDeletionToken,
  sendDeletionConfirmEmail,
} from '../../services/account-deletion.service.js';

function param(req: AuthRequest, name: string): string {
  const v = req.params[name];
  return Array.isArray(v) ? v[0]! : v!;
}

/** GET /api/rgpd/status */
export async function getStatus(_req: AuthRequest, res: Response) {
  try {
    const status = await getRgpdStatus();
    res.json({ success: true, data: status });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** PUT /api/rgpd/checklist/:itemId */
export async function putChecklistItem(req: AuthRequest, res: Response) {
  const itemId = param(req, 'itemId');
  const parsed = UpdateChecklistItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }
  try {
    await updateChecklistItem(itemId, parsed.data.completed, req.userId!, parsed.data.notes);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/** POST /api/rgpd/encrypt-all */
export async function postEncryptAll(_req: AuthRequest, res: Response) {
  try {
    const result = await encryptAllSensitiveData();
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/rgpd/export — User exports own data */
export async function getExport(req: AuthRequest, res: Response) {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }
  try {
    const data = await exportEntityData(userId, userId);
    res.json({ success: true, data });
  } catch (err: any) {
    const status = err.message.includes('not found') ? 404 : 500;
    res.status(status).json({ success: false, error: err.message });
  }
}

/** POST /api/rgpd/import — User restores own data from export file */
export async function postImport(req: AuthRequest, res: Response) {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }
  const parsed = ImportDataSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }
  try {
    const result = await importEntityData(userId, parsed.data as any);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/rgpd/export/:userId — Admin exports user data */
export async function getExportAdmin(req: AuthRequest, res: Response) {
  const userId = param(req, 'userId');
  try {
    const data = await exportEntityData(userId, req.userId!);
    res.json({ success: true, data });
  } catch (err: any) {
    const status = err.message.includes('not found') ? 404 : 500;
    res.status(status).json({ success: false, error: err.message });
  }
}

/** POST /api/rgpd/anonymize/:userId */
export async function postAnonymize(req: AuthRequest, res: Response) {
  const userId = param(req, 'userId');
  const parsed = AnonymizeEntitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }
  try {
    const result = await anonymizeEntity(userId, parsed.data.reason, req.userId!);
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err.message.includes('not found') ? 404 : 500;
    res.status(status).json({ success: false, error: err.message });
  }
}

/** POST /api/rgpd/decrypt/:entityType/:entityId */
export async function postDecrypt(req: AuthRequest, res: Response) {
  const entityType = param(req, 'entityType');
  const entityId = param(req, 'entityId');
  const parsed = DecryptFieldsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }
  try {
    const result = await decryptForDisplay(
      entityType as any,
      entityId,
      parsed.data.fields,
      req.userId!,
      parsed.data.reason,
    );
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err.message.includes('not found') ? 404 : 500;
    res.status(status).json({ success: false, error: err.message });
  }
}

/** POST /api/rgpd/requests */
export async function postRgpdRequest(req: AuthRequest, res: Response) {
  const parsed = RgpdRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }
  try {
    const result = await createRgpdRequest(parsed.data);

    // For erasure requests: send a confirmation email with a token
    if (parsed.data.type === 'erasure') {
      const userId = parsed.data.requestedBy;
      const rawToken = await createDeletionToken(userId, result.requestId);
      const emailSent = await sendDeletionConfirmEmail(userId, rawToken);

      if (!emailSent) {
        res.status(500).json({
          success: false,
          error: 'Impossible d\'envoyer l\'email de confirmation. Vérifiez votre adresse email.',
        });
        return;
      }

      res.status(201).json({
        success: true,
        data: result,
        message: 'Un email de confirmation a été envoyé. Vérifiez votre boîte mail pour confirmer la suppression.',
        emailConfirmation: true,
      });
      return;
    }

    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/rgpd/requests */
export async function getRgpdRequests(req: AuthRequest, res: Response) {
  try {
    const requests = await listRgpdRequests(req.query as any);
    res.json({ success: true, data: requests });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** PATCH /api/rgpd/requests/:requestId */
export async function patchRgpdRequest(req: AuthRequest, res: Response) {
  const requestId = param(req, 'requestId');
  const { status, notes } = req.body;
  if (!status || !['in_progress', 'completed', 'rejected'].includes(status)) {
    res.status(400).json({ success: false, error: 'Invalid status' });
    return;
  }
  try {
    await updateRgpdRequestStatus(requestId, status, req.userId!, notes);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/rgpd/retention/:userId */
export async function getRetentionPolicy(req: AuthRequest, res: Response) {
  const userId = param(req, 'userId');
  try {
    const policy = await getEntityRetentionPolicy(userId);
    res.json({ success: true, data: policy });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** PUT /api/rgpd/retention or /api/rgpd/retention/:userId */
export async function putRetentionPolicy(req: AuthRequest, res: Response) {
  const targetUserId = typeof req.params.userId === 'string' && req.params.userId.length > 0
    ? req.params.userId
    : req.userId;

  if (!req.userId || !req.currentUser || !targetUserId) {
    res.status(401).json({ success: false, error: 'Non authentifié' });
    return;
  }

  if (req.currentUser.role !== 'admin' && targetUserId !== req.userId) {
    res.status(403).json({ success: false, error: 'Accès interdit' });
    return;
  }

  const parsed = EntityRetentionPolicySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }
  try {
    await setEntityRetentionPolicy(targetUserId, parsed.data.fieldPolicies, req.userId, req.currentUser.role as 'admin' | 'user' | 'coach');
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
}
