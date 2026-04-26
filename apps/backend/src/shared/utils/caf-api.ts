/**
 * ⚠️  CENTRALIZED FILE — CAF API Integration
 * 
 * Source unique pour intégration API CAF (data.caf.fr)
 * Calculs aides PAJE/CMG - modifications impact facturation directement
 * Utilisé dans invoicing module pour compute aides familiales
 * 
 * Documentation API: https://data.caf.fr/api/explore/v2.1/console
 */

import { logger } from '../../config';
import { getDateOnly } from './date';
import type { PajeConfigData } from '../../modules/settings/paje-config.schema';
import type { PajeAmountDiff, AmountsComparisonResult } from '../../modules/settings/paje-config.schema';

// Base URL de l'API CAF
const CAF_API_BASE = 'https://data.caf.fr/api/explore/v2.1';

// Datasets pertinents pour les données CMG/PAJE
export const CAF_DATASETS = {
  // CMG National - données mensuelles depuis 2016
  cmgNational: 'ndurcmg_s_sitfam_nat',
  // CMG par département
  cmgDepartement: 'ndurcmg_s_sitfam_dep',
  // Taux de couverture petite enfance
  tauxCouverture: 'txcouv_pe_nat',
  // Places en EAJE
  placesEaje: 'nbpla_pe_nat',
};

// Sources officielles pour les barèmes (pas d'API, consultation manuelle requise)
export const OFFICIAL_SOURCES = {
  // Page principale CMG micro-crèche avec tableaux des montants
  cmgMicroCreche: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F345',
  // Index des allocations familiales
  allocationsFamilles: 'https://www.service-public.gouv.fr/particuliers/vosdroits/N156',
  // CAF - Guide CMG
  caf: 'https://www.caf.fr/allocataires/aides-et-demarches/droits-et-prestations/petite-enfance/le-complement-de-libre-choix-du-mode-de-garde',
  // Open Data CAF
  dataGouv: 'https://data.caf.fr/explore/?refine.keyword=+PAJE',
  // Legifrance - Code de la sécurité sociale  
  legifrance: 'https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006073189/LEGISCTA000006172681/',
};

// Mois en français pour parser la date
const FRENCH_MONTHS: Record<string, number> = {
  'janvier': 0, 'février': 1, 'mars': 2, 'avril': 3,
  'mai': 4, 'juin': 5, 'juillet': 6, 'août': 7,
  'septembre': 8, 'octobre': 9, 'novembre': 10, 'décembre': 11,
};

export interface ServicePublicCheckResult {
  success: boolean;
  verifiedDate: string | null;     // Date "Vérifié le" (ex: "01 janvier 2026")
  verifiedDateIso: string | null;  // Date au format ISO
  hasChanged: boolean;
  message: string;
  error?: string;
  amountsCheck?: AmountsComparisonResult;
}

/**
 * Parse une date française "01 janvier 2026" en Date
 */
function parseFrenchDate(dateStr: string): Date | null {
  try {
    // Format attendu: "01 janvier 2026"
    const parts = dateStr.trim().toLowerCase().split(' ');
    if (parts.length !== 3) return null;
    
    const day = parseInt(parts[0], 10);
    const month = FRENCH_MONTHS[parts[1]];
    const year = parseInt(parts[2], 10);
    
    if (isNaN(day) || month === undefined || isNaN(year)) return null;
    
    return new Date(year, month, day);
  } catch {
    return null;
  }
}

// ===================================================================
// SCRAPING MONTANTS CMG DEPUIS SERVICE-PUBLIC.GOUV.FR
// ===================================================================

/**
 * Parse a price value from service-public.gouv.fr
 * Handles: "24 333", "984,26 €", "1 279,54 €", "34 066 €"
 */
function parseSpPrix(value: string): number {
  let cleaned = value.replace(/€/g, '').trim();
  // Remove all spaces (including non-breaking \u00a0)
  cleaned = cleaned.replace(/[\s\u00a0]/g, '');
  cleaned = cleaned.replace(',', '.');
  return parseFloat(cleaned);
}

/**
 * Extract sp-prix values from a single HTML table
 */
function extractTablePrices(tableHtml: string): number[] {
  const pricePattern = /<span class="sp-prix">([\d\s\u00a0,€.]+?)<\/span>/gi;
  const prices: number[] = [];
  let match;
  while ((match = pricePattern.exec(tableHtml)) !== null) {
    const value = parseSpPrix(match[1]);
    if (!isNaN(value)) prices.push(value);
  }
  return prices;
}

interface ScrapedPajeAmounts {
  couple: Record<number, { tranche1: number; tranche2: number }>;
  isolé: Record<number, { tranche1: number; tranche2: number }>;
  plafondsPaje: {
    couple: { '0-3': { tranche1: number; tranche2: number; tranche3: number }; '3-6': { tranche1: number; tranche2: number; tranche3: number } };
    isolé: { '0-3': { tranche1: number; tranche2: number; tranche3: number }; '3-6': { tranche1: number; tranche2: number; tranche3: number } };
  };
}

/**
 * Scrape CMG amounts from the service-public.gouv.fr HTML
 * Extracts from the Micro-crèche section: 4 Couple + 4 Parent isolé tables
 *
 * Each table contains 10 sp-prix values:
 * [0]=plafond_t1, [1]=cmg_03_t1, [2]=cmg_36_t1,
 * [3]=plafond_t1_repeat, [4]=plafond_t2, [5]=cmg_03_t2, [6]=cmg_36_t2,
 * [7]=plafond_t2_repeat, [8]=cmg_03_t3, [9]=cmg_36_t3
 */
export function scrapeServicePublicAmounts(html: string): { success: boolean; data?: ScrapedPajeAmounts; tablesFound: number; error?: string } {
  try {
    const tableRegex = /<table[\s\S]*?<\/table>/gi;
    const allTables = html.match(tableRegex);

    if (!allTables || allTables.length < 8) {
      return { success: false, tablesFound: allTables?.length || 0, error: `${allTables?.length || 0} tables trouvées, 8 minimum attendues` };
    }

    // Filter Couple and Parent isolé tables (first 4 of each = Micro-crèche)
    const coupleTables: string[] = [];
    const isoleTables: string[] = [];
    for (const table of allTables) {
      if (coupleTables.length >= 4 && isoleTables.length >= 4) break;
      const captionMatch = table.match(/titre-tableau-riche[^>]*>\s*([\s\S]*?)<\//);
      const caption = captionMatch ? captionMatch[1].trim() : '';
      if (caption.includes('Couple') && coupleTables.length < 4) {
        coupleTables.push(table);
      } else if (caption.includes('Parent isol') && isoleTables.length < 4) {
        isoleTables.push(table);
      }
    }

    if (coupleTables.length < 4 || isoleTables.length < 4) {
      return { success: false, tablesFound: coupleTables.length + isoleTables.length, error: `Tables insuffisantes: ${coupleTables.length} Couple, ${isoleTables.length} Parent isolé` };
    }

    const data: ScrapedPajeAmounts = {
      couple: {},
      isolé: {},
      plafondsPaje: {
        couple: { '0-3': { tranche1: 0, tranche2: 0, tranche3: 0 }, '3-6': { tranche1: 0, tranche2: 0, tranche3: 0 } },
        isolé: { '0-3': { tranche1: 0, tranche2: 0, tranche3: 0 }, '3-6': { tranche1: 0, tranche2: 0, tranche3: 0 } },
      },
    };

    // Parse Couple tables (1 per enfant count: 1-4)
    for (let i = 0; i < 4; i++) {
      const prices = extractTablePrices(coupleTables[i]);
      if (prices.length >= 10) {
        data.couple[i + 1] = { tranche1: prices[0], tranche2: prices[4] };
        if (i === 0) {
          data.plafondsPaje.couple = {
            '0-3': { tranche1: prices[1], tranche2: prices[5], tranche3: prices[8] },
            '3-6': { tranche1: prices[2], tranche2: prices[6], tranche3: prices[9] },
          };
        }
      }
    }

    // Parse Parent isolé tables
    for (let i = 0; i < 4; i++) {
      const prices = extractTablePrices(isoleTables[i]);
      if (prices.length >= 10) {
        data.isolé[i + 1] = { tranche1: prices[0], tranche2: prices[4] };
        if (i === 0) {
          data.plafondsPaje.isolé = {
            '0-3': { tranche1: prices[1], tranche2: prices[5], tranche3: prices[8] },
            '3-6': { tranche1: prices[2], tranche2: prices[6], tranche3: prices[9] },
          };
        }
      }
    }

    return { success: true, data, tablesFound: 8 };
  } catch (err: any) {
    return { success: false, tablesFound: 0, error: err.message };
  }
}

/**
 * Compare scraped amounts from service-public.gouv.fr with active PAJE config
 */
export function comparePajeAmounts(scraped: ScrapedPajeAmounts, config: PajeConfigData): PajeAmountDiff[] {
  const diffs: PajeAmountDiff[] = [];

  // Compare plafonds de revenus
  for (const situation of ['couple', 'isolé'] as const) {
    const sitLabel = situation === 'couple' ? 'Couple' : 'Parent isolé';
    for (let enfants = 1; enfants <= 4; enfants++) {
      const s = scraped[situation][enfants];
      const c = config[situation][enfants];
      if (!s || !c) continue;
      if (s.tranche1 !== c.tranche1) {
        diffs.push({ field: `${situation}.${enfants}.tranche1`, label: `${sitLabel} ${enfants} enfant(s) — Plafond revenus tranche 1`, scraped: s.tranche1, config: c.tranche1 });
      }
      if (s.tranche2 !== c.tranche2) {
        diffs.push({ field: `${situation}.${enfants}.tranche2`, label: `${sitLabel} ${enfants} enfant(s) — Plafond revenus tranche 2`, scraped: s.tranche2, config: c.tranche2 });
      }
    }
  }

  // Compare plafonds PAJE (CMG monthly max amounts)
  for (const situation of ['couple', 'isolé'] as const) {
    const sitLabel = situation === 'couple' ? 'Couple' : 'Parent isolé';
    for (const age of ['0-3', '3-6'] as const) {
      const ageLabel = age === '0-3' ? '0-3 ans' : '3-6 ans';
      for (const tranche of ['tranche1', 'tranche2', 'tranche3'] as const) {
        const sv = scraped.plafondsPaje[situation][age][tranche];
        const cv = config.plafondsPaje[situation][age][tranche];
        if (sv !== cv) {
          diffs.push({ field: `plafondsPaje.${situation}.${age}.${tranche}`, label: `CMG ${sitLabel} ${ageLabel} — ${tranche}`, scraped: sv, config: cv });
        }
      }
    }
  }

  return diffs;
}

/**
 * Vérifie la date "Vérifié le" sur la page service-public.gouv.fr/F345
 * ET scrape les montants CMG pour comparaison avec la config active
 * Cette vérification est PRIORITAIRE car c'est la source officielle des barèmes
 */
export async function checkServicePublicVerifiedDate(
  lastKnownDate?: string | null,
  activeConfigData?: PajeConfigData | null
): Promise<ServicePublicCheckResult> {
  const pageUrl = OFFICIAL_SOURCES.cmgMicroCreche;
  
  logger.info(`🔍 Vérification de la date sur ${pageUrl}...`);
  
  try {
    const response = await fetch(pageUrl, {
      headers: {
        'Accept': 'text/html',
        'User-Agent': 'Mozilla/5.0 (compatible; LesPetitsMarmailles/1.0)',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      logger.warn(`service-public.gouv.fr returned ${response.status}`);
      return {
        success: false,
        verifiedDate: null,
        verifiedDateIso: null,
        hasChanged: false,
        message: `Erreur HTTP ${response.status} lors de l'accès à la page`,
        error: `HTTP ${response.status}`,
      };
    }

    const html = await response.text();
    
    // Rechercher le pattern "Vérifié le XX XXXX XXXX"
    const verifiedPattern = /Vérifié le (\d{1,2}\s+\w+\s+\d{4})/i;
    const match = html.match(verifiedPattern);
    
    if (!match) {
      logger.warn('Date "Vérifié le" non trouvée sur la page');
      return {
        success: false,
        verifiedDate: null,
        verifiedDateIso: null,
        hasChanged: false,
        message: 'Date de vérification non trouvée sur la page service-public.gouv.fr',
        error: 'Pattern not found',
      };
    }
    
    const verifiedDate = match[1];
    const parsedDate = parseFrenchDate(verifiedDate);
    const verifiedDateIso = parsedDate ? getDateOnly(parsedDate) : null;
    
    // Comparer avec la date connue
    let hasChanged = false;
    if (lastKnownDate && verifiedDateIso) {
      const lastKnownIso = lastKnownDate.includes('T') 
        ? lastKnownDate.split('T')[0] 
        : lastKnownDate;
      hasChanged = verifiedDateIso !== lastKnownIso;
    } else if (!lastKnownDate && verifiedDateIso) {
      hasChanged = false;
    }
    
    // Scraper les montants CMG depuis le HTML
    let amountsCheck: AmountsComparisonResult | undefined;
    const scrapeResult = scrapeServicePublicAmounts(html);
    
    if (scrapeResult.success && scrapeResult.data && activeConfigData) {
      const differences = comparePajeAmounts(scrapeResult.data, activeConfigData);
      amountsCheck = {
        success: true,
        differences,
        hasDifferences: differences.length > 0,
        tablesFound: scrapeResult.tablesFound,
        message: differences.length > 0
          ? `⚠️ ${differences.length} différence(s) détectée(s) entre la page officielle et votre configuration`
          : '✅ Tous les montants correspondent à la page officielle',
      };
      
      if (differences.length > 0) {
        logger.warn(`📊 ${differences.length} différences CMG détectées:`, differences.map(d => `${d.label}: page=${d.scraped} vs config=${d.config}`));
      } else {
        logger.info('📊 Montants CMG vérifiés — aucune différence');
      }
    } else if (!scrapeResult.success) {
      amountsCheck = {
        success: false,
        differences: [],
        hasDifferences: false,
        tablesFound: scrapeResult.tablesFound,
        message: `Impossible d'extraire les montants: ${scrapeResult.error}`,
        error: scrapeResult.error,
      };
    }
    
    const dateMessage = hasChanged 
      ? `⚠️ MISE À JOUR DÉTECTÉE! La page a été mise à jour le ${verifiedDate} (ancienne date: ${lastKnownDate})`
      : `✅ Page vérifiée le ${verifiedDate} - Pas de changement`;
    
    logger.info(dateMessage);
    
    return {
      success: true,
      verifiedDate,
      verifiedDateIso,
      hasChanged,
      message: dateMessage,
      amountsCheck,
    };
    
  } catch (err: any) {
    logger.error('Error checking service-public.gouv.fr:', err.message);
    return {
      success: false,
      verifiedDate: null,
      verifiedDateIso: null,
      hasChanged: false,
      message: `Erreur lors de la vérification: ${err.message}`,
      error: err.message,
    };
  }
}

export interface CafDatasetInfo {
  datasetId: string;
  title: string;
  description: string;
  lastModified: string;
  recordsCount: number;
  theme: string;
  keywords: string[];
}

export interface CafUpdateCheckResult {
  success: boolean;
  checkedAt: string;
  datasets: CafDatasetInfo[];
  latestUpdate: string | null;
  message: string;
  errors?: string[];
}

/**
 * Récupère les métadonnées d'un dataset CAF
 */
async function fetchDatasetInfo(datasetId: string): Promise<CafDatasetInfo | null> {
  try {
    const url = `${CAF_API_BASE}/catalog/datasets/${datasetId}`;
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(10000), // 10s timeout
    });

    if (!response.ok) {
      logger.warn(`CAF API returned ${response.status} for dataset ${datasetId}`);
      return null;
    }

    const data = await response.json() as { metas?: { default?: Record<string, any> } };
    const metas = data.metas?.default || {};

    return {
      datasetId,
      title: metas.title || datasetId,
      description: metas.description?.substring(0, 200) || '',
      lastModified: metas.modified || metas.data_processed || '',
      recordsCount: metas.records_count || 0,
      theme: metas.theme?.[0] || '',
      keywords: metas.keyword || [],
    };
  } catch (err: any) {
    logger.error(`Error fetching CAF dataset ${datasetId}:`, err.message);
    return null;
  }
}

/**
 * Récupère les derniers enregistrements d'un dataset CMG pour vérifier les dates
 */
async function fetchLatestCmgRecords(datasetId: string, limit = 5): Promise<any[]> {
  try {
    const url = `${CAF_API_BASE}/catalog/datasets/${datasetId}/records?limit=${limit}&order_by=dtreffre%20DESC`;
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) return [];

    const data = await response.json() as { results?: any[] };
    return data.results || [];
  } catch (err: any) {
    logger.error(`Error fetching CAF records for ${datasetId}:`, err.message);
    return [];
  }
}

/**
 * Vérifie les dernières mises à jour des données CAF relatives au CMG/PAJE
 */
export async function checkCafDataUpdates(): Promise<CafUpdateCheckResult> {
  const checkedAt = new Date().toISOString();
  const datasets: CafDatasetInfo[] = [];
  const errors: string[] = [];
  let latestUpdate: string | null = null;

  logger.info('🔍 Checking CAF data updates...');

  // Récupérer les infos de chaque dataset pertinent
  for (const [key, datasetId] of Object.entries(CAF_DATASETS)) {
    const info = await fetchDatasetInfo(datasetId);
    if (info) {
      datasets.push(info);
      
      // Trouver la date de mise à jour la plus récente
      if (info.lastModified) {
        if (!latestUpdate || new Date(info.lastModified) > new Date(latestUpdate)) {
          latestUpdate = info.lastModified;
        }
      }
    } else {
      errors.push(`Impossible de récupérer les données pour ${key} (${datasetId})`);
    }
  }

  // Récupérer les derniers enregistrements CMG pour voir les dates de données
  const latestRecords = await fetchLatestCmgRecords(CAF_DATASETS.cmgNational);
  let latestDataDate: string | null = null;
  if (latestRecords.length > 0) {
    latestDataDate = latestRecords[0].dtreffre || null;
  }

  // Construire le message de résumé
  let message = '';
  if (datasets.length === 0) {
    message = 'Impossible de contacter l\'API CAF. Vérifiez manuellement sur data.caf.fr';
  } else {
    const latestDate = latestUpdate ? new Date(latestUpdate).toLocaleDateString('fr-FR') : 'inconnue';
    const dataDate = latestDataDate ? new Date(latestDataDate).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : 'inconnue';
    
    message = `${datasets.length} datasets vérifiés. ` +
      `Dernière mise à jour API: ${latestDate}. ` +
      `Données CMG disponibles jusqu'à: ${dataDate}.`;
  }

  return {
    success: datasets.length > 0,
    checkedAt,
    datasets,
    latestUpdate,
    message,
    errors: errors.length > 0 ? errors : undefined,
  };
}

/**
 * Vérifie si les barèmes PAJE actuels sont potentiellement obsolètes
 * en comparant avec les dates de mise à jour CAF
 */
export async function checkPajeBaremesFreshness(
  currentConfigYear: number,
  currentConfigUpdatedAt?: string
): Promise<{
  isFresh: boolean;
  message: string;
  recommendation: string;
  cafLatestUpdate: string | null;
  officialSources: typeof OFFICIAL_SOURCES;
  details: string[];
}> {
  const details: string[] = [];
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1; // 1-12

  // Vérifier l'année de la config
  if (currentConfigYear < currentYear) {
    details.push(`⚠️ La configuration active est pour ${currentConfigYear}, nous sommes en ${currentYear}`);
  } else {
    details.push(`✅ Configuration ${currentConfigYear} (année en cours)`);
  }

  // Vérifier si c'est le début d'année (période de mise à jour des barèmes)
  if (currentMonth === 1) {
    details.push(`📅 Janvier: Les barèmes CAF sont généralement mis à jour ce mois-ci`);
  }

  // Vérifier l'ancienneté de la dernière mise à jour
  if (currentConfigUpdatedAt) {
    const updateDate = new Date(currentConfigUpdatedAt);
    const daysSinceUpdate = Math.floor((Date.now() - updateDate.getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysSinceUpdate > 365) {
      details.push(`⚠️ Dernière mise à jour il y a ${daysSinceUpdate} jours (> 1 an)`);
    } else if (daysSinceUpdate > 180) {
      details.push(`ℹ️ Dernière mise à jour il y a ${daysSinceUpdate} jours`);
    } else {
      details.push(`✅ Configuration mise à jour récemment (${daysSinceUpdate} jours)`);
    }
  }

  // Vérifier les données CAF
  const cafCheck = await checkCafDataUpdates();
  if (cafCheck.success && cafCheck.latestUpdate) {
    const cafDate = new Date(cafCheck.latestUpdate).toLocaleDateString('fr-FR');
    details.push(`📊 API CAF: Dernière mise à jour le ${cafDate}`);
  } else {
    details.push(`⚠️ Impossible de vérifier l'API CAF`);
  }

  // Déterminer si les données sont fraîches
  const isFresh = currentConfigYear >= currentYear && 
    (currentMonth > 1 || currentConfigUpdatedAt && new Date(currentConfigUpdatedAt).getFullYear() === currentYear);

  // Recommandation
  let recommendation = '';
  if (!isFresh) {
    recommendation = currentMonth === 1
      ? 'Les barèmes CAF sont généralement publiés début janvier. ' +
        'Consultez les sources officielles et mettez à jour la configuration si nécessaire.'
      : 'Vérifiez les barèmes officiels sur le site de la CAF et mettez à jour la configuration.';
  } else {
    recommendation = 'La configuration semble à jour. Vérifiez périodiquement les sources officielles.';
  }

  return {
    isFresh,
    message: isFresh 
      ? 'Configuration PAJE à jour' 
      : 'Une mise à jour des barèmes pourrait être nécessaire',
    recommendation,
    cafLatestUpdate: cafCheck.latestUpdate,
    officialSources: OFFICIAL_SOURCES,
    details,
  };
}

/**
 * Liste les datasets PAJE/CMG disponibles sur data.caf.fr
 */
export async function listAvailablePajeDatasets(): Promise<CafDatasetInfo[]> {
  try {
    // Rechercher tous les datasets avec le mot-clé PAJE ou CMG
    const url = `${CAF_API_BASE}/catalog/datasets?where=default.keyword%20like%20%27CMG%27%20or%20default.keyword%20like%20%27PAJE%27&limit=20`;
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      logger.warn(`CAF API catalog search returned ${response.status}`);
      return [];
    }

    const data = await response.json() as { results?: any[] };
    const results = data.results || [];

    return results.map((d: any) => ({
      datasetId: d.dataset_id,
      title: d.metas?.default?.title || d.dataset_id,
      description: (d.metas?.default?.description || '').substring(0, 200),
      lastModified: d.metas?.default?.modified || '',
      recordsCount: d.metas?.default?.records_count || 0,
      theme: d.metas?.default?.theme?.[0] || '',
      keywords: d.metas?.default?.keyword || [],
    }));
  } catch (err: any) {
    logger.error('Error listing CAF datasets:', err.message);
    return [];
  }
}
