import Anthropic from '@anthropic-ai/sdk';
import { SearchResult } from './web-search.service';
import { getAiProvider, getEffectiveAiConfig, ChatMessage, ChatResponse } from './ai-provider';
import { PajeConfigData } from '../../modules/settings/paje-config.schema';

/**
 * Extracted PAJE tariffs — flat key-value for display in DataSettingsTab
 */
export interface ExtractedPajeTariffs {
  [key: string]: {
    value: number | null;
    source?: string;
  };
}

/**
 * Result from PAJE analysis with cross-validation
 */
export interface PajeAnalysisResult {
  success: boolean;
  tariffs: ExtractedPajeTariffs;
  extractedConfig?: Partial<PajeConfigData>;
  /** Year the data applies to (e.g. 2025, 2026). null if unknown. */
  dataYear?: number | null;
  sources: { url: string; title: string; confidence: 'high' | 'medium' | 'low' }[];
  conflicts?: {
    field: string;
    values: Array<{ source: string; value: unknown }>;
  }[];
  error?: string;
  rawAnalysis?: string;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
  model?: string;
  provider?: string;
  mode?: 'claude_web_search' | 'web_search' | 'scrape' | 'knowledge';
}

/**
 * PAJE Claude Analyzer Service
 *
 * Analyzes CAF/PAJE tariff information from web search results
 * using Claude to intelligently extract and validate data.
 * Extracts key tariffs for validation against stored configuration.
 */
export class PajeAnalyzerService {
  private providerType: 'claude' | 'ollama';

  constructor(providerType: 'claude' | 'ollama' = 'claude') {
    this.providerType = providerType;
  }

  /**
   * Analyze PAJE rate information from web search results
   * @param searchResults Results from web search
   * @returns Analysis result with extracted tariffs and conflict detection
   */
  async analyzePajeRates(searchResults: SearchResult[]): Promise<PajeAnalysisResult> {
    if (searchResults.length === 0) {
      return {
        success: false,
        tariffs: {},
        sources: [],
        error: 'No search results provided',
      };
    }

    try {
      const aiConfig = await getEffectiveAiConfig();
      const provider = getAiProvider(aiConfig.AI_PAJE_PROVIDER, aiConfig);
      const searchSummary = this.formatSearchResults(searchResults);
      const systemPrompt = this.buildSystemPrompt();
      const userPrompt = this.buildAnalysisPrompt(searchSummary);

      const messages: ChatMessage[] = [{ role: 'user', content: userPrompt }];

      console.log(`🔍 Analyzing PAJE rates with ${provider.getName()}...`);
      const response = await provider.chatWithUsage(messages, systemPrompt);

      const result = this.parseClaudeResponse(response.text, searchResults);
      result.rawAnalysis = response.text;
      result.usage = response.usage;
      result.model = response.model;
      result.provider = response.provider;
      result.mode = 'web_search';
      return result;
    } catch (error) {
      console.error('❌ PAJE analysis failed:', error);
      return {
        success: false,
        tariffs: {},
        sources: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Analyze PAJE rates using Claude's native web_search tool
   * Primary method — no Google API key needed, Claude searches the web directly
   */
  async analyzeWithWebSearch(): Promise<PajeAnalysisResult> {
    try {
      const aiConfig = await getEffectiveAiConfig();
      if (!aiConfig.ANTHROPIC_API_KEY) {
        return { success: false, tariffs: {}, sources: [], error: 'No Anthropic API key' };
      }

      const client = new Anthropic({ apiKey: aiConfig.ANTHROPIC_API_KEY });
      const modelId = aiConfig.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514';
      const currentYear = new Date().getFullYear();

      const webSearchSystemPrompt = `Tu es un expert du CMG (Complément de libre choix du Mode de Garde) en micro-crèche PAJE.

Ta mission : chercher sur Internet les barèmes OFFICIELS et À JOUR du CMG micro-crèche pour ${currentYear}.

CONTEXTE : Ces données servent à calculer le reste à charge des familles en micro-crèche PAJE. La tarification dépend de :
- La situation familiale (couple / parent isolé)
- Le nombre d'enfants à charge (1 à 4+)
- La tranche de revenus (tranche 1, 2 ou 3 — déterminée par les plafonds ci-dessous)
- L'âge de l'enfant (0-3 ans / 3-6 ans)

ÉTAPES DE RECHERCHE :
1. Cherche "CMG micro-crèche plafonds ressources ${currentYear} service-public.fr" → page service-public.fr/particuliers/vosdroits/F345
2. Cherche "CMG montants ${currentYear} micro-crèche barème tranches CAF" → tableaux des montants max par tranche
3. Cherche "crédit impôt frais de garde ${currentYear} plafond annuel" → plafond fiscal
4. Cherche "tarif horaire CMG micro-crèche ${currentYear} grille forfaits" → grille tarifaire par nombre de jours

DONNÉES À EXTRAIRE :

A) PLAFONDS DE REVENUS ANNUELS — déterminent la tranche de la famille
Pour chaque nombre d'enfants (1, 2, 3, 4+), trouver les seuils de revenus :
- Couple : tranche1 (ex: ~24333 pour 1 enfant), tranche2 (ex: ~54075)
- Parent isolé : tranche1 (ex: ~34066 pour 1 enfant), tranche2 (ex: ~75705)
Note : tranche3 = même valeur que tranche2 (pas de plafond supérieur)
Les seuils augmentent avec le nombre d'enfants (majorations ~3453/enfant couple, ~4834/enfant isolé).

B) MONTANTS MAX CMG MENSUELS (plafonds PAJE) par tranche et âge
Pour couple ET parent isolé, enfant 0-3 ans ET 3-6 ans :
- Tranche 1 (revenus bas → aide max), ex: couple 0-3 = ~984€/mois
- Tranche 2 (revenus moyens), ex: couple 0-3 = ~848€/mois
- Tranche 3 (revenus élevés → aide min), ex: couple 0-3 = ~713€/mois
Les montants 3-6 ans ≈ moitié des montants 0-3 ans. Parent isolé > couple (~30% de plus).

C) GRILLE TARIFAIRE FORFAITS CMG MICRO-CRÈCHE (si trouvable)
10 niveaux de forfaits selon jours/semaine (0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5 jours) :
- Tarif horaire par tranche — ex: 0.5j = 10€/h toutes tranches, 5j = tranche1: 7.3€, tranche2: 7.7€, tranche3: 8€
- Heures annuelles = jours × 470 (ex: 0.5j → 235h, 5j → 2350h)

D) AUTRES PARAMÈTRES
- creditImpotPlafond : plafond ANNUEL du crédit d'impôt frais de garde PAR ENFANT (ex: ~1750€ de crédit = 50% de 3500€ max)
- tauxPaje : taux de prise en charge PAJE (ex: 0.85 = 85%)
- fraisDossier : frais de dossier micro-crèche (ex: ~70€)

⚠️ FORMATS :
- Montants mensuels en € avec centimes (984.26, pas 98426)
- Plafonds de revenus en € ENTIERS annuels (24333, pas 24.333)
- tauxPaje en décimal (0.85, pas 85)
- Tarifs horaires en € avec décimales (7.3, 9.8, 10)
- null pour toute valeur non trouvée

RÉPONSE — UNIQUEMENT un objet JSON valide, sans texte avant/après, sans bloc markdown :
{
  "couple": {
    "1": {"tranche1": <plafond_revenu>, "tranche2": <plafond_revenu>, "tranche3": <plafond_revenu>},
    "2": {"tranche1": ..., "tranche2": ..., "tranche3": ...},
    "3": {"tranche1": ..., "tranche2": ..., "tranche3": ...},
    "4": {"tranche1": ..., "tranche2": ..., "tranche3": ...}
  },
  "isolé": {
    "1": {"tranche1": ..., "tranche2": ..., "tranche3": ...},
    "2": {"tranche1": ..., "tranche2": ..., "tranche3": ...},
    "3": {"tranche1": ..., "tranche2": ..., "tranche3": ...},
    "4": {"tranche1": ..., "tranche2": ..., "tranche3": ...}
  },
  "plafondsPaje": {
    "couple": {
      "0-3": {"tranche1": <montant_mensuel>, "tranche2": ..., "tranche3": ...},
      "3-6": {"tranche1": ..., "tranche2": ..., "tranche3": ...}
    },
    "isolé": {
      "0-3": {"tranche1": ..., "tranche2": ..., "tranche3": ...},
      "3-6": {"tranche1": ..., "tranche2": ..., "tranche3": ...}
    }
  },
  "forfaits": [
    {"jours": 0.5, "heuresAnnuelles": 235, "tarifHoraire": {"tranche1": ..., "tranche2": ..., "tranche3": ...}},
    {"jours": 1, "heuresAnnuelles": 470, "tarifHoraire": {...}},
    {"jours": 1.5, "heuresAnnuelles": 705, "tarifHoraire": {...}},
    {"jours": 2, "heuresAnnuelles": 940, "tarifHoraire": {...}},
    {"jours": 2.5, "heuresAnnuelles": 1175, "tarifHoraire": {...}},
    {"jours": 3, "heuresAnnuelles": 1410, "tarifHoraire": {...}},
    {"jours": 3.5, "heuresAnnuelles": 1645, "tarifHoraire": {...}},
    {"jours": 4, "heuresAnnuelles": 1880, "tarifHoraire": {...}},
    {"jours": 4.5, "heuresAnnuelles": 2115, "tarifHoraire": {...}},
    {"jours": 5, "heuresAnnuelles": 2350, "tarifHoraire": {...}}
  ],
  "creditImpotPlafond": <number ou null>,
  "tauxPaje": <number ou null>,
  "fraisDossier": <number ou null>,
  "_year": <number — OBLIGATOIRE — année d'APPLICATION des barèmes (ex: 2025, 2026). PAS l'année de publication. Si un barème est publié fin 2025 pour application 2026, répondre 2026. null UNIQUEMENT si impossible à déterminer>,
  "_sources": ["url1", "url2"],
  "_conflicts": {"champ": ["valeur_source1", "valeur_source2"]},
  "_verification_date": "YYYY-MM-DD" ou null
}`;

      console.log(`🌐 Analyzing PAJE rates with Claude web_search tool (${modelId})...`);

      const response = await client.beta.messages.create({
        model: modelId,
        max_tokens: 16000,
        system: webSearchSystemPrompt,
        tools: [{
          type: 'web_search_20250305' as const,
          name: 'web_search' as const,
          user_location: { type: 'approximate' as const, country: 'FR' },
        }],
        messages: [{
          role: 'user' as const,
          content: `Recherche les barèmes CMG micro-crèche officiels pour ${currentYear} en France. Consulte service-public.fr/particuliers/vosdroits/F345 (page CMG micro-crèche), caf.fr et legifrance.gouv.fr. Extrais TOUS les plafonds de revenus (couple/isolé × 1-4 enfants × 3 tranches), les montants CMG max mensuels (0-3 ans et 3-6 ans × 3 tranches × couple/isolé), la grille tarifaire forfaits si trouvable, et le crédit d'impôt. Réponds uniquement en JSON au format demandé.`
        }],
      });

      // Extract text blocks (Claude's analysis incorporating web data)
      const textBlocks = response.content.filter((block: any) => block.type === 'text');
      const fullText = textBlocks.map((block: any) => block.text || '').join('\n');

      // Extract web search result sources for logging
      const searchBlocks = response.content.filter((block: any) => block.type === 'web_search_tool_result');
      const webSources: { url: string; title: string; confidence: 'high' | 'medium' | 'low' }[] = [];
      for (const block of searchBlocks) {
        const content = (block as any).content;
        if (Array.isArray(content)) {
          for (const item of content) {
            if (item.type === 'web_search_result') {
              webSources.push({
                url: item.url,
                title: item.title,
                confidence: this.assessConfidence(item.url, []),
              });
            }
          }
        }
      }

      const result = this.parseClaudeResponse(fullText, []);
      result.rawAnalysis = fullText;
      result.usage = {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        total_tokens: response.usage.input_tokens + response.usage.output_tokens,
      };
      result.model = modelId;
      result.provider = 'claude';
      result.mode = 'claude_web_search';

      if (webSources.length > 0) {
        result.sources = webSources;
      }

      return result;
    } catch (error: any) {
      console.error('❌ Claude web search analysis failed:', error?.message || error);
      return {
        success: false,
        tariffs: {},
        sources: [],
        error: `Web search failed: ${error instanceof Error ? error.message : 'Unknown'}`,
        mode: 'claude_web_search',
      };
    }
  }

  /**
   * Analyze PAJE rates using Claude's built-in knowledge (no web search needed)
   * Used when ANTHROPIC_API_KEY is available but SEARCH_API_KEY is not
   */
  async analyzeFromKnowledge(): Promise<PajeAnalysisResult> {
    try {
      const aiConfig = await getEffectiveAiConfig();
      const provider = getAiProvider(aiConfig.AI_PAJE_PROVIDER, aiConfig);

      const systemPrompt = this.buildKnowledgeSystemPrompt();
      const userPrompt = this.buildKnowledgePrompt();

      const messages: ChatMessage[] = [{ role: 'user', content: userPrompt }];

      console.log(`🧠 Analyzing PAJE rates from ${provider.getName()} knowledge...`);
      const response = await provider.chatWithUsage(messages, systemPrompt);

      const result = this.parseKnowledgeResponse(response.text);
      result.rawAnalysis = response.text;
      result.usage = response.usage;
      result.model = response.model;
      result.provider = response.provider;
      result.mode = 'knowledge';
      return result;
    } catch (error) {
      console.error('❌ PAJE knowledge analysis failed:', error);
      return {
        success: false,
        tariffs: {},
        sources: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Format search results into a readable summary for Claude
   */
  private formatSearchResults(results: SearchResult[]): string {
    return results
      .map(
        (result, idx) =>
          `[Source ${idx + 1}] ${result.title}\nURL: ${result.url}\nSnippet: ${result.snippet}`
      )
      .join('\n\n');
  }

  /**
   * Build system prompt for PAJE analysis
   */
  private buildSystemPrompt(): string {
    return `Tu es un expert du CMG (Complément de libre choix du Mode de Garde) en micro-crèche PAJE.
Analyse les sources fournies et extrais les barèmes CMG micro-crèche.

DONNÉES À EXTRAIRE :
A) PLAFONDS DE REVENUS ANNUELS — couple / parent isolé × 1-4 enfants × tranche1/tranche2/tranche3
   (tranche3 = même valeur que tranche2)
B) MONTANTS MAX CMG MENSUELS — couple/isolé × 0-3/3-6 ans × tranche1/tranche2/tranche3
C) GRILLE TARIFAIRE FORFAITS — 10 niveaux (0.5j à 5j) × tarif horaire par tranche + heuresAnnuelles
D) creditImpotPlafond, tauxPaje (décimal, ex: 0.85), fraisDossier

Réponds UNIQUEMENT avec un JSON valide (pas de markdown, pas d'explication) :
{
  "couple": { "1": {"tranche1": ..., "tranche2": ..., "tranche3": ...}, "2": {...}, "3": {...}, "4": {...} },
  "isolé": { "1": {...}, "2": {...}, "3": {...}, "4": {...} },
  "plafondsPaje": {
    "couple": { "0-3": {"tranche1": ..., "tranche2": ..., "tranche3": ...}, "3-6": {...} },
    "isolé": { "0-3": {...}, "3-6": {...} }
  },
  "forfaits": [{"jours": 0.5, "heuresAnnuelles": 235, "tarifHoraire": {"tranche1": ..., "tranche2": ..., "tranche3": ...}}, ...],
  "creditImpotPlafond": <number ou null>,
  "tauxPaje": <number ou null>,
  "fraisDossier": <number ou null>,
  "_year": <number — OBLIGATOIRE — année d'APPLICATION des barèmes (ex: 2025, 2026). PAS l'année de publication>,
  "_sources": ["url1", ...],
  "_conflicts": {"champ": ["valeur_source1", "valeur_source2"]},
  "_verification_date": "YYYY-MM-DD" ou null
}

Règles :
- _year = année d'APPLICATION des barèmes (si publié fin 2025 pour 2026, répondre 2026). null uniquement si impossible à déterminer
- null pour les valeurs non trouvées
- Montants mensuels en € avec centimes (984.26)
- Plafonds de revenus en € entiers annuels (24333)
- tauxPaje en décimal (0.85, pas 85%)
- Préférer sources officielles (service-public.fr, caf.fr)`;
  }

  /**
   * Build user prompt with search results
   */
  private buildAnalysisPrompt(searchSummary: string): string {
    return `Extrais les barèmes CMG micro-crèche de ces sources web :

${searchSummary}

Trouve tous les plafonds de revenus (couple/isolé × 1-4 enfants × 3 tranches), montants CMG max (0-3/3-6 ans × 3 tranches), grille forfaits si disponible, et crédit d'impôt.
Réponds en JSON uniquement au format demandé.`;
  }

  /**
   * Parse Claude's JSON response — expects PajeConfigData-like structure
   * Extracts both structured config and flat tariffs for display
   */
  private parseClaudeResponse(responseText: string, sources: SearchResult[]): PajeAnalysisResult {
    try {
      let jsonText = responseText.trim();
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n/, '').replace(/\n```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      const parsed = JSON.parse(jsonText);

      // Build structured PajeConfigData
      const extractedConfig: Partial<PajeConfigData> = {};
      if (parsed.couple) extractedConfig.couple = parsed.couple;
      if (parsed.isolé) extractedConfig.isolé = parsed.isolé;
      if (parsed.plafondsPaje) extractedConfig.plafondsPaje = parsed.plafondsPaje;
      if (parsed.forfaits) extractedConfig.forfaits = parsed.forfaits;
      if (parsed.fraisDossier != null) extractedConfig.fraisDossier = parsed.fraisDossier;
      if (parsed.creditImpotPlafond != null) extractedConfig.creditImpotPlafond = parsed.creditImpotPlafond;
      if (parsed.tauxPaje != null) extractedConfig.tauxPaje = parsed.tauxPaje;

      // Flatten into key-value tariffs for display in DataSettingsTab
      const tariffs: ExtractedPajeTariffs = {};

      // Flatten couple/isolé revenue thresholds
      for (const situation of ['couple', 'isolé'] as const) {
        const data = parsed[situation];
        if (data && typeof data === 'object') {
          for (const [enfants, tranches] of Object.entries(data)) {
            if (tranches && typeof tranches === 'object') {
              for (const [tranche, value] of Object.entries(tranches as Record<string, unknown>)) {
                if (typeof value === 'number') {
                  tariffs[`${situation}.${enfants}.${tranche}`] = { value };
                }
              }
            }
          }
        }
      }

      // Flatten PAJE ceilings
      if (parsed.plafondsPaje && typeof parsed.plafondsPaje === 'object') {
        for (const situation of ['couple', 'isolé'] as const) {
          const sitData = parsed.plafondsPaje[situation];
          if (sitData && typeof sitData === 'object') {
            for (const [age, tranches] of Object.entries(sitData)) {
              if (tranches && typeof tranches === 'object') {
                for (const [tranche, value] of Object.entries(tranches as Record<string, unknown>)) {
                  if (typeof value === 'number') {
                    tariffs[`plafondsPaje.${situation}.${age}.${tranche}`] = { value };
                  }
                }
              }
            }
          }
        }
      }

      // Flatten forfaits
      if (Array.isArray(parsed.forfaits)) {
        for (let i = 0; i < parsed.forfaits.length; i++) {
          const f = parsed.forfaits[i];
          if (f?.tarifHoraire && typeof f.tarifHoraire === 'object') {
            for (const [tranche, value] of Object.entries(f.tarifHoraire as Record<string, unknown>)) {
              if (typeof value === 'number') {
                tariffs[`forfaits.${f.jours}j.${tranche}`] = { value };
              }
            }
          }
        }
      }

      // Flatten scalar values
      if (parsed.creditImpotPlafond != null) tariffs['creditImpotPlafond'] = { value: parsed.creditImpotPlafond };
      if (parsed.tauxPaje != null) tariffs['tauxPaje'] = { value: parsed.tauxPaje };
      if (parsed.fraisDossier != null) tariffs['fraisDossier'] = { value: parsed.fraisDossier };

      // Extract data year
      const dataYear = parsed._year != null ? Number(parsed._year) : null;

      // Extract sources
      const sourcesUsed = (parsed._sources || []).map((url: string) => {
        const source = sources.find((s) => s.url.includes(url) || url.includes(s.url));
        return {
          url,
          title: source?.title || 'Source officielle',
          confidence: this.assessConfidence(url, sources),
        };
      });

      // Build conflict list if present
      const conflicts = parsed._conflicts
        ? Object.entries(parsed._conflicts).map(([field, values]: [string, unknown]) => ({
            field,
            values: Array.isArray(values)
              ? values.map((v) => ({ source: 'Claude analysis', value: v }))
              : [],
          }))
        : [];

      return {
        success: Object.keys(tariffs).length > 0,
        tariffs,
        extractedConfig: Object.keys(extractedConfig).length > 0 ? extractedConfig : undefined,
        dataYear: dataYear && !isNaN(dataYear) ? dataYear : null,
        sources: sourcesUsed,
        conflicts: conflicts.length > 0 ? conflicts : undefined,
      };
    } catch (error) {
      console.error('❌ Failed to parse Claude response:', error);
      return {
        success: false,
        tariffs: {},
        sources: [],
        error: `Parse error: ${error instanceof Error ? error.message : 'Unknown'}`,
      };
    }
  }

  /**
   * Build system prompt for knowledge-based analysis (no web sources)
   */
  private buildKnowledgeSystemPrompt(): string {
    return `Tu es un expert du CMG (Complément de libre choix du Mode de Garde) en micro-crèche PAJE.
Tu dois fournir les derniers barèmes CMG micro-crèche connus selon ta base de connaissances.

IMPORTANT: Indique clairement la date de tes connaissances et si les montants pourraient être obsolètes.

Réponds UNIQUEMENT avec un objet JSON valide (pas de markdown, pas d'explication).

Structure JSON requise :
{
  "couple": { "1": {"tranche1": ..., "tranche2": ..., "tranche3": ...}, "2": {...}, "3": {...}, "4": {...} },
  "isolé": { "1": {...}, "2": {...}, "3": {...}, "4": {...} },
  "plafondsPaje": {
    "couple": { "0-3": {"tranche1": ..., "tranche2": ..., "tranche3": ...}, "3-6": {...} },
    "isolé": { "0-3": {...}, "3-6": {...} }
  },
  "forfaits": [{"jours": 0.5, "heuresAnnuelles": 235, "tarifHoraire": {"tranche1": ..., "tranche2": ..., "tranche3": ...}}, ...],
  "creditImpotPlafond": <number ou null>,
  "tauxPaje": <number ou null>,
  "fraisDossier": <number ou null>,
  "_year": <number — OBLIGATOIRE — année d'APPLICATION des barèmes. PAS l'année de publication. null si impossible à déterminer>,
  "_knowledge_cutoff": "YYYY-MM",
  "_confidence": "high" | "medium" | "low",
  "_warning": "message si les données pourraient être obsolètes",
  "_sources_recommandées": ["url1", "url2"]
}

Données recherchées :
- couple/isolé : plafonds de revenus annuels par nb d'enfants (1-4) et tranche (tranche3 = tranche2)
- plafondsPaje : montants max CMG mensuels par situation/âge/tranche
- forfaits : 10 niveaux (0.5j à 5j), tarif horaire par tranche, heuresAnnuelles = jours × 470
- creditImpotPlafond en €, tauxPaje en décimal (0.85), fraisDossier en €

Règles :
- null pour les valeurs inconnues
- Montants en nombres (sans €)
- _confidence: "high" si < 6 mois, "medium" si 6-12 mois, "low" si > 12 mois`;
  }

  /**
   * Build user prompt for knowledge-based analysis
   */
  private buildKnowledgePrompt(): string {
    const currentYear = new Date().getFullYear();
    return `Quels sont les barèmes CMG micro-crèche pour ${currentYear} en France ?

Je cherche la grille complète :
- Plafonds de revenus par situation familiale (couple/isolé) et nombre d'enfants (1-4), tranches 1, 2 et 3
- Montants max CMG mensuels par situation, âge (0-3 / 3-6 ans) et tranche
- Grille tarifaire forfaits (0.5j à 5j) avec tarif horaire par tranche
- Crédit d'impôt plafond, taux PAJE, frais de dossier

Réponds en JSON uniquement au format demandé.`;
  }

  /**
   * Parse knowledge-based response — same PajeConfigData structure
   */
  private parseKnowledgeResponse(responseText: string): PajeAnalysisResult {
    try {
      let jsonText = responseText.trim();
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n/, '').replace(/\n```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      const parsed = JSON.parse(jsonText);

      // Use same parsing logic as parseClaudeResponse for structured data
      const result = this.parseClaudeResponse(responseText, []);

      // Override dataYear from knowledge-specific _year if present
      if (parsed._year != null) {
        const yr = Number(parsed._year);
        if (!isNaN(yr)) result.dataYear = yr;
      }

      // Add knowledge-specific metadata
      const recommendedSources = (parsed._sources_recommandées || []).map((url: string) => ({
        url,
        title: 'Source recommandée (non vérifiée)',
        confidence: 'low' as const,
      }));

      if (recommendedSources.length > 0) {
        result.sources = recommendedSources;
      }

      if (parsed._warning) {
        result.conflicts = [
          ...(result.conflicts || []),
          {
            field: '_knowledge_warning',
            values: [{ source: 'Claude knowledge', value: parsed._warning }],
          },
        ];
      }

      return result;
    } catch (error) {
      console.error('❌ Failed to parse knowledge response:', error);
      return {
        success: false,
        tariffs: {},
        sources: [],
        error: `Parse error: ${error instanceof Error ? error.message : 'Unknown'}`,
      };
    }
  }

  /**
   * Assess confidence level based on source URL
   */
  private assessConfidence(url: string, sources: SearchResult[]): 'high' | 'medium' | 'low' {
    const lowerUrl = url.toLowerCase();

    // Official sources
    if (lowerUrl.includes('service-public.fr')) return 'high';
    if (lowerUrl.includes('caf.fr')) return 'high';
    if (lowerUrl.includes('secu-sociale.fr')) return 'high';

    // Trusted secondary sources
    if (lowerUrl.includes('legifrance.fr')) return 'medium';
    if (lowerUrl.includes('.gouv.fr')) return 'medium';

    // General sources
    return 'low';
  }
}

// Export singleton instance
export const pajeAnalyzerService = new PajeAnalyzerService();

