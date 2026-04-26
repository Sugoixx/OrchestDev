/**
 * ⚠️  CENTRALIZED FILE — Contract Content (471 lignes) — DUPLIQUÉ
 * 
 * Source unique de vérité pour contrat : types, constantes, texte juridique
 * 
 * ⚠️ DUPLIQUÉ DANS DEUX ENDROITS — SYNC OBLIGATOIRE:
 *   → backend/src/shared/contract-content.ts
 *   → frontend/src/shared/contract-content.ts
 * 
 * Avant modifier: vérifier cette modification s'applique à BOTH copies
 * Commande sync: diff backend/src/shared/contract-content.ts frontend/src/shared/contract-content.ts
 * 
 * Utilisé par:
 *  - Backend contract-html-template.ts (génération HTML/PDF contrats)
 *  - Frontend ContractModal.tsx (rendu JSX + signature)
 */

// ====== TYPES ======

export interface DaySlot {
  enabled: boolean;
  startTime?: string | null;
  endTime?: string | null;
  mealIncluded?: boolean;
}

export interface DaySchedule {
  am: DaySlot;
  pm: DaySlot;
}

export interface WeeklySchedule {
  monday?: DaySchedule;
  tuesday?: DaySchedule;
  wednesday?: DaySchedule;
  thursday?: DaySchedule;
  friday?: DaySchedule;
}

export interface ContractParent {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address?: string;
  city?: string;
  postalCode?: string;
}

export interface ContractStructure {
  name: string;
  address: string;
  phone: string;
  email: string;
  siret?: string;
  director_name?: string;
  capacite?: number;
  type: string;
  agrement?: string;
  frais_dossier?: number;
  depot_garantie?: number;
  depot_garantie_encaisse?: boolean;
}

export interface ContractChild {
  child_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  allergies: string[];
  diet?: string | null;
}

export interface ContractData {
  contract_id: string;
  inscription_id: string;
  child_id: string;
  generated_at: string;
  status: 'draft' | 'sent_for_signature' | 'signed' | 'finished_awaiting_billing' | 'terminated' | 'rejected' | 'closed';
  yousign_signature_request_id?: string;
  yousign_signer_url?: string;
  signed_at?: string;
  closed_at?: string;
  close_reason?: string;
  signature_method?: 'yousign' | 'email_link' | 'paper';
  signer_ip?: string;
  paper_contract_path?: string;
  signed_pdf_path?: string;
  is_transition_contract?: boolean;
  previous_contract_id?: string;
  next_contract_id?: string;
  signed_contract_end_date?: string;
  scheduled_closure_date?: string;
  scheduled_closure_reason?: string;
  scheduled_closure_at?: string;

  structure: ContractStructure;
  child: ContractChild;
  parent1: ContractParent;
  parent2?: ContractParent;

  contract_start_date: string;
  contract_end_date: string;
  schedule: WeeklySchedule;
  schedule_type?: 'single' | 'alternating';
  oddWeekSchedule?: WeeklySchedule;
  signed_facturing_mode?: string;
  facturing_mode?: string;

  tarification?: {
    mode: 'PSU' | 'PAJE';
    revenus_annuels?: number;
    nb_enfants_charge?: number;
    taux_effort?: number;
    taux_horaire?: number;
    plafond_caf?: number;
    plancher_horaire?: number;
    heures_mensuelles_estimees?: number;
    montant_mensuel_estime?: number;
  };
}

// ====== CONSTANTES ======

export const HALF_DAY_HOURS = 5.5;
export const WEEKS_PER_YEAR = 47;
export const MONTHS_PER_YEAR = 12;

export const DAYS_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'] as const;

export const DAYS_FR: Record<string, string> = {
  monday: 'Lundi',
  tuesday: 'Mardi',
  wednesday: 'Mercredi',
  thursday: 'Jeudi',
  friday: 'Vendredi',
};

// ====== HELPERS ======

export function fmtDate(d?: string): string {
  if (!d) return '_______________';
  try {
    return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch { return d; }
}

export function fmtDateShort(d?: string): string {
  if (!d) return '___/___/______';
  try { return new Date(d).toLocaleDateString('fr-FR'); }
  catch { return d; }
}

export function fmtMoney(amount?: number): string {
  if (amount == null) return '—';
  return amount.toFixed(2).replace('.', ',') + ' €';
}

export function countAge(dateOfBirth: string): string {
  const birth = new Date(dateOfBirth);
  const now = new Date();
  const months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  if (months < 12) return `${months} mois`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem > 0 ? `${years} an${years > 1 ? 's' : ''} et ${rem} mois` : `${years} an${years > 1 ? 's' : ''}`;
}

export function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Compte le nombre de demi-journées activées par semaine */
export function countWeeklyHalfDays(schedule: WeeklySchedule): number {
  let total = 0;
  for (const day of DAYS_ORDER) {
    const d = schedule[day];
    if (!d) continue;
    if (d.am?.enabled && d.am.startTime && d.am.endTime) total += 1;
    if (d.pm?.enabled && d.pm.startTime && d.pm.endTime) total += 1;
  }
  return total;
}

/** Calcule le nombre de demi-journées effectif (moyenne si planning alterné) */
export function getEffectiveWeeklyHalfDays(data: { schedule: WeeklySchedule; schedule_type?: string; oddWeekSchedule?: WeeklySchedule }): number {
  if (data.schedule_type === 'alternating' && data.oddWeekSchedule) {
    return (countWeeklyHalfDays(data.schedule) + countWeeklyHalfDays(data.oddWeekSchedule)) / 2;
  }
  return countWeeklyHalfDays(data.schedule);
}

/** Heures forfaitaires hebdomadaires */
export function getWeeklyHours(data: { schedule: WeeklySchedule; schedule_type?: string; oddWeekSchedule?: WeeklySchedule }): number {
  return getEffectiveWeeklyHalfDays(data) * HALF_DAY_HOURS;
}

/** Heures mensuelles estimées (base 47 semaines / 12 mois) */
export function getMonthlyHours(data: { schedule: WeeklySchedule; schedule_type?: string; oddWeekSchedule?: WeeklySchedule }): number {
  return Math.round(getWeeklyHours(data) * WEEKS_PER_YEAR / MONTHS_PER_YEAR * 10) / 10;
}

/**
 * Returns the effective weekly schedule for a given date.
 * For alternating schedules, picks even or odd week based on ISO week number.
 */
export function getEffectiveScheduleForDate(
  data: { schedule: any; oddWeekSchedule?: any; schedule_type?: string; scheduleType?: string },
  date: Date
): any {
  const type = data.schedule_type || data.scheduleType || 'single';
  if (type !== 'alternating' || !data.oddWeekSchedule) {
    return data.schedule;
  }
  // Vanilla JS ISO week number calculation (no date-fns dependency)
  const startOfYear = new Date(date.getFullYear(), 0, 1);
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / 86400000) + 1;
  const weekNum = Math.ceil((dayOfYear + startOfYear.getDay()) / 7);
  return weekNum % 2 === 0 ? data.schedule : data.oddWeekSchedule;
}

/** Planning vide par défaut */
export function getDefaultSchedule(): WeeklySchedule {
  const mkSlot = (enabled: boolean, start: string, end: string): DaySlot => ({ enabled, startTime: start, endTime: end, mealIncluded: true });
  return {
    monday: { am: mkSlot(false, '07:30', '11:30'), pm: mkSlot(false, '11:30', '18:00') },
    tuesday: { am: mkSlot(false, '07:30', '11:30'), pm: mkSlot(false, '11:30', '18:00') },
    wednesday: { am: mkSlot(false, '07:30', '11:30'), pm: mkSlot(false, '11:30', '18:00') },
    thursday: { am: mkSlot(false, '07:30', '11:30'), pm: mkSlot(false, '11:30', '18:00') },
    friday: { am: mkSlot(false, '07:30', '11:30'), pm: mkSlot(false, '11:30', '18:00') },
  };
}

// ====== TEXTE JURIDIQUE DES ARTICLES ======
// Source unique de vérité pour tout le contenu textuel du contrat

export const CONTRACT_ARTICLES = {
  article1: {
    title: 'Article 1 — Objet',
    getContent: (data: ContractData) =>
      `Le présent contrat a pour objet de définir les conditions d'accueil de l'enfant ${data.child.first_name} ${data.child.last_name} au sein de la structure d'accueil collective ${data.structure.name}. Il fixe les droits et obligations réciproques des parties en conformité avec les articles L.2324-1 et R.2324-27 du Code de la Santé Publique.`,
  },

  article4: {
    title: 'Article 4 — Durée du contrat',
    getIntro: (data: ContractData) =>
      `Suite à la demande des représentants légaux, une place au sein de la structure est réservée à compter du ${fmtDate(data.contract_start_date)} et jusqu'au ${fmtDate(data.contract_end_date)} dans le cadre d'un accueil régulier.`,
    clause: `Le présent contrat est établi pour la période définie ci-dessus. Il prend fin de plein droit à la date d'échéance, sauf renouvellement écrit signé par les deux parties. Aucune tacite reconduction n'est applicable sans nouveau contrat signé.`,
  },

  article5: {
    title: 'Article 5 — Temps d\'accueil de l\'enfant',
    clauses: {
      '5.1': {
        title: '5.1 — Heures d\'ouverture',
        text: `La structure est ouverte du lundi au vendredi. L'amplitude horaire maximale d'accueil est de 11 heures par journée, conformément à l'article R.2324-27 du Code de la Santé Publique.`,
      },
      '5.2': {
        title: '5.2 — Planning hebdomadaire',
        getText: () => `L'accueil de l'enfant se fera selon le planning de présence hebdomadaire suivant. La facturation s'effectue à la demi-journée (1 demi-journée = ${HALF_DAY_HOURS}h forfaitaires).`,
      },
      '5.3': {
        title: '5.3 — Accueil supplémentaire',
        text: `Toute demande d'accueil en dehors des jours et heures indiqués à l'article 5.2 devra faire l'objet d'une demande préalable écrite au moins 15 jours ouvrables avant. Si acceptée, elle sera facturée au taux horaire en vigueur, majoré de 10 %.`,
      },
      '5.4': {
        title: '5.4 — Absences',
        text: `Toute demande d'absence devra faire l'objet d'une demande préalable écrite au moins 15 jours ouvrables avant la date de l'absence de l'enfant. Les absences, prévues ou non, ne seront pas déduites de la facturation. Seules les semaines de fermeture de la structure pour congés annuels sont déductibles (cf. article 5.5).`,
      },
      '5.5': {
        title: '5.5 — Fermetures annuelles',
        text: `La structure est ouverte 47 semaines par an et sera fermée pour congés annuels (dates communiquées en début d'année). La structure est également fermée les jours fériés. Ces fermetures ne donnent pas lieu à facturation.`,
      },
      '5.6': {
        title: '5.6 — Fermetures exceptionnelles',
        text: `La structure pourra être fermée un maximum de 6 jours par an, pour rénovation, petits travaux ou formation du personnel. Les dates seront communiquées dès que possible.`,
      },
      '5.7': {
        title: '5.7 — Heures d\'arrivée et de départ',
        text: `Les enfants sont accueillis le matin aux heures prévues au planning contractuel. Les représentants légaux sont priés de respecter scrupuleusement les horaires d'arrivée et de départ. En cas de retard, les représentants légaux devront prévenir la structure par téléphone.`,
      },
    },
    planningNote: `* Calcul : 1 demi-journée = ${HALF_DAY_HOURS} heures forfaitaires, quel que soit l'horaire réel de présence. Heures mensuelles variables selon le calendrier.`,
  },

  article6: {
    title: 'Article 6 — Modalités d\'accueil de l\'enfant',
    clauses: {
      '6.1': {
        title: '6.1 — Règlement de fonctionnement et projet pédagogique',
        getText: (data: ContractData) => `Les représentants légaux déclarent avoir pris connaissance du Règlement de Fonctionnement et du projet pédagogique de ${data.structure.name} et s'engagent à les respecter dans leur intégralité. Ces documents font partie intégrante du présent contrat.`,
      },
      '6.2': {
        title: '6.2 — Alimentation',
        text: `La structure fournit les repas ; cette prestation est comprise dans le tarif horaire. En cas d'allergie ou de régime alimentaire spécifique, les représentants légaux devront fournir un certificat médical instaurant un protocole d'accueil individualisé (PAI) élaboré entre les représentants légaux, le médecin et la structure.`,
      },
      '6.3': {
        title: '6.3 — Hygiène',
        text: `La structure fournit les produits d'hygiène courants (savon, coton, couches). Les représentants légaux souhaitant utiliser des produits spécifiques pourront les fournir à leurs frais.`,
      },
      '6.4': {
        title: '6.4 — Santé et médicaments',
        text: `Les représentants légaux doivent fournir avant le démarrage de l'accueil un certificat médical de non contre-indication à la vie en collectivité ainsi qu'une ordonnance au poids de délivrance du paracétamol. Les ordonnances de paracétamol devront être réactualisées tous les 3 mois pour les enfants de moins de 12 mois et tous les 6 mois pour les enfants de plus de 12 mois. La non-fourniture des ordonnances dans les délais fixés ci-dessus entraîne la suspension de l'accueil jusqu'à leur fourniture, sans déduction sur la facturation. Aucun traitement médical, à l'exclusion du paracétamol, ne sera administré par le personnel de la structure. Les représentants légaux ont la possibilité de venir administrer les traitements médicaux à la structure sous leur entière responsabilité.`,
      },
      '6.5': {
        title: '6.5 — Maladies à éviction',
        text: `En cas de maladie, les représentants légaux sont invités à garder leurs enfants. L'enfant ne sera pas accueilli s'il a contracté une maladie à éviction (coqueluche, rougeole, scarlatine, gastro-entérite, etc.). Un certificat médical de retour pourra être demandé. Si la structure estime que l'état de santé de l'enfant nécessite un traitement ou du repos, les représentants légaux seront prévenus et devront venir récupérer leur enfant.`,
      },
      '6.6': {
        title: '6.6 — Vaccinations',
        text: `Conformément à l'article L.3111-2 du Code de la Santé Publique, les enfants nés à compter du 1er janvier 2018 doivent être à jour de leurs 11 vaccinations obligatoires : Antidiphtérique, Antitétanique, Antipoliomyélitique, Coqueluche, Haemophilus influenzae de type b, Hépatite B, Pneumocoque, Méningocoque de sérogroupe C, Rougeole, Oreillons, Rubéole. Les représentants légaux devront fournir la photocopie des pages vaccinales du carnet de santé. Lorsqu'une ou plusieurs vaccinations font défaut, l'enfant est accueilli provisoirement. Le maintien dans la collectivité est subordonné à la réalisation des vaccinations dans un délai de 3 mois conformément au calendrier vaccinal. Au-delà de ce délai, l'enfant ne sera plus accueilli tant qu'il ne sera pas à jour. Le contrat reste maintenu (la non-vaccination n'est pas une clause de résiliation) et la facturation continue pendant les jours d'absence liés à la non-vaccination.`,
      },
      '6.7': {
        title: '6.7 — Personnes autorisées',
        text: `Seules les personnes figurant au dossier d'inscription et munies d'une autorisation écrite des représentants légaux sont autorisées à récupérer l'enfant. Une pièce d'identité pourra être demandée.`,
      },
      '6.8': {
        title: '6.8 — Mesures de sécurité',
        text: `Le port de bijoux (collier, boucles d'oreilles) est strictement interdit en raison du danger qu'il représente. Les représentants légaux devront s'assurer que leur enfant n'introduit pas de petits objets (billes, bonbons, barrettes, pièces de monnaie) en raison du risque d'ingestion.`,
      },
      '6.9': {
        title: '6.9 — Photos et vidéos',
        text: `Les représentants légaux autorisent l'équipe de la structure à photographier / filmer leur enfant dans le cadre des activités proposées. Ces images seront exclusivement destinées à l'usage des familles (cahier de vie, supports pédagogiques) et ne seront pas diffusées sans accord préalable.`,
      },
      '6.10': {
        title: '6.10 — Sorties',
        text: `Les représentants légaux autorisent leur enfant à participer aux sorties organisées par l'équipe de la structure (médiathèque, parc, marché, etc.).`,
      },
      '6.11': {
        title: '6.11 — Responsabilité civile',
        text: `Les représentants légaux déclarent être couverts par une assurance responsabilité civile pour l'enfant et s'engagent à la maintenir active pendant toute la durée du contrat.`,
      },
      '6.12': {
        title: '6.12 — Respect de l\'équipe, des locaux et des familles',
        text: `La structure est un lieu d'accueil pour les enfants. Toute atteinte physique ou morale (insultes, irrespects, comportement agressif) de la part des représentants légaux ou de leurs tiers, envers le personnel, les autres familles ou les locaux, entraînera la résiliation immédiate du contrat.`,
      },
    },
  },

  article7: {
    title: 'Article 7 — Tarification et facturation',
    facturationNote: `La facturation s'effectue à la demi-journée, soit ${HALF_DAY_HOURS}h forfaitaires par demi-journée, indépendamment de la durée réelle de présence. Une demi-journée entamée est due intégralement.`,
    clauses: {
      '7.1': {
        title: '7.1 — Base de facturation mensuelle',
        getText: () => `La facturation est basée sur les demi-journées contractuelles (1 demi-journée = ${HALF_DAY_HOURS}h forfaitaires). Pour un accueil sur une année complète, la base horaire mensuelle est calculée selon la formule : Base mensuelle = (Demi-journées/sem. × ${HALF_DAY_HOURS}h) × 47 semaines / 12 mois. Pour un accueil en cours d'année, la base est calculée prorata temporis. La base horaire mensuelle est toujours arrondie à l'entier supérieur.`,
      },
      '7.2': {
        title: '7.2 — Déductions autorisées',
        text: `Sont déductibles de la facturation uniquement les semaines de fermeture de la structure pour congés annuels stipulées à l'article 5.5. Cette déduction est comprise dans le calcul de la base horaire mensuelle (article 7.1). Les absences pour maladie, congés ou tout autre motif sont facturées intégralement.`,
      },
      '7.3': {
        title: '7.3 — Montant facturé',
        getText: () => `La facture mensuelle est établie en appliquant le tarif horaire aux heures forfaitaires contractuelles. Toute demi-journée entamée (prévue ou non) est due intégralement (${HALF_DAY_HOURS}h forfaitaires). Les heures supplémentaires au-delà du planning contractuel sont facturées au tarif horaire en vigueur.`,
      },
      '7.4': {
        title: '7.4 — Retards',
        text: `Les retards durant les heures d'ouverture seront facturés par tranche d'1/4 heure au taux horaire en vigueur (tout 1/4 d'heure entamé sera dû). Les retards au-delà des heures d'ouverture seront facturés au taux de 25 € par heure entamée.`,
      },
      '7.5': {
        title: '7.5 — Mode et délai de règlement',
        text: `Les factures sont éditées le 1er jour de chaque mois et doivent être réglées sous 8 jours, soit le 9ème jour du mois au plus tard. Le règlement s'effectue par prélèvement automatique. Les règlements par virement, CESU ou chèque sont acceptés à titre ponctuel, sous réserve qu'une autorisation de prélèvement ait été signée.`,
      },
      '7.6': {
        title: '7.6 — Impayés',
        text: `Toute facture non intégralement soldée dans un délai de 15 jours calendaires suivant la date limite de paiement (soit le 24ème jour du mois) sera considérée comme impayée. En cas d'impayé, la structure pourra résilier le contrat immédiatement (cf. article 10.2). À défaut de paiement, des pénalités de retard égales à 3 fois le taux d'intérêt légal seront appliquées (C. com. art. L.441-6), calculées à partir de la date limite de paiement.`,
      },
      '7.7': {
        title: '7.7 — Frais d\'inscription',
        getText: (data: ContractData) => {
          const frais = (data.structure as any).frais_dossier;
          return frais != null
            ? `Les frais d'inscription s'élèvent à ${fmtMoney(frais)} par enfant et par an. Les frais d'inscription encaissés ne sont pas remboursables et sont définitivement acquis à la structure.`
            : `Les frais d'inscription sont communiqués séparément. Les frais d'inscription encaissés ne sont pas remboursables et sont définitivement acquis à la structure.`;
        },
      },
    },
  },

  article8: {
    title: 'Article 8 — Aide de la CAF',
    paragraphs: [
      `Les représentants légaux règlent l'intégralité de leur facture auprès de la structure. Ils pourront ensuite, sur facture acquittée, demander à la CAF le versement du Complément de libre choix du mode de garde (CMG), aide attribuée dans le cadre d'un accueil en micro-crèche.`,
      `Le CMG est versé sous conditions de revenus et de situation. Les représentants légaux sont invités à se rapprocher rapidement de la CAF pour connaître leurs droits. La demande d'aide doit impérativement être envoyée avant la fin du premier mois d'accueil.`,
      `L'aide de la CAF est plafonnée à 85 % du montant de la facture. Un minimum de 15 % restera toujours à la charge des familles. La structure n'est pas responsable des versements ou des délais de traitement des dossiers de la CAF.`,
    ],
  },

  article9: {
    title: 'Article 9 — Révision du contrat',
    clauses: {
      '9.1': {
        title: '9.1 — Modalités de révision',
        text: `Les représentants légaux peuvent demander la révision de leur planning hebdomadaire pour les motifs suivants : modification des horaires de travail, mutation, perte d'emploi, changement de situation familiale, changement de domicile. La structure est libre d'accepter ou non ces demandes.`,
      },
      '9.2': {
        title: '9.2 — Nouveau contrat',
        text: `En cas d'acceptation, un nouveau contrat sera établi et signé par les deux parties, se substituant intégralement au présent contrat. Le recours à la signature électronique garantissant l'intégrité des données signées, tout avenant est exclu : toute modification donne lieu à un nouveau contrat. Le nouveau contrat annulera et remplacera le présent contrat dans son intégralité. Les modifications seront effectives à partir du 1er jour du mois suivant la signature du nouveau contrat.`,
      },
      '9.3': {
        title: '9.3 — Règle de calcul en cas de modification',
        text: `La base horaire mensuelle sera recalculée selon les règles de l'article 7.1, en tenant compte uniquement du nouveau total d'heures hebdomadaires. Le nombre de semaines et le nombre de mois calculés avant le nouveau contrat restent inchangés. Le montant de la facture mensuelle sera établi selon les règles de l'article 7.3, en tenant compte de la nouvelle base horaire et du taux horaire correspondant.`,
      },
    },
  },

  article10: {
    title: 'Article 10 — Résiliation',
    clauses: {
      '10.1': {
        title: '10.1 — Résiliation à l\'initiative de la famille',
        text: `Les représentants légaux ont la possibilité de résilier le contrat uniquement dans les cas suivants : Changement de domicile de plus de 5 km par rapport au domicile précédent, Perte d'emploi d'un des deux représentants légaux, Mutation d'un des deux représentants légaux, Changement de situation familiale (décès, naissance). Les représentants légaux devront fournir un justificatif écrit du changement intervenu. Un préavis d'un mois notifié par lettre recommandée avec accusé de réception est requis. Durant la période de préavis, la participation familiale reste due intégralement sur une période minimale de 2 mois à compter de la date de notification.`,
      },
      '10.2': {
        title: '10.2 — Résiliation à l\'initiative de la structure',
        text: `La structure peut résilier le contrat en cas de non-respect du règlement intérieur, de non-paiement (cf. article 7.4), d'atteinte physique ou morale envers le personnel ou les autres familles, ou de tout manquement grave. La résiliation est alors immédiate et sans préavis. En cas de fermeture définitive de la structure, un préavis de 3 mois sera respecté.`,
      },
      '10.3': {
        title: '10.3 — Résiliation d\'un commun accord',
        text: `Les parties peuvent résilier le contrat d'un commun accord, sous réserve du respect d'un préavis d'un mois.`,
      },
      '10.4': {
        title: '10.4 — Rupture avant accueil',
        text: `En cas de rupture du contrat, quel qu'en soit le motif, avant l'accueil effectif de l'enfant, les représentants légaux seront redevables d'une indemnité forfaitaire de 600 € au titre du préjudice subi par la structure.`,
      },
    },
  },

  article11: {
    title: 'Article 11 — Protection des données personnelles (RGPD)',
    getParagraphs: (data: ContractData) => [
      `Conformément au Règlement Général sur la Protection des Données (RGPD — UE 2016/679), les données personnelles collectées dans le cadre de ce contrat sont traitées par ${data.structure.name} en qualité de responsable de traitement, aux seules fins de gestion de l'accueil de l'enfant et de la relation contractuelle.`,
      `Ces données sont conservées pendant la durée du contrat et 5 ans après son terme, conformément aux obligations légales. Vous disposez d'un droit d'accès, de rectification, d'effacement et de portabilité de vos données, ainsi que du droit de vous opposer à leur traitement, en contactant : ${data.structure.email}.`,
    ],
  },

  acceptance: {
    getText: (data: ContractData) => {
      const parentNames = data.parent2
        ? `${data.parent1.firstName} ${data.parent1.lastName} et ${data.parent2.firstName} ${data.parent2.lastName}`
        : `${data.parent1.firstName} ${data.parent1.lastName}`;
      return `${parentNames} déclarent avoir pris connaissance et accepter sans réserve les termes du présent contrat ainsi que le Règlement de Fonctionnement de ${data.structure.name}, remis ce jour. Le contrat est établi en deux exemplaires originaux, un remis à chaque partie.`;
    },
  },
};

/** Helper: noms complets des parents */
export function getParentNames(data: ContractData): string {
  return data.parent2
    ? `${data.parent1.firstName} ${data.parent1.lastName} et ${data.parent2.firstName} ${data.parent2.lastName}`
    : `${data.parent1.firstName} ${data.parent1.lastName}`;
}

/** Helper: adresse formatée du parent */
export function getParentAddress(data: ContractData): string {
  return [
    data.parent1.address,
    data.parent1.postalCode && data.parent1.city
      ? `${data.parent1.postalCode} ${data.parent1.city}`
      : data.parent1.city || data.parent1.postalCode,
  ].filter(Boolean).join(', ');
}

/** Mode de facturation label */
export function getFacturingLabel(data: ContractData): string {
  const mode = (data as any).signed_facturing_mode || (data as any).facturing_mode || 'forfait';
  return mode === 'forfait'
    ? 'Forfait mensuel (mensualisation sur l\'année)'
    : 'Facturation occasionnelle (à la demi-journée)';
}
