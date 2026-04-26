/**
 * Billing Check Service - Service centralisé pour vérification de facturation
 * 
 * Utilisé avant toute action impactant la facturation :
 * - Révocation de contrat
 * - Approbation/modification de planning
 * - Clôture de dossier
 * - Changement de tarification
 * 
 * Ce service vérifie :
 * 1. Factures en attente de paiement
 * 2. Présences non facturées
 * 3. Contraintes temporelles (fin de mois, milieu de mois)
 */

import { getDb } from '../../config/mongo';
import { logger } from '../../config';
import { getDateOnly } from '../utils/date';

// Types
export interface BillingWarning {
  type: 'pending_invoice' | 'unbilled_attendance' | 'end_of_month' | 'mid_month_change';
  message: string;
  severity: 'info' | 'warning' | 'error';
}

export interface BillingBlocker {
  type: 'unpaid_invoice' | 'unbilled_days';
  message: string;
  action?: string;
}

export interface BillingCheckResult {
  // Données brutes
  hasPendingInvoice: boolean;
  pendingInvoiceAmount?: number;
  pendingInvoiceId?: string;
  pendingInvoiceCount: number;
  hasUnbilledAttendance: boolean;
  unbilledAttendanceCount: number;
  unbilledAttendanceDays: string[];
  lastInvoiceDate?: string;
  
  // Statut global
  canProceed: boolean;
  warnings: BillingWarning[];
  blockers: BillingBlocker[];
}

export interface BillingCheckOptions {
  childId: string;
  requireFullPayment?: boolean; // Bloquer si facture impayée
  requireAllBilled?: boolean;   // Bloquer si présences non facturées
  checkMonth?: Date;            // Mois à vérifier (défaut: mois en cours)
  actionType?: 'revoke_contract' | 'approve_schedule' | 'modify_schedule' | 'close_file' | 'other';
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Vérifie si on est dans les 3 derniers jours du mois
 */
function isEndOfMonth(): boolean {
  const today = new Date();
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return today.getDate() >= lastDay - 2;
}

/**
 * Vérifie si on est en milieu de mois (entre le 6 et le 24)
 */
function isMidMonth(): boolean {
  const today = new Date();
  return today.getDate() > 5 && today.getDate() < 25;
}

/**
 * Retourne le 1er du mois suivant formaté
 */
function getNextMonthStart(): string {
  const today = new Date();
  const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return next.toLocaleDateString('fr-FR');
}

/**
 * Formate un montant en centimes en euros
 */
export function formatAmountCents(cents: number): string {
  return (cents / 100).toFixed(2) + '€';
}

/**
 * Calcule la date max de fin de contrat (31/12 de l'année de début)
 */
export function getMaxContractEndDate(startDateStr: string): string {
  if (!startDateStr) return '';
  const startDate = new Date(startDateStr);
  const year = startDate.getFullYear();
  return `${year}-12-31`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN CHECK FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Vérifie les obligations de facturation pour un enfant avant une action
 */
export async function checkBillingObligations(options: BillingCheckOptions): Promise<BillingCheckResult> {
  const { 
    childId, 
    requireFullPayment = false, 
    requireAllBilled = false, 
    checkMonth,
    actionType = 'other'
  } = options;
  
  const db = getDb();
  const warnings: BillingWarning[] = [];
  const blockers: BillingBlocker[] = [];

  const targetMonth = checkMonth || new Date();
  const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
  const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);
  const startStr = getDateOnly(startOfMonth);
  const endStr = getDateOnly(endOfMonth);

  logger.info(`[BillingCheck] Checking billing for child ${childId}, action: ${actionType}`);

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. VÉRIFIER LES FACTURES EN ATTENTE
  // ─────────────────────────────────────────────────────────────────────────────
  let hasPendingInvoice = false;
  let pendingInvoiceAmount = 0;
  let pendingInvoiceId: string | undefined;
  let pendingInvoiceCount = 0;
  let lastInvoiceDate: string | undefined;

  try {
    // Factures pending ou draft pour cet enfant
    const pendingInvoices = await db.collection('invoices').find({
      child_id: childId,
      status: { $in: ['pending', 'draft'] }
    }).toArray();

    pendingInvoiceCount = pendingInvoices.length;

    if (pendingInvoices.length > 0) {
      hasPendingInvoice = true;
      pendingInvoiceAmount = pendingInvoices.reduce((sum, inv) => sum + (inv.total || 0), 0);
      pendingInvoiceId = pendingInvoices[0]?.invoice_id;

      warnings.push({
        type: 'pending_invoice',
        message: `${pendingInvoices.length} facture(s) en attente pour un total de ${formatAmountCents(pendingInvoiceAmount)}.`,
        severity: requireFullPayment ? 'error' : 'warning'
      });

      if (requireFullPayment) {
        blockers.push({
          type: 'unpaid_invoice',
          message: 'Les factures en attente doivent être réglées avant cette action.',
          action: 'Aller à la facturation'
        });
      }
    }

    // Dernière facture (toutes statuts)
    const lastInvoice = await db.collection('invoices')
      .find({ child_id: childId })
      .sort({ created_at: -1 })
      .limit(1)
      .toArray();

    if (lastInvoice.length > 0) {
      lastInvoiceDate = lastInvoice[0].created_at;
    }
  } catch (err) {
    logger.warn(`[BillingCheck] Error checking invoices for ${childId}:`, err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. VÉRIFIER LES PRÉSENCES NON FACTURÉES
  // ─────────────────────────────────────────────────────────────────────────────
  let hasUnbilledAttendance = false;
  let unbilledAttendanceCount = 0;
  const unbilledAttendanceDays: string[] = [];

  try {
    // Présences du mois pour cet enfant
    const attendances = await db.collection('attendance').find({
      child_id: childId,
      date: { $gte: startStr, $lte: endStr }
    }).toArray();

    // Filtrer les présences non facturées (invoice_id absent ou null)
    // On inclut TOUTES les attendances (présences + absences injustifiées) car en forfait elles sont aussi facturées
    const unbilled = attendances.filter(a => !a.invoice_id);
    unbilledAttendanceCount = unbilled.length;
    hasUnbilledAttendance = unbilledAttendanceCount > 0;

    unbilled.forEach(a => {
      unbilledAttendanceDays.push(new Date(a.date).toLocaleDateString('fr-FR'));
    });

    if (hasUnbilledAttendance) {
      warnings.push({
        type: 'unbilled_attendance',
        message: `${unbilledAttendanceCount} jour(s) non facturé(s) ce mois-ci (présences + absences).`,
        severity: requireAllBilled ? 'error' : 'warning'
      });

      if (requireAllBilled) {
        blockers.push({
          type: 'unbilled_days',
          message: 'Toutes les présences doivent être facturées avant cette action.',
          action: 'Générer la facture du mois'
        });
      }
    }
  } catch (err) {
    logger.warn(`[BillingCheck] Error checking attendance for ${childId}:`, err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. AVERTISSEMENTS TEMPORELS
  // ─────────────────────────────────────────────────────────────────────────────
  if (isEndOfMonth()) {
    warnings.push({
      type: 'end_of_month',
      message: `Fin de mois proche. Il est recommandé d'appliquer les changements au ${getNextMonthStart()}.`,
      severity: 'info'
    });
  } else if (isMidMonth()) {
    warnings.push({
      type: 'mid_month_change',
      message: 'Modification en milieu de mois. La facturation du mois sera potentiellement recalculée.',
      severity: 'warning'
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // RÉSULTAT FINAL
  // ─────────────────────────────────────────────────────────────────────────────
  const result: BillingCheckResult = {
    hasPendingInvoice,
    pendingInvoiceAmount,
    pendingInvoiceId,
    pendingInvoiceCount,
    hasUnbilledAttendance,
    unbilledAttendanceCount,
    unbilledAttendanceDays,
    lastInvoiceDate,
    canProceed: blockers.length === 0,
    warnings,
    blockers
  };

  logger.info(`[BillingCheck] Result for ${childId}: canProceed=${result.canProceed}, warnings=${warnings.length}, blockers=${blockers.length}`);

  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHORTCUTS FOR COMMON ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Vérifie les obligations avant révocation de contrat
 * - Bloque si présences non facturées (requireAllBilled: true)
 * - Bloque si factures impayées (requireFullPayment: true)
 */
export async function checkBeforeContractRevoke(childId: string): Promise<BillingCheckResult> {
  return checkBillingObligations({
    childId,
    requireFullPayment: true,
    requireAllBilled: true,
    actionType: 'revoke_contract'
  });
}

/**
 * Vérifie les obligations avant approbation de planning
 * - Non bloquant par défaut (warnings seulement)
 */
export async function checkBeforeScheduleApprove(childId: string): Promise<BillingCheckResult> {
  return checkBillingObligations({
    childId,
    requireFullPayment: false,
    requireAllBilled: false,
    actionType: 'approve_schedule'
  });
}

/**
 * Vérifie les obligations avant modification de planning
 * - Non bloquant par défaut (warnings seulement)
 */
export async function checkBeforeScheduleModify(childId: string): Promise<BillingCheckResult> {
  return checkBillingObligations({
    childId,
    requireFullPayment: false,
    requireAllBilled: false,
    actionType: 'modify_schedule'
  });
}

/**
 * Vérifie les obligations strict - bloque si factures impayées OU présences non facturées
 */
export async function checkBillingStrict(childId: string): Promise<BillingCheckResult> {
  return checkBillingObligations({
    childId,
    requireFullPayment: true,
    requireAllBilled: true,
    actionType: 'other'
  });
}

/**
 * Vérifie les obligations avant suppression d'un enfant
 * - Bloque si factures impayées (requireFullPayment)
 * - Warning si présences non facturées
 */
export async function checkBeforeChildDelete(childId: string): Promise<BillingCheckResult> {
  return checkBillingObligations({
    childId,
    requireFullPayment: true,  // Bloquer si factures impayées
    requireAllBilled: false,   // Warning seulement pour présences non facturées
    actionType: 'close_file'
  });
}

/**
 * Vérifie les obligations avant suppression d'un parent/famille
 * Vérifie TOUS les enfants associés
 */
export async function checkBeforeParentDelete(parentId: string): Promise<{ 
  canProceed: boolean; 
  childrenResults: { childId: string; childName: string; result: BillingCheckResult }[];
  summary: { totalWarnings: number; totalBlockers: number };
}> {
  const db = getDb();
  
  // Trouver tous les enfants du parent
  const children = await db.collection('children').find({
    parent_ids: parentId
  }).toArray();

  const childrenResults: { childId: string; childName: string; result: BillingCheckResult }[] = [];
  let totalWarnings = 0;
  let totalBlockers = 0;
  let canProceed = true;

  for (const child of children) {
    const result = await checkBeforeChildDelete(child.child_id);
    childrenResults.push({
      childId: child.child_id,
      childName: `${child.first_name} ${child.last_name}`,
      result
    });
    totalWarnings += result.warnings.length;
    totalBlockers += result.blockers.length;
    if (!result.canProceed) {
      canProceed = false;
    }
  }

  return {
    canProceed,
    childrenResults,
    summary: { totalWarnings, totalBlockers }
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 🆕 BATCH FUNCTIONS FOR LISTS
// ═══════════════════════════════════════════════════════════════════════════════

export interface UnbilledAttendanceBatch {
  [childId: string]: {
    count: number;
    days: string[];      // Dates formatées FR pour affichage
    datesISO: string[];  // Dates ISO pour filtrage par période de contrat
  };
}

/**
 * Récupère les présences non facturées pour plusieurs enfants en une seule requête.
 * Optimisé pour les listes de contrats.
 * @param childIds Liste des IDs enfants
 * @param checkMonth Mois à vérifier (défaut: mois en cours)
 */
export async function getBatchUnbilledAttendance(
  childIds: string[],
  checkMonth?: Date
): Promise<UnbilledAttendanceBatch> {
  const db = getDb();
  
  const targetMonth = checkMonth || new Date();
  const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
  const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);
  const startStr = getDateOnly(startOfMonth);
  const endStr = getDateOnly(endOfMonth);

  try {
    // Attendances du mois pour ces enfants - non facturées
    // On inclut TOUTES les attendances (présences + absences) car les absences injustifiées sont aussi facturées en forfait
    const attendances = await db.collection('attendance').find({
      child_id: { $in: childIds },
      date: { $gte: startStr, $lte: endStr },
      $or: [{ invoice_id: { $exists: false } }, { invoice_id: null }]
    }).toArray();

    // Grouper par enfant
    const result: UnbilledAttendanceBatch = {};
    for (const att of attendances) {
      const cid = String(att.child_id);
      if (!result[cid]) {
        result[cid] = { count: 0, days: [], datesISO: [] };
      }
      result[cid].count++;
      result[cid].days.push(new Date(att.date).toLocaleDateString('fr-FR'));
      result[cid].datesISO.push(att.date); // Date ISO pour filtrage
    }

    return result;
  } catch (err) {
    logger.warn('[BillingCheck] Error in getBatchUnbilledAttendance:', err);
    return {};
  }
}

export default {
  checkBillingObligations,
  checkBeforeContractRevoke,
  checkBeforeScheduleApprove,
  checkBeforeScheduleModify,
  checkBillingStrict,
  checkBeforeChildDelete,
  checkBeforeParentDelete,
  getBatchUnbilledAttendance,
  formatAmountCents,
  getMaxContractEndDate
};
