/**
 * Pricing Calculator Utility
 * Module centralisé pour tous les calculs de tarification
 * Utilisable dans: Simulateur, Profil Parent, Facturation
 */

import { getDateOnly } from './date';

// Types
export interface TarifHoraire {
  tranche1: number;
  tranche2: number;
  tranche3: number;
}

export interface Forfait {
  tarifHoraire: TarifHoraire;
  jours: number;
  heuresAnnuelles: number;
}

export interface PlafondRevenu {
  tranche1: number;
  tranche2: number;
  tranche3: number;
}

export interface AidePaje {
  tranche1: number;
  tranche2: number;
  tranche3: number;
}

export interface PricingConfig {
  couple: Record<number, PlafondRevenu>;
  isolé: Record<number, PlafondRevenu>;  // Majoration par enfant supplémentaire au-delà de 4 (CAF 2025)
  majoration_enfant_supplementaire?: {
    couple: PlafondRevenu; // Montant à ajouter par enfant supp
    isolé: PlafondRevenu;
  };
  // Majoration handicap enfant (applique le plafond isolé même si couple)
  majoration_handicap?: boolean;  // Plafonds PAJE: le montant maximum remboursable (85% du coût, plafonné)
  plafondsPaje: {
    couple: {
      '0-3': AidePaje;  // Plafonds par tranche
      '3-6': AidePaje;
    };
    isolé: {
      '0-3': AidePaje;
      '3-6': AidePaje;
    };
  };
  forfaits: Forfait[];
  fraisDossier: number;
  creditImpotPlafond: number;
  // Taux de prise en charge PAJE (85% du coût réel)
  tauxPaje: number;
}

export interface PricingResult {
  tranche: 'basse' | 'moyenne' | 'haute';
  tarifHoraire: string;
  tarifMensuel: string;
  aidePaje: string;
  plafondPaje: string;        // Le plafond applicable
  coutApresPaje: string;
  creditImpotMensuel: string;
  coutMensuelReel: string;
  fraisDossier: number;
  heuresAnnuelles: number;
  tarifAnnuel?: string;
  // Nouveaux champs pour mode occasionnel
  tarifDemiJournee?: string;  // Tarif par demi-journée (mode occasionnel)
  tarifJournee?: string;      // Tarif par journée complète (mode occasionnel)
}

export interface CalculationParams {
  revenus: number;
  nbEnfants: number;
  ageEnfant: '0-3' | '3-6';
  situation: 'couple' | 'isolé';
  joursParSemaine: number;
  handicap: boolean;
  mode?: 'forfait' | 'occasionnel';  // Mode de facturation
}

// Configuration tarifaire 2025 (source: service-public.gouv.fr/particuliers/vosdroits/F345)
export const PRICING_CONFIG: PricingConfig = {
  couple: {
    1: { tranche1: 24333, tranche2: 54075, tranche3: 54075 },
    2: { tranche1: 27786, tranche2: 61751, tranche3: 61751 },
    3: { tranche1: 31239, tranche2: 69427, tranche3: 69427 },
    4: { tranche1: 34692, tranche2: 77103, tranche3: 77103 },
  },
  isolé: {
    1: { tranche1: 34066, tranche2: 75705, tranche3: 75705 },
    2: { tranche1: 38900, tranche2: 86451, tranche3: 86451 },
    3: { tranche1: 43734, tranche2: 97197, tranche3: 97197 },
    4: { tranche1: 48568, tranche2: 107943, tranche3: 107943 },
  },
  // Plafonds PAJE mensuels max par tranche (CAF rembourse 85% du coût, plafonné à ces valeurs)
  plafondsPaje: {
    couple: {
      '0-3': { tranche1: 984.26, tranche2: 848.47, tranche3: 712.72 },
      '3-6': { tranche1: 492.13, tranche2: 424.24, tranche3: 356.36 },
    },
    isolé: {
      '0-3': { tranche1: 1279.54, tranche2: 1103.01, tranche3: 926.54 },
      '3-6': { tranche1: 639.77, tranche2: 551.51, tranche3: 463.28 },
    },
  },
  forfaits: [
    { tarifHoraire: { tranche1: 10, tranche2: 10, tranche3: 10 }, jours: 0.5, heuresAnnuelles: 235 },
    { tarifHoraire: { tranche1: 9.8, tranche2: 9.9, tranche3: 10 }, jours: 1, heuresAnnuelles: 470 },
    { tarifHoraire: { tranche1: 9.6, tranche2: 9.9, tranche3: 9.9 }, jours: 1.5, heuresAnnuelles: 705 },
    { tarifHoraire: { tranche1: 9.3, tranche2: 9.7, tranche3: 9.8 }, jours: 2, heuresAnnuelles: 940 },
    { tarifHoraire: { tranche1: 9, tranche2: 9.5, tranche3: 9.7 }, jours: 2.5, heuresAnnuelles: 1175 },
    { tarifHoraire: { tranche1: 8.7, tranche2: 9, tranche3: 9.5 }, jours: 3, heuresAnnuelles: 1410 },
    { tarifHoraire: { tranche1: 8.2, tranche2: 8.6, tranche3: 9 }, jours: 3.5, heuresAnnuelles: 1645 },
    { tarifHoraire: { tranche1: 7.8, tranche2: 8, tranche3: 8.5 }, jours: 4, heuresAnnuelles: 1880 },
    { tarifHoraire: { tranche1: 7.5, tranche2: 7.8, tranche3: 8.2 }, jours: 4.5, heuresAnnuelles: 2115 },
    { tarifHoraire: { tranche1: 7.3, tranche2: 7.7, tranche3: 8 }, jours: 5, heuresAnnuelles: 2350 },
  ],
  fraisDossier: 70,
  creditImpotPlafond: 1750,
  tauxPaje: 0.85,  // La CAF rembourse 85% du coût réel
  // Majoration par enfant supplémentaire au-delà de 4 (CAF 2025)
  // Calculé sur base des incréments entre 3 et 4 enfants
  majoration_enfant_supplementaire: {
    couple: { tranche1: 3453, tranche2: 7676, tranche3: 7676 },
    isolé: { tranche1: 4834, tranche2: 10746, tranche3: 10746 },
  },
  majoration_handicap: true, // Handicap donne droit aux plafonds isolé
};

/**
 * Détermine la tranche de revenu
 * Supporte plus de 4 enfants avec majoration par enfant supplémentaire
 * @param config - Configuration optionnelle (utilise PRICING_CONFIG par défaut)
 * @param handicap - Si true, applique les plafonds 'isolé' même pour les couples
 */
export function determineTranche(
  revenus: number,
  nbEnfants: number,
  situation: 'couple' | 'isolé',
  config: PricingConfig = PRICING_CONFIG,
  handicap: boolean = false
): 'tranche1' | 'tranche2' | 'tranche3' {
  // Appliquer plafonds isolé si handicap (majoration CAF)
  const effectiveSituation = (handicap && config.majoration_handicap) ? 'isolé' : situation;
  
  const nbEnfantsNum = Math.max(1, nbEnfants);
  
  // Pour 1-4 enfants, utiliser les plafonds prédéfinis
  if (nbEnfantsNum <= 4) {
    const plafonds = config[effectiveSituation][nbEnfantsNum];
    if (!plafonds) return 'tranche3'; // Fallback
    
    if (revenus <= plafonds.tranche1) return 'tranche1';
    if (revenus <= plafonds.tranche2) return 'tranche2';
    return 'tranche3';
  }
  
  // Pour 5+ enfants, calculer les plafonds avec majoration par enfant supplémentaire
  const basePlafonds = config[effectiveSituation][4]; // Base: 4 enfants
  const majoration = config.majoration_enfant_supplementaire?.[effectiveSituation];
  
  if (!basePlafonds || !majoration) return 'tranche3'; // Fallback
  
  const enfantsSupp = nbEnfantsNum - 4;
  const plafonds = {
    tranche1: basePlafonds.tranche1 + (majoration.tranche1 * enfantsSupp),
    tranche2: basePlafonds.tranche2 + (majoration.tranche2 * enfantsSupp),
    tranche3: basePlafonds.tranche3 + (majoration.tranche3 * enfantsSupp),
  };
  
  if (revenus <= plafonds.tranche1) return 'tranche1';
  if (revenus <= plafonds.tranche2) return 'tranche2';
  return 'tranche3';
}

/**
 * Calcule la tarification complète
 * Supporte 2 modes:
 * - FORFAIT: tarif mensuel fixe basé sur le contrat (heures annuelles / 12)
 * - OCCASIONNEL: tarif à la présence (tarif horaire × heures réelles)
 * 
 * PAJE = min(total_facturé × 0.85, plafond_tranche)
 * @param pricingConfig - Configuration optionnelle depuis la BDD (utilise PRICING_CONFIG par défaut)
 */
export function calculatePricing(params: CalculationParams, pricingConfig?: PricingConfig): PricingResult {
  // Validate config has required structure, fallback to default if not
  const hasValidStructure = pricingConfig && 
    pricingConfig.couple && 
    pricingConfig.isolé && 
    pricingConfig.forfaits &&
    pricingConfig.plafondsPaje;
  
  const config: PricingConfig = hasValidStructure ? pricingConfig : PRICING_CONFIG;
  
  const {
    revenus,
    nbEnfants,
    ageEnfant,
    situation: inputSituation,
    joursParSemaine,
    handicap,
    mode = 'forfait',  // Par défaut: forfait
  } = params;

  // Normaliser les données
  const revenuNum = Math.max(0, revenus);
  const nbEnfantsNum = Math.max(1, nbEnfants); // Supporte maintenant plus de 4 enfants
  const joursNum = parseFloat(String(joursParSemaine));
  // Note: handicap peut donner droit aux plafonds 'isolé' même si couple
  // Cette logique est maintenant gérée dans determineTranche
  const situation = inputSituation === 'isolé' ? 'isolé' : 'couple';

  // Déterminer la tranche (avec support pour enfants > 4 et majorations handicap)
  const tranche = determineTranche(revenuNum, nbEnfantsNum, situation, config, handicap);

  // Trouver le forfait correspondant aux jours (même en mode occasionnel, pour le tarif horaire)
  const forfait = config.forfaits.find((f) => f.jours === joursNum);
  if (!forfait) {
    throw new Error(`Aucun forfait trouvé pour ${joursNum} jour(s)`);
  }

  if (!forfait.tarifHoraire?.[tranche]) {
    throw new Error(`Tranche invalide : ${tranche}`);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CALCULS DE BASE
  // ═══════════════════════════════════════════════════════════════════════════
  const tarifHoraire = forfait.tarifHoraire[tranche];
  const heuresAnnuelles = forfait.heuresAnnuelles;
  
  // Mode FORFAIT: tarif mensuel = (heures annuelles × tarif horaire) / 12
  // Mode OCCASIONNEL: le tarif mensuel est variable (calculé sur les présences réelles)
  const tarifAnnuel = heuresAnnuelles * tarifHoraire;
  const tarifMensuel = tarifAnnuel / 12;

  // Tarifs pour mode occasionnel (5h15 par demi-journée, 10h30 par journée)
  const tarifDemiJournee = tarifHoraire * CRECHE_CONFIG.HOURS_PER_HALF_OCCASIONNEL_DAY;
  const tarifJournee = tarifDemiJournee * 2;

  // ═══════════════════════════════════════════════════════════════════════════
  // CALCUL PAJE (CMG) - 85% du coût réel, plafonné
  // ═══════════════════════════════════════════════════════════════════════════
  // La PAJE rembourse 85% du coût mensuel facturé, dans la limite du plafond
  // Si handicap, on utilise les plafonds 'isolé' même pour les couples (majoration CAF)
  const effectiveSituation = (handicap && config.majoration_handicap) ? 'isolé' : situation;
  const tauxPaje = config.tauxPaje ?? 0.85;
  const plafondPaje = config.plafondsPaje?.[effectiveSituation]?.[ageEnfant]?.[tranche] ?? 0;
  
  // PAJE = min(tarifMensuel × 0.85, plafond)
  const aidePajeCalculee = tarifMensuel * tauxPaje;
  const aidePaje = Math.min(aidePajeCalculee, plafondPaje);

  // ═══════════════════════════════════════════════════════════════════════════
  // COÛT APRÈS PAJE
  // ═══════════════════════════════════════════════════════════════════════════
  // Le reste à charge = tarifMensuel - aidePaje (minimum 15% à charge obligatoire)
  const resteAChargeMinimum = tarifMensuel * 0.15;
  const coutApresPaje = Math.max(resteAChargeMinimum, tarifMensuel - aidePaje);
  const coutAnnuelApresPaje = coutApresPaje * 12;

  // ═══════════════════════════════════════════════════════════════════════════
  // CRÉDIT D'IMPÔT (50% plafonné à 1750€/an)
  // ═══════════════════════════════════════════════════════════════════════════
  const creditImpotPlafond = config.creditImpotPlafond ?? 1750;
  const creditImpotAnnuel = Math.min(coutAnnuelApresPaje * 0.5, creditImpotPlafond);
  const creditImpotMensuel = creditImpotAnnuel / 12;

  // Coût mensuel réel après toutes les aides
  const coutMensuelReel = coutApresPaje - creditImpotMensuel;

  return {
    tranche: tranche === 'tranche1' ? 'basse' : tranche === 'tranche2' ? 'moyenne' : 'haute',
    tarifHoraire: tarifHoraire.toFixed(2),
    tarifMensuel: tarifMensuel.toFixed(2),
    tarifAnnuel: tarifAnnuel.toFixed(2),
    aidePaje: aidePaje.toFixed(2),
    plafondPaje: plafondPaje.toFixed(2),
    coutApresPaje: coutApresPaje.toFixed(2),
    creditImpotMensuel: creditImpotMensuel.toFixed(2),
    coutMensuelReel: coutMensuelReel.toFixed(2),
    fraisDossier: config.fraisDossier ?? 70,
    heuresAnnuelles: heuresAnnuelles,
    // Tarifs occasionnel
    tarifDemiJournee: tarifDemiJournee.toFixed(2),
    tarifJournee: tarifJournee.toFixed(2),
  };
}

/**
 * Calcule la PAJE pour un montant facturé donné (mode occasionnel)
 * @param montantFacture - Le montant total facturé ce mois
 * @param situation - couple ou isolé
 * @param ageEnfant - 0-3 ou 3-6
 * @param tranche - tranche1, tranche2 ou tranche3
 * @param pricingConfig - Configuration optionnelle (utilise PRICING_CONFIG par défaut)
 * @returns L'aide PAJE applicable
 */
export function calculatePajeForAmount(
  montantFacture: number,
  situation: 'couple' | 'isolé',
  ageEnfant: '0-3' | '3-6',
  tranche: 'tranche1' | 'tranche2' | 'tranche3',
  pricingConfig?: PricingConfig
): { aidePaje: number; plafond: number; tauxApplique: number } {
  const config = pricingConfig || PRICING_CONFIG;
  const plafond = config.plafondsPaje?.[situation]?.[ageEnfant]?.[tranche] ?? 0;
  const tauxPaje = config.tauxPaje ?? 0.85;
  const aidePajeCalculee = montantFacture * tauxPaje;
  const aidePaje = Math.min(aidePajeCalculee, plafond);
  
  return {
    aidePaje: Math.round(aidePaje * 100) / 100,
    plafond,
    tauxApplique: montantFacture > 0 ? aidePaje / montantFacture : 0
  };
}

/**
 * Calcule le coût mensuel selon un planning donné
 */
export function calculateMonthlyFromSchedule(
  schedule: Record<string, { am: boolean; pm: boolean }>,
  tarifHoraire: number,
  heuresParDemiJournee: number = CRECHE_CONFIG.HOURS_PER_HALF_FORFAIT_DAY // Matin ou après-midi = 5.25h généralement
): number {
  const demiJournees = Object.values(schedule).filter(
    (day) => day.am || day.pm
  ).length * 2;

  const heuresPrelevees = Object.values(schedule).reduce((total, day) => {
    return (
      total +
      (day.am ? heuresParDemiJournee : 0) +
      (day.pm ? heuresParDemiJournee : 0)
    );
  }, 0);

  return (heuresPrelevees * tarifHoraire) / 4.33; // 4.33 semaines/mois en moyenne
}

/**
 * Récupère tous les forfaits disponibles
 * @param pricingConfig - Configuration optionnelle (utilise PRICING_CONFIG par défaut)
 */
export function getAvailableForfaits(pricingConfig?: PricingConfig): Forfait[] {
  const config = pricingConfig || PRICING_CONFIG;
  return config.forfaits || PRICING_CONFIG.forfaits;
}

/**
 * Récupère les jours disponibles pour les forfaits
 * @param pricingConfig - Configuration optionnelle (utilise PRICING_CONFIG par défaut)
 */
export function getAvailableDays(pricingConfig?: PricingConfig): number[] {
  const config = pricingConfig || PRICING_CONFIG;
  return (config.forfaits || PRICING_CONFIG.forfaits).map((f) => f.jours);
}

/**
 * Formatte un montant en euros
 */
export function formatEuro(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(num);
}

// ═══════════════════════════════════════════════════════════════════════════
// FONCTIONS DE PRORATISATION (47 semaines d'ouverture par an)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Constantes de la crèche
 * 
 * DISTINCTION CRITIQUE:
 * - FORFAIT: basé sur 47 semaines/an → 1 demi-journée = 5h
 * - OCCASIONNEL: horaires réels crèche (7h30-12h45 / 12h45-18h00) → 1 demi-journée ≈ 5h15 ≈ 5.25h
 */
export const CRECHE_CONFIG = {
  WEEKS_PER_YEAR: 47,           // Semaines ouvertes par an (pour forfaits)
  CLOSED_WEEKS: 5,              // Semaines fermées (2 décembre + 3 été)
  MONTHS_PER_YEAR: 12,
  WORKING_DAYS_PER_WEEK: 5,
  HOURS_PER_HALF_OCCASIONNEL_DAY: 5.25,  // Horaires réels: 5h15 ≈ 5.25h
  HOURS_PER_HALF_FORFAIT_DAY: 5,         // Base forfaitaire (47 semaines/an)
  REGISTRATION_FEE: 70,         // Frais de dossier
};

/**
 * Calcule le tarif journalier proratisé basé sur 47 semaines
 * Le coût annuel est lissé sur 12 mois mais basé sur 47 semaines réelles
 */
export function calculateDailyRate(tarifMensuel: number, joursParSemaine: number): number {
  // Coût annuel = tarif mensuel × 12
  // Ce coût correspond à 47 semaines × jours/semaine
  const coutAnnuel = tarifMensuel * 12;
  const joursAnnuels = CRECHE_CONFIG.WEEKS_PER_YEAR * joursParSemaine;
  
  return joursAnnuels > 0 ? coutAnnuel / joursAnnuels : 0;
}

/**
 * Calcule le tarif de la demi-journée en mode occasionnel
 * Mode occasionnel utilise les horaires réels de la crèche
 * 7h30-12h45 (matin) = 5h15 ou 12h45-18h00 (après-midi) = 5h15 ≈ 5.25h
 * (À ne pas confondre avec forfait qui utilise 5h sur 47 semaines)
 * @param tarifHoraire - Tarif horaire
 * @returns Montant pour une demi-journée (5.25h)
 */
export function calculateHalfDayRateOccasional(tarifHoraire: number): number {
  return tarifHoraire * CRECHE_CONFIG.HOURS_PER_HALF_OCCASIONNEL_DAY;
}

/**
 * Calcule le tarif d'une journée complète en mode occasionnel
 * Mode occasionnel utilise les horaires réels de la crèche
 * Journée complète: 7h30-18h00 = 10h30 ≈ 10.5h
 * (À ne pas confondre avec forfait qui utilise 10h sur 47 semaines)
 * @param tarifHoraire - Tarif horaire
 * @returns Montant pour une journée complète (10.5h = 2 × 5.25h)
 */
export function calculateFullDayRateOccasional(tarifHoraire: number): number {
  return tarifHoraire * CRECHE_CONFIG.HOURS_PER_HALF_OCCASIONNEL_DAY * 2;
}

/**
 * Calcule le montant de facturation en mode occasionnel
 * @param tarifHoraire - Tarif horaire
 * @param heures - Nombre d'heures à facturer
 * @returns Montant à facturer
 */
export function calculateOccasionalAmount(tarifHoraire: number, heures: number): number {
  return tarifHoraire * heures;
}

/**
 * Calcule le prorata pour une période donnée
 * @param periodStart - Date de début de la période à facturer
 * @param periodEnd - Date de fin de la période à facturer
 * @param schedule - Planning hebdomadaire (jours où l'enfant vient)
 * @param tarifMensuel - Tarif mensuel de base
 * @returns Objet avec le montant proratisé et les détails
 */
export function calculateProrata(
  periodStart: Date,
  periodEnd: Date,
  schedule: Record<string, { am?: boolean | { enabled: boolean }; pm?: boolean | { enabled: boolean } }>,
  tarifMensuel: number
): {
  montantProrata: number;
  joursFactures: number;
  joursTotal: number;
  demiJourneesFacturees: number;
  ratio: number;
  details: string;
} {
  const dayMap: Record<number, string> = {
    0: 'sunday',
    1: 'monday',
    2: 'tuesday',
    3: 'wednesday',
    4: 'thursday',
    5: 'friday',
    6: 'saturday'
  };

  let demiJourneesFacturees = 0;
  const current = new Date(periodStart);
  const detailDays: string[] = [];

  // Compter les demi-journées planifiées dans la période
  while (current <= periodEnd) {
    const dayName = dayMap[current.getDay()];
    const daySchedule = schedule[dayName];

    if (daySchedule) {
      const amEnabled = typeof daySchedule.am === 'object' 
        ? daySchedule.am?.enabled 
        : daySchedule.am;
      const pmEnabled = typeof daySchedule.pm === 'object' 
        ? daySchedule.pm?.enabled 
        : daySchedule.pm;

      if (amEnabled || pmEnabled) {
        if (amEnabled) demiJourneesFacturees++;
        if (pmEnabled) demiJourneesFacturees++;
        detailDays.push(getDateOnly(current));
      }
    }

    current.setDate(current.getDate() + 1);
  }

  // Calculer le ratio par rapport à un mois complet
  // Un mois standard = 4.33 semaines × jours/semaine × 2 demi-journées
  const joursParSemaine = Object.values(schedule).filter(day => {
    const amEnabled = typeof day.am === 'object' ? day.am?.enabled : day.am;
    const pmEnabled = typeof day.pm === 'object' ? day.pm?.enabled : day.pm;
    return amEnabled || pmEnabled;
  }).length;

  const demiJourneesMensuellesStandard = joursParSemaine * 2 * 4.33;
  const ratio = demiJourneesMensuellesStandard > 0 
    ? demiJourneesFacturees / demiJourneesMensuellesStandard 
    : 0;

  const montantProrata = tarifMensuel * ratio;

  return {
    montantProrata: Math.round(montantProrata * 100) / 100,
    joursFactures: Math.ceil(demiJourneesFacturees / 2),
    joursTotal: Math.ceil(demiJourneesMensuellesStandard / 2),
    demiJourneesFacturees,
    ratio: Math.round(ratio * 10000) / 10000,
    details: `${demiJourneesFacturees} demi-journées sur ${Math.round(demiJourneesMensuellesStandard)} (${(ratio * 100).toFixed(1)}%)`
  };
}

/**
 * Calcule le montant de caution (équivalent à 1 mois de garde)
 */
export function calculateDeposit(tarifMensuel: number): number {
  return parseFloat(tarifMensuel.toString());
}

/**
 * Vérifie si c'est la première facture d'un enfant
 * (basé sur l'historique des factures)
 */
export function shouldIncludeFirstInvoiceFees(
  existingInvoicesCount: number,
  isFirstInvoiceOverride?: boolean
): boolean {
  if (isFirstInvoiceOverride !== undefined) {
    return isFirstInvoiceOverride;
  }
  return existingInvoicesCount === 0;
}

/**
 * Calcule le tarif proratisé pour fin de contrat
 * Utilise la proratisation sur 47 semaines
 */
export function calculateClosingAmount(
  contractEndDate: Date,
  lastFullMonthStart: Date,
  schedule: Record<string, { am?: boolean | { enabled: boolean }; pm?: boolean | { enabled: boolean } }>,
  tarifMensuel: number
): {
  montant: number;
  joursFactures: number;
  demiJournees: number;
  details: string;
} {
  const prorata = calculateProrata(
    lastFullMonthStart,
    contractEndDate,
    schedule,
    tarifMensuel
  );

  return {
    montant: prorata.montantProrata,
    joursFactures: prorata.joursFactures,
    demiJournees: prorata.demiJourneesFacturees,
    details: `Facture de clôture: ${prorata.details}`
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// PRORATA TEMPORIS - BASE HORAIRE MENSUELLE (Article 5.2 contrat type)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Interface d'entrée pour le calcul de la base horaire mensuelle
 */
export interface ProrataTemporisInput {
  /** Heures hebdomadaires contractuelles (ou nb demi-journées × 5.5h en mode demi-journée) */
  weeklyHours: number;
  /** Date de début du contrat ou de la période */
  startDate: Date;
  /** Date de fin du contrat ou de la période */
  endDate: Date;
  /** Nombre de semaines de fermeture annuelle de la crèche (défaut: CRECHE_CONFIG.CLOSED_WEEKS = 5) */
  annualClosureWeeks?: number;
}

/**
 * Interface de sortie pour le calcul de la base horaire mensuelle
 */
export interface ProrataTemporisOutput {
  /** Base horaire mensuelle ARRONDIE À L'ENTIER SUPÉRIEUR */
  monthlyHourBase: number;
  /** True si année complète (47 semaines), false si prorata */
  isFullYear: boolean;
  /** Nombre de semaines effectives (après déduction des fermetures) */
  effectiveWeeks: number;
  /** Nombre de mois effectifs (arrondi à l'entier supérieur) */
  effectiveMonths: number;
  /** Semaines brutes (avant déduction des fermetures) */
  rawWeeks: number;
  /** Semaines de fermeture déduites */
  closureWeeksDeducted: number;
  /** Détail du calcul pour traçabilité */
  calculationDetails: string;
}

/**
 * Calcule le nombre de semaines entre deux dates
 * @param startDate - Date de début
 * @param endDate - Date de fin
 * @returns Nombre de semaines (peut être décimal)
 */
export function calculateWeeksBetweenDates(startDate: Date, endDate: Date): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  // Différence en millisecondes
  const diffMs = end.getTime() - start.getTime();
  
  // Convertir en semaines (7 jours × 24h × 60min × 60sec × 1000ms)
  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  
  return diffMs / msPerWeek;
}

/**
 * Calcule le nombre de mois entre deux dates (arrondi à l'entier supérieur)
 * @param startDate - Date de début
 * @param endDate - Date de fin
 * @returns Nombre de mois arrondi à l'entier supérieur
 */
export function calculateMonthsBetweenDates(startDate: Date, endDate: Date): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  // Calculer la différence en mois
  const yearDiff = end.getFullYear() - start.getFullYear();
  const monthDiff = end.getMonth() - start.getMonth();
  const dayDiff = end.getDate() - start.getDate();
  
  // Total en mois (décimal)
  let totalMonths = yearDiff * 12 + monthDiff;
  
  // Ajouter la fraction du mois si jours restants
  if (dayDiff > 0) {
    // Il y a des jours en plus → on arrondit au mois supérieur
    totalMonths += 1;
  } else if (dayDiff < 0) {
    // On est avant le même jour du mois → déjà compté
  } else {
    // Même jour → mois complet, ajouter 1 si pas déjà inclus
    totalMonths += 1;
  }
  
  // Minimum 1 mois
  return Math.max(1, totalMonths);
}

/**
 * Calcule les semaines de fermeture à déduire en fonction de la période
 * La crèche ferme généralement 5 semaines/an (2 décembre + 3 été)
 * Cette fonction calcule le prorata des semaines de fermeture pour une période donnée
 * 
 * @param startDate - Date de début de la période
 * @param endDate - Date de fin de la période
 * @param totalAnnualClosureWeeks - Total des semaines de fermeture annuelle (défaut: 5)
 * @returns Nombre de semaines de fermeture à déduire pour cette période
 */
export function calculateClosureWeeksForPeriod(
  startDate: Date,
  endDate: Date,
  totalAnnualClosureWeeks: number = CRECHE_CONFIG.CLOSED_WEEKS
): number {
  const rawWeeks = calculateWeeksBetweenDates(startDate, endDate);
  
  // Ratio de la période par rapport à une année complète (52 semaines)
  const yearRatio = rawWeeks / 52;
  
  // Prorata des semaines de fermeture
  return yearRatio * totalAnnualClosureWeeks;
}

/**
 * Détermine si une période couvre une année complète d'accueil
 * Une année complète = 47 semaines effectives ou plus (52 - 5 semaines fermeture)
 * 
 * @param startDate - Date de début
 * @param endDate - Date de fin
 * @param annualClosureWeeks - Semaines de fermeture (défaut: 5)
 * @returns true si année complète
 */
export function isFullYearContract(
  startDate: Date,
  endDate: Date,
  annualClosureWeeks: number = CRECHE_CONFIG.CLOSED_WEEKS
): boolean {
  const rawWeeks = calculateWeeksBetweenDates(startDate, endDate);
  const closureWeeks = calculateClosureWeeksForPeriod(startDate, endDate, annualClosureWeeks);
  const effectiveWeeks = rawWeeks - closureWeeks;
  
  // 47 semaines ou plus = année complète
  return effectiveWeeks >= CRECHE_CONFIG.WEEKS_PER_YEAR;
}

/**
 * FONCTION PRINCIPALE: Calcule la base horaire mensuelle avec prorata temporis
 * 
 * FORMULES APPLIQUÉES:
 * 
 * 1. ANNÉE COMPLÈTE (47 semaines ou plus):
 *    Base horaire mensuelle = Heures hebdo × 47 semaines / 12 mois
 * 
 * 2. ACCUEIL EN COURS D'ANNÉE (prorata temporis):
 *    Base horaire mensuelle = A × B / C
 *    Où:
 *    - A = Heures hebdomadaires (article 5.2 du contrat)
 *    - B = Semaines entre dates - Semaines de fermeture (proratisées)
 *    - C = Nombre de mois (arrondi à l'entier supérieur)
 * 
 * IMPORTANT: La base horaire mensuelle est TOUJOURS arrondie à l'entier supérieur
 * 
 * @param input - Paramètres d'entrée (heures hebdo, dates, fermetures)
 * @returns Résultat avec base horaire et détails de calcul
 */
export function calculateProrataTemporis(input: ProrataTemporisInput): ProrataTemporisOutput {
  const {
    weeklyHours,
    startDate,
    endDate,
    annualClosureWeeks = CRECHE_CONFIG.CLOSED_WEEKS
  } = input;
  
  // Validation des entrées
  if (weeklyHours <= 0) {
    throw new Error('Les heures hebdomadaires doivent être positives');
  }
  
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  if (end <= start) {
    throw new Error('La date de fin doit être après la date de début');
  }
  
  // Calculs de base
  const rawWeeks = calculateWeeksBetweenDates(start, end);
  const closureWeeksDeducted = calculateClosureWeeksForPeriod(start, end, annualClosureWeeks);
  const effectiveWeeks = Math.max(0, rawWeeks - closureWeeksDeducted);
  const effectiveMonths = calculateMonthsBetweenDates(start, end);
  
  // Déterminer si année complète
  const isFullYear = effectiveWeeks >= CRECHE_CONFIG.WEEKS_PER_YEAR;
  
  let monthlyHourBaseRaw: number;
  let calculationDetails: string;
  
  if (isFullYear) {
    // FORMULE ANNÉE COMPLÈTE:
    // Base = Heures hebdo × 47 semaines / 12 mois
    monthlyHourBaseRaw = (weeklyHours * CRECHE_CONFIG.WEEKS_PER_YEAR) / CRECHE_CONFIG.MONTHS_PER_YEAR;
    
    calculationDetails = 
      `Année complète: ${weeklyHours}h/sem × ${CRECHE_CONFIG.WEEKS_PER_YEAR} sem / ${CRECHE_CONFIG.MONTHS_PER_YEAR} mois = ${monthlyHourBaseRaw.toFixed(2)}h → ${Math.ceil(monthlyHourBaseRaw)}h (arrondi sup)`;
  } else {
    // FORMULE PRORATA TEMPORIS:
    // Base = A × B / C
    // A = heures hebdomadaires
    // B = semaines effectives (après déduction fermetures)
    // C = mois effectifs (arrondi sup)
    monthlyHourBaseRaw = (weeklyHours * effectiveWeeks) / effectiveMonths;
    
    calculationDetails = 
      `Prorata: ${weeklyHours}h/sem × ${effectiveWeeks.toFixed(2)} sem / ${effectiveMonths} mois = ${monthlyHourBaseRaw.toFixed(2)}h → ${Math.ceil(monthlyHourBaseRaw)}h (arrondi sup)\n` +
      `  • Semaines brutes: ${rawWeeks.toFixed(2)}\n` +
      `  • Fermetures déduites: ${closureWeeksDeducted.toFixed(2)} sem\n` +
      `  • Période: ${getDateOnly(start)} → ${getDateOnly(end)}`;
  }
  
  // ARRONDI À L'ENTIER SUPÉRIEUR (règle obligatoire)
  const monthlyHourBase = Math.ceil(monthlyHourBaseRaw);
  
  return {
    monthlyHourBase,
    isFullYear,
    effectiveWeeks: Math.round(effectiveWeeks * 100) / 100,
    effectiveMonths,
    rawWeeks: Math.round(rawWeeks * 100) / 100,
    closureWeeksDeducted: Math.round(closureWeeksDeducted * 100) / 100,
    calculationDetails
  };
}

/**
 * Calcule la base horaire mensuelle à partir du nombre de demi-journées par semaine
 * Utile quand on connaît le planning en demi-journées plutôt qu'en heures
 * 
 * @param halfDaysPerWeek - Nombre de demi-journées par semaine
 * @param startDate - Date de début
 * @param endDate - Date de fin
 * @param annualClosureWeeks - Semaines de fermeture (défaut: 5)
 * @param hoursPerHalfDay - Heures par demi-journée (défaut: 5.5h selon article 5.2)
 * @returns Résultat du calcul prorata temporis
 */
export function calculateProrataFromHalfDays(
  halfDaysPerWeek: number,
  startDate: Date,
  endDate: Date,
  annualClosureWeeks: number = CRECHE_CONFIG.CLOSED_WEEKS,
  hoursPerHalfDay: number = 5.5
): ProrataTemporisOutput {
  const weeklyHours = halfDaysPerWeek * hoursPerHalfDay;
  
  return calculateProrataTemporis({
    weeklyHours,
    startDate,
    endDate,
    annualClosureWeeks
  });
}

/**
 * Cas d'utilisation: Arrivée en cours d'année
 * Calcule la base horaire pour un enfant qui arrive après septembre
 * 
 * @param weeklyHours - Heures hebdomadaires prévues
 * @param entryDate - Date d'entrée de l'enfant
 * @param schoolYearEndDate - Date de fin d'année scolaire (généralement 31 août)
 * @param annualClosureWeeks - Semaines de fermeture
 */
export function calculateEntryProrata(
  weeklyHours: number,
  entryDate: Date,
  schoolYearEndDate: Date,
  annualClosureWeeks: number = CRECHE_CONFIG.CLOSED_WEEKS
): ProrataTemporisOutput {
  return calculateProrataTemporis({
    weeklyHours,
    startDate: entryDate,
    endDate: schoolYearEndDate,
    annualClosureWeeks
  });
}

/**
 * Cas d'utilisation: Départ avant fin d'année
 * Calcule la base horaire pour un enfant qui part avant la fin de l'année scolaire
 * 
 * @param weeklyHours - Heures hebdomadaires prévues
 * @param schoolYearStartDate - Date de début d'année scolaire (généralement 1er septembre)
 * @param exitDate - Date de départ de l'enfant
 * @param annualClosureWeeks - Semaines de fermeture
 */
export function calculateExitProrata(
  weeklyHours: number,
  schoolYearStartDate: Date,
  exitDate: Date,
  annualClosureWeeks: number = CRECHE_CONFIG.CLOSED_WEEKS
): ProrataTemporisOutput {
  return calculateProrataTemporis({
    weeklyHours,
    startDate: schoolYearStartDate,
    endDate: exitDate,
    annualClosureWeeks
  });
}

/**
 * Calcule le montant mensuel à facturer à partir de la base horaire et du tarif
 * 
 * @param monthlyHourBase - Base horaire mensuelle (déjà arrondie)
 * @param hourlyRate - Tarif horaire en euros
 * @returns Montant mensuel à facturer
 */
export function calculateMonthlyAmountFromHourBase(
  monthlyHourBase: number,
  hourlyRate: number
): number {
  return Math.round(monthlyHourBase * hourlyRate * 100) / 100;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PSU (Prestation de Service Unique) — Calcul participation familiale
// ═══════════════════════════════════════════════════════════════════════════════

import type { PsuConfigData } from '../../modules/settings/psu-config.schema';
import { DEFAULT_PSU_CONFIG_2026 } from '../../modules/settings/psu-config.schema';

export interface PsuCalculationParams {
  /** Revenus annuels nets N-2 (les deux parents cumulés) */
  revenus_annuels: number;
  /** Nombre d'enfants à charge (1, 2, 3, 4+) */
  nb_enfants: number;
  /** Enfant en situation de handicap (réduit le taux d'effort de 30%) */
  handicap?: boolean;
}

export interface PsuPricingResult {
  /** Taux d'effort appliqué (ex: 0.000619 pour 0.0619%) */
  taux_effort: number;
  /** Tarif horaire brut avant plancher/plafond */
  tarif_horaire_brut: number;
  /** Tarif horaire effectivement appliqué (après clamp plancher/plafond) */
  tarif_horaire: number;
  /** Plancher horaire appliqué */
  plancher_horaire: number;
  /** Plafond horaire calculé (basé sur plafond ressources) */
  plafond_horaire: number;
  /** true si le plancher a été appliqué */
  plancher_applique: boolean;
  /** true si le plafond a été appliqué */
  plafond_applique: boolean;
}

/**
 * Récupère le taux d'effort CNAF pour un nombre d'enfants donné
 */
export function getPsuTauxEffort(
  nbEnfants: number,
  psuConfig: PsuConfigData = DEFAULT_PSU_CONFIG_2026
): number {
  const n = Math.max(1, nbEnfants);
  // Trouver le taux pour ce nombre d'enfants, ou le dernier (10+ = taux 10 enfants)
  const entry = psuConfig.taux_effort.find(t => t.nb_enfants === n)
    || psuConfig.taux_effort[psuConfig.taux_effort.length - 1];
  return entry ? entry.taux / 100 : 0.000619; // Fallback 1 enfant en %
}

/**
 * Calcule le tarif horaire PSU pour une famille
 * 
 * Formule: tarif = (revenus_annuels / 12) × taux_effort
 * Avec plancher et plafond horaires.
 * 
 * @param params - Revenus, nombre d'enfants, handicap
 * @param psuConfig - Configuration PSU (défaut: barème CNAF 2026)
 * @returns Résultat complet avec tarifs brut et appliqué
 */
export function calculatePsuPricing(
  params: PsuCalculationParams,
  psuConfig: PsuConfigData = DEFAULT_PSU_CONFIG_2026
): PsuPricingResult {
  const { revenus_annuels, nb_enfants, handicap } = params;

  // 1. Taux d'effort selon le nombre d'enfants
  let tauxEffort = getPsuTauxEffort(nb_enfants, psuConfig);

  // 2. Majoration handicap : réduction du taux d'effort
  if (handicap && psuConfig.majoration_handicap > 0) {
    tauxEffort = tauxEffort * (1 - psuConfig.majoration_handicap);
  }

  // 3. Calcul du tarif horaire brut
  const revenuMensuel = Math.max(0, revenus_annuels) / 12;
  const tarifBrut = revenuMensuel * tauxEffort;

  // 4. Plancher
  const plancher = psuConfig.plancher_horaire;

  // 5. Plafond : tarif calculé sur le plafond de ressources
  const plafondRevenuMensuel = psuConfig.plafond_ressources_annuel / 12;
  const plafondHoraire = plafondRevenuMensuel * tauxEffort;

  // 6. Clamp entre plancher et plafond
  const plancherApplique = tarifBrut < plancher;
  const plafondApplique = tarifBrut > plafondHoraire;
  const tarifApplique = Math.max(plancher, Math.min(tarifBrut, plafondHoraire));

  return {
    taux_effort: tauxEffort,
    tarif_horaire_brut: Math.round(tarifBrut * 10000) / 10000, // 4 décimales
    tarif_horaire: Math.round(tarifApplique * 100) / 100, // 2 décimales (€)
    plancher_horaire: plancher,
    plafond_horaire: Math.round(plafondHoraire * 100) / 100,
    plancher_applique: plancherApplique,
    plafond_applique: plafondApplique,
  };
}

/**
 * Calcule le montant mensuel PSU pour une famille
 * 
 * @param tarifHoraire - Tarif horaire appliqué (après plancher/plafond)
 * @param heures - Nombre d'heures facturées pour le mois
 * @returns Montant mensuel facturé
 */
export function calculatePsuMonthlyAmount(
  tarifHoraire: number,
  heures: number
): number {
  return Math.round(Math.max(0, tarifHoraire * heures) * 100) / 100;
}
