import Anthropic from '@anthropic-ai/sdk';
import { SearchResult } from './web-search.service';
import { getAiProvider, getEffectiveAiConfig, ChatMessage } from './ai-provider';

/**
 * Result from PSU analysis
 */
export interface PsuAnalysisResult {
  success: boolean;
  rates: {
    taux_1_enfant?: number | null;
    taux_2_enfants?: number | null;
    taux_3_enfants?: number | null;
    taux_4_enfants?: number | null;
    taux_5_enfants?: number | null;
    taux_6_enfants?: number | null;
    taux_7_enfants?: number | null;
    taux_8_enfants?: number | null;
    taux_9_enfants?: number | null;
    taux_10_enfants?: number | null;
    plancher_horaire?: number | null;
    plafond_ressources_annuel?: number | null;
    majoration_handicap?: number | null;
    [key: string]: unknown;
  };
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

const RATE_KEYS = [
  'taux_1_enfant', 'taux_2_enfants', 'taux_3_enfants', 'taux_4_enfants',
  'taux_5_enfants', 'taux_6_enfants', 'taux_7_enfants', 'taux_8_enfants',
  'taux_9_enfants', 'taux_10_enfants',
  'plancher_horaire', 'plafond_ressources_annuel', 'majoration_handicap',
];

/**
 * PSU Claude Analyzer Service
 *
 * Analyzes CNAF PSU (Prestation de Service Unique) barème information
 * using Claude AI. Supports 4 modes matching the PAJE analyzer pattern:
 * 1. Claude native web_search (primary)
 * 2. Google Custom Search + Claude analysis
 * 3. Scraping official pages + Claude analysis
 * 4. Claude knowledge-only fallback
 */
export class PsuAnalyzerService {

  private get currentYear(): number {
    return new Date().getFullYear();
  }

  /**
   * Mode 1: Claude native web_search — primary method, no Google key needed
   */
  async analyzeWithWebSearch(): Promise<PsuAnalysisResult> {
    try {
      const aiConfig = await getEffectiveAiConfig();
      if (!aiConfig.ANTHROPIC_API_KEY) {
        return { success: false, rates: {}, sources: [], error: 'No Anthropic API key' };
      }

      const client = new Anthropic({ apiKey: aiConfig.ANTHROPIC_API_KEY });
      const modelId = aiConfig.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514';
      const systemPrompt = this.buildWebSearchSystemPrompt();

      console.log(`🌐 Analyzing PSU rates with Claude web_search tool (${modelId})...`);

      const response = await client.beta.messages.create({
        model: modelId,
        max_tokens: 8000,
        system: systemPrompt,
        tools: [{
          type: 'web_search_20250305' as const,
          name: 'web_search' as const,
          max_uses: 8,
          user_location: { type: 'approximate' as const, country: 'FR' },
        }],
        messages: [{
          role: 'user' as const,
          content: `Recherche le barème PSU CNAF ${this.currentYear} (taux d'effort par nombre d'enfants, plancher horaire, plafond ressources annuel, majoration handicap). Consulte les lettres circulaires CNAF et les sites officiels. Retourne les valeurs au format JSON demandé.`
        }],
      });

      // Extract text blocks
      const textBlocks = response.content.filter((block: any) => block.type === 'text');
      const fullText = textBlocks.map((block: any) => block.text || '').join('\n');

      // Extract web search sources for logging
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
                confidence: this.assessConfidence(item.url),
              });
            }
          }
        }
      }

      const result = this.parseResponse(fullText);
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
      console.error('❌ Claude PSU web search failed:', error?.message || error);
      return {
        success: false,
        rates: {},
        sources: [],
        error: `Web search failed: ${error instanceof Error ? error.message : 'Unknown'}`,
        mode: 'claude_web_search',
      };
    }
  }

  /**
   * Mode 2/3: Analyze PSU rates from search results or scraped pages
   */
  async analyzePsuRates(searchResults: SearchResult[]): Promise<PsuAnalysisResult> {
    if (searchResults.length === 0) {
      return { success: false, rates: {}, sources: [], error: 'No search results provided' };
    }

    try {
      const aiConfig = await getEffectiveAiConfig();
      const provider = getAiProvider(aiConfig.AI_PAJE_PROVIDER, aiConfig);
      const searchSummary = this.formatSearchResults(searchResults);
      const systemPrompt = this.buildAnalysisSystemPrompt();
      const userPrompt = `Extrais les valeurs du barème PSU CNAF depuis ces sources web :\n\n${searchSummary}\n\nRéponds en JSON uniquement.`;

      const messages: ChatMessage[] = [{ role: 'user', content: userPrompt }];

      console.log(`🔍 Analyzing PSU rates with ${provider.getName()}...`);
      const response = await provider.chatWithUsage(messages, systemPrompt);

      const result = this.parseResponse(response.text);
      result.rawAnalysis = response.text;
      result.usage = response.usage;
      result.model = response.model;
      result.provider = response.provider;
      result.mode = 'web_search';
      return result;
    } catch (error) {
      console.error('❌ PSU analysis failed:', error);
      return {
        success: false,
        rates: {},
        sources: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Mode 4: Knowledge-only fallback — uses Claude's training data
   */
  async analyzeFromKnowledge(): Promise<PsuAnalysisResult> {
    try {
      const aiConfig = await getEffectiveAiConfig();
      const provider = getAiProvider(aiConfig.AI_PAJE_PROVIDER, aiConfig);

      const systemPrompt = this.buildKnowledgeSystemPrompt();
      const userPrompt = `Quels sont les barèmes PSU CNAF actuels pour ${this.currentYear} en France ?\n\nJe cherche :\n- Taux d'effort par nombre d'enfants (1, 2, 3, 4+)\n- Plancher tarifaire horaire\n- Plafond annuel de ressources\n- Majoration handicap\n\nRéponds en JSON uniquement.`;

      const messages: ChatMessage[] = [{ role: 'user', content: userPrompt }];

      console.log(`🧠 Analyzing PSU rates from ${provider.getName()} knowledge...`);
      const response = await provider.chatWithUsage(messages, systemPrompt);

      const result = this.parseKnowledgeResponse(response.text);
      result.rawAnalysis = response.text;
      result.usage = response.usage;
      result.model = response.model;
      result.provider = response.provider;
      result.mode = 'knowledge';
      return result;
    } catch (error) {
      console.error('❌ PSU knowledge analysis failed:', error);
      return {
        success: false,
        rates: {},
        sources: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  // ──────────────────────── Prompts ────────────────────────

  private buildWebSearchSystemPrompt(): string {
    return `Tu es un assistant spécialisé dans les aides françaises à la petite enfance.

Ta mission : chercher sur Internet les valeurs OFFICIELLES et À JOUR du barème PSU (Prestation de Service Unique) CNAF pour ${this.currentYear}.

ÉTAPES DE RECHERCHE :
1. Cherche "barème PSU CNAF ${this.currentYear} taux effort" → lettre circulaire CNAF
2. Cherche "participation familiale EAJE PSU ${this.currentYear}" → taux d'effort par nombre d'enfants
3. Cherche "plancher horaire PSU ${this.currentYear}" → tarif minimum horaire
4. Cherche "plafond ressources PSU CNAF ${this.currentYear}" → plafond annuel de ressources
5. Cherche "lettre circulaire CNAF ${this.currentYear} PSU" → document officiel CNAF
6. Cherche "circulaire CNAF ${this.currentYear - 1} prestation service unique barème" → document année précédente si ${this.currentYear} pas encore publié

CONTEXTE :
- La PSU est versée par la CNAF aux EAJE (crèches). Le barème fixe la participation financière des familles.
- Formule : tarif_horaire = (ressources_annuelles / 12) × taux_effort
- Le tarif est borné par un plancher horaire minimum
- Les taux sont publiés dans les lettres circulaires CNAF (généralement en décembre pour l'année suivante)

CE QUE TU DOIS TROUVER :
- taux_1_enfant : taux d'effort pour 1 enfant à charge (ex: 0.0619 = 0.0619% des revenus mensuels)
- taux_2_enfants : taux d'effort pour 2 enfants (ex: 0.0516)
- taux_3_enfants : taux d'effort pour 3 enfants (ex: 0.0413)
- taux_4_enfants : taux d'effort pour 4 enfants (ex: 0.0310)
- taux_5_enfants : taux d'effort pour 5 enfants (ex: 0.0310)
- taux_6_enfants : taux d'effort pour 6 enfants (ex: 0.0310)
- taux_7_enfants : taux d'effort pour 7 enfants (ex: 0.0310)
- taux_8_enfants : taux d'effort pour 8 enfants (ex: 0.0206)
- taux_9_enfants : taux d'effort pour 9 enfants (ex: 0.0206)
- taux_10_enfants : taux d'effort pour 10 enfants (ex: 0.0206)

⚠️ RÈGLE CRITIQUE :
Les taux d'effort sont DÉCROISSANTS (plus d'enfants = taux plus bas ou égal).
Si tu ne trouves qu'un seul taux, retourne-le UNIQUEMENT pour taux_1_enfant et null pour les autres.
NE JAMAIS mettre la même valeur pour TOUS les taux — c'est toujours faux.
Note : certains taux peuvent être identiques entre paliers voisins (ex: 4-7 enfants = 0.0310, 8-10 = 0.0206), c'est normal.
- plancher_horaire : plancher tarifaire horaire en € (ex: 0.50 pour 2026, basé sur plancher mensuel 814,62€)
- plafond_ressources_annuel : plafond annuel de ressources en € (ex: 102000 pour 2026, soit 8 500€/mois × 12)
- majoration_handicap : réduction du taux pour handicap en % (ex: 30 pour -30%)

⚠️ FORMATS :
- Taux d'effort : nombre décimal tel quel (0.0619 signifie 0.0619% des revenus mensuels)
- Montants en EUROS avec centimes (0.50, pas 50)
- Plafond en EUROS ANNUELS entiers (102000 = 8 500€/mois)
- Majoration handicap en % (30 pour -30%)

RÉPONSE FINALE — UNIQUEMENT un objet JSON valide, sans texte avant ni après, sans bloc markdown :
{
  "taux_1_enfant": <number ou null>,
  "taux_2_enfants": <number ou null>,
  "taux_3_enfants": <number ou null>,
  "taux_4_enfants": <number ou null>,
  "taux_5_enfants": <number ou null>,
  "taux_6_enfants": <number ou null>,
  "taux_7_enfants": <number ou null>,
  "taux_8_enfants": <number ou null>,
  "taux_9_enfants": <number ou null>,
  "taux_10_enfants": <number ou null>,
  "plancher_horaire": <number ou null>,
  "plafond_ressources_annuel": <number ou null>,
  "majoration_handicap": <number ou null>,
  "_sources": ["url1", "url2"],
  "_conflicts": {"champ": ["valeur_source1", "valeur_source2"]},
  "_year": <ANNÉE D'APPLICATION des barèmes trouvés — OBLIGATOIRE, ex: ${this.currentYear} ou ${this.currentYear - 1}>
}

⚠️ RÈGLE CRITIQUE sur _year :
- _year = l'année d'APPLICATION du barème trouvé (pas l'année de publication du document)
- Si tu trouves une circulaire publiée en décembre ${this.currentYear - 1} pour application au 1er janvier ${this.currentYear}, _year = ${this.currentYear}
- Si les seuls barèmes trouvés sont ceux applicables en ${this.currentYear - 2} ou avant, mets _year = ${this.currentYear - 2} et null pour toutes les valeurs`;
  }

  private buildAnalysisSystemPrompt(): string {
    return `Tu es un expert français des barèmes PSU (Prestation de Service Unique) CNAF.
Tu dois extraire les valeurs clés du barème PSU depuis des sources web.
N'INVENTE RIEN : ne génère que les valeurs explicitement présentes dans les sources fournies! Si les sources sont contradictoires, indique clairement les conflits dans la section _conflicts.
Réponds UNIQUEMENT avec un objet JSON valide (pas de markdown, pas d'explication).

Structure JSON requise :
{
  "taux_1_enfant": <number ou null>,
  "taux_2_enfants": <number ou null>,
  "taux_3_enfants": <number ou null>,
  "taux_4_enfants": <number ou null>,
  "taux_5_enfants": <number ou null>,
  "taux_6_enfants": <number ou null>,
  "taux_7_enfants": <number ou null>,
  "taux_8_enfants": <number ou null>,
  "taux_9_enfants": <number ou null>,
  "taux_10_enfants": <number ou null>,
  "plancher_horaire": <number ou null>,
  "plafond_ressources_annuel": <number ou null>,
  "majoration_handicap": <number ou null>,
  "_sources": ["url1", "url2"],
  "_conflicts": {"champ": ["valeur1", "valeur2"]},
  "_year": <ANNÉE D'APPLICATION des barèmes — OBLIGATOIRE>
}

Règles :
- null pour les valeurs inconnues
- Taux d'effort = nombre décimal (0.0619)
- Montants en euros avec centimes
- Plafond en euros annuels entiers
- Majoration handicap en % (30 = -30%)
- _year = année d'APPLICATION (pas de publication)
- Préférer les sources CNAF, service-public.fr, caf.fr
- Les taux d'effort sont DÉCROISSANTS (plus d'enfants = taux plus bas ou égal). Certains paliers voisins peuvent avoir le même taux.`;
  }

  private buildKnowledgeSystemPrompt(): string {
    return `Tu es un expert français des barèmes PSU (Prestation de Service Unique) CNAF.
Tu dois fournir les derniers barèmes PSU connus selon ta base de connaissances.

IMPORTANT: Indique clairement la date de tes connaissances et si les barèmes pourraient être obsolètes.

Réponds UNIQUEMENT avec un objet JSON valide (pas de markdown, pas d'explication).

Structure JSON requise :
{
  "taux_1_enfant": <number ou null>,
  "taux_2_enfants": <number ou null>,
  "taux_3_enfants": <number ou null>,
  "taux_4_enfants": <number ou null>,
  "taux_5_enfants": <number ou null>,
  "taux_6_enfants": <number ou null>,
  "taux_7_enfants": <number ou null>,
  "taux_8_enfants": <number ou null>,
  "taux_9_enfants": <number ou null>,
  "taux_10_enfants": <number ou null>,
  "plancher_horaire": <number ou null>,
  "plafond_ressources_annuel": <number ou null>,
  "majoration_handicap": <number ou null>,
  "_year": <ANNÉE D'APPLICATION des barèmes que tu fournis — OBLIGATOIRE>,
  "_knowledge_cutoff": "YYYY-MM",
  "_confidence": "high" | "medium" | "low",
  "_warning": "message si les données pourraient être obsolètes",
  "_sources_recommandées": ["url1", "url2"]
}

Règles :
- null pour les valeurs inconnues
- Taux d'effort = nombre décimal (0.0619)
- Montants en euros avec centimes
- Plafond en euros annuels entiers
- Majoration handicap en % (30 = -30%)
- _year = année d'APPLICATION du barème (pas de publication)
- _confidence: "high" si < 6 mois, "medium" si 6-12 mois, "low" si > 12 mois
- Les taux d'effort sont DÉCROISSANTS (plus d'enfants = taux plus bas ou égal). Si tu ne connais qu'un seul taux, mets null pour les autres.`;
  }

  // ──────────────────────── Parsing ────────────────────────

  private parseResponse(responseText: string): PsuAnalysisResult {
    try {
      let jsonText = responseText.trim();
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n/, '').replace(/\n```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return { success: false, rates: {}, sources: [], error: 'No JSON found in response' };
      }

      const parsed = JSON.parse(jsonMatch[0]);

      const sourcesUsed = (parsed._sources || []).map((url: string) => ({
        url,
        title: 'Source CNAF',
        confidence: this.assessConfidence(url),
      }));

      const conflicts = parsed._conflicts
        ? Object.entries(parsed._conflicts).map(([field, values]: [string, unknown]) => ({
            field,
            values: Array.isArray(values)
              ? values.map((v) => ({ source: 'Claude analysis', value: v }))
              : [],
          }))
        : [];

      const rates: PsuAnalysisResult['rates'] = {};
      for (const key of RATE_KEYS) {
        if (parsed[key] !== undefined) {
          rates[key] = parsed[key];
        }
      }

      // Validate: if all taux are identical, Claude likely hallucinated — keep only taux_1
      this.sanitizeDuplicateTaux(rates);

      const hasValues = Object.values(rates).some(v => v != null);

      // Extract _year from response
      const dataYear = typeof parsed._year === 'number' ? parsed._year : null;

      return {
        success: hasValues,
        rates,
        dataYear,
        sources: sourcesUsed,
        conflicts: conflicts.length > 0 ? conflicts : undefined,
      };
    } catch (error) {
      console.error('❌ Failed to parse PSU response:', error);
      return {
        success: false,
        rates: {},
        sources: [],
        error: `Parse error: ${error instanceof Error ? error.message : 'Unknown'}`,
      };
    }
  }

  private parseKnowledgeResponse(responseText: string): PsuAnalysisResult {
    try {
      let jsonText = responseText.trim();
      if (jsonText.startsWith('```json')) {
        jsonText = jsonText.replace(/^```json\n/, '').replace(/\n```$/, '');
      } else if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/^```\n?/, '').replace(/\n?```$/, '');
      }

      const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return { success: false, rates: {}, sources: [], error: 'No JSON found in knowledge response' };
      }

      const parsed = JSON.parse(jsonMatch[0]);

      const recommendedSources = (parsed._sources_recommandées || []).map((url: string) => ({
        url,
        title: 'Source recommandée (non vérifiée)',
        confidence: 'low' as const,
      }));

      const rates: PsuAnalysisResult['rates'] = {};
      for (const key of RATE_KEYS) {
        if (parsed[key] !== undefined) {
          rates[key] = parsed[key];
        }
      }

      // Validate: if all taux are identical, Claude likely hallucinated — keep only taux_1
      this.sanitizeDuplicateTaux(rates);

      const hasValues = Object.values(rates).some(v => v != null);

      // Extract _year from response
      const dataYear = typeof parsed._year === 'number' ? parsed._year : null;

      return {
        success: hasValues,
        rates,
        dataYear,
        sources: recommendedSources,
        conflicts: parsed._warning ? [{
          field: '_knowledge_warning',
          values: [{ source: 'Claude knowledge', value: parsed._warning }],
        }] : undefined,
      };
    } catch (error) {
      console.error('❌ Failed to parse PSU knowledge response:', error);
      return {
        success: false,
        rates: {},
        sources: [],
        error: `Parse error: ${error instanceof Error ? error.message : 'Unknown'}`,
      };
    }
  }

  // ──────────────────────── Helpers ────────────────────────

  private formatSearchResults(results: SearchResult[]): string {
    return results
      .map((result, idx) =>
        `[Source ${idx + 1}] ${result.title}\nURL: ${result.url}\nSnippet: ${result.snippet}`
      )
      .join('\n\n');
  }

  private assessConfidence(url: string): 'high' | 'medium' | 'low' {
    const lower = url.toLowerCase();
    if (lower.includes('cnaf.fr')) return 'high';
    if (lower.includes('caf.fr')) return 'high';
    if (lower.includes('service-public.fr')) return 'high';
    if (lower.includes('legifrance.fr')) return 'medium';
    if (lower.includes('.gouv.fr')) return 'medium';
    return 'low';
  }

  /**
   * If Claude returns the same taux for all 4 child counts, it hallucinated.
   * The real CNAF barème always has decreasing rates per additional child.
   * In that case, keep only taux_1_enfant and nullify the rest.
   */
  private sanitizeDuplicateTaux(rates: PsuAnalysisResult['rates']): void {
    const tauxKeys = [
      'taux_1_enfant', 'taux_2_enfants', 'taux_3_enfants', 'taux_4_enfants',
      'taux_5_enfants', 'taux_6_enfants', 'taux_7_enfants', 'taux_8_enfants',
      'taux_9_enfants', 'taux_10_enfants',
    ] as const;
    const tauxValues = tauxKeys.map(k => rates[k]).filter(v => v != null) as number[];
    if (tauxValues.length >= 2) {
      const allSame = tauxValues.every(v => Math.abs(v - tauxValues[0]) < 0.0001);
      if (allSame) {
        console.warn('⚠️ PSU Analyzer: all taux_effort identical (' + tauxValues[0] + ') — keeping only taux_1_enfant, nullifying others');
        for (const k of tauxKeys) {
          if (k !== 'taux_1_enfant') rates[k] = null;
        }
      }
    }
  }
}

// Export singleton
export const psuAnalyzerService = new PsuAnalyzerService();

