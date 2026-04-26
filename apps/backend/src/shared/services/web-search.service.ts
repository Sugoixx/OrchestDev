import axios, { AxiosError } from 'axios';
import { env } from '../../config/env';

/**
 * Web search result from external API (Google Custom Search, Bing, etc.)
 */
export interface SearchResult {
  url: string;
  title: string;
  snippet: string;
  date?: string; // ISO date if available
  source: 'google' | 'bing' | 'scrape';
}

/**
 * Cache entry for search results (24h TTL)
 */
interface CacheEntry {
  results: SearchResult[];
  timestamp: number;
}

/**
 * Web Search Service — wraps Google Custom Search API or Bing Search
 * Supports caching (24h in memory) to avoid rate limiting
 */
export class WebSearchService {
  private cache: Map<string, CacheEntry> = new Map();
  private readonly CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

  constructor() {
    // Validate API configuration
    if (!env.SEARCH_API_KEY || !env.SEARCH_ENGINE_ID) {
      console.warn(
        '⚠️  Web Search API not configured (SEARCH_API_KEY / SEARCH_ENGINE_ID missing). Claude analyzers will work offline-only.'
      );
    }
  }

  /**
   * Search the web for a given query
   * @param query Search query (e.g., "tarifs CMG CAF 2024")
   * @param limit Number of results to return (default: 5)
   * @returns Array of search results
   * @throws Error if API key not configured or request fails
   */
  async search(query: string, limit: number = 5, overrideKeys?: { apiKey?: string; engineId?: string }): Promise<SearchResult[]> {
    // Check cache first
    const cached = this.getFromCache(query);
    if (cached) {
      console.log(`✅ Web search cache hit: "${query}"`);
      return cached.slice(0, limit);
    }

    const apiKey = overrideKeys?.apiKey || env.SEARCH_API_KEY;
    const engineId = overrideKeys?.engineId || env.SEARCH_ENGINE_ID;

    // No API key? Return empty
    if (!apiKey || !engineId) {
      console.warn(`⚠️  Web search skipped (API key missing): "${query}"`);
      return [];
    }

    try {
      const results = await this.searchGoogle(query, limit, apiKey, engineId);
      this.setCache(query, results);
      return results;
    } catch (error) {
      console.error(`❌ Web search failed for "${query}":`, error instanceof AxiosError ? error.message : error);
      return [];
    }
  }

  /**
   * Query Google Custom Search API
   */
  private async searchGoogle(query: string, limit: number, apiKey?: string, engineId?: string): Promise<SearchResult[]> {
    const url = 'https://www.googleapis.com/customsearch/v1';
    const params = {
      q: query,
      key: apiKey || env.SEARCH_API_KEY,
      cx: engineId || env.SEARCH_ENGINE_ID,
      num: Math.min(limit, 10), // Google API max 10 per query
    };

    const response = await axios.get<GoogleSearchResponse>(url, { params });
    const items = response.data.items || [];

    return items.map((item) => ({
      url: item.link,
      title: item.title,
      snippet: item.snippet,
      date: item.pagemap?.metatags?.[0]?.['article:published_time'] || undefined,
      source: 'google',
    }));
  }

  /**
   * Get results from memory cache if not expired
   */
  private getFromCache(query: string): SearchResult[] | null {
    const entry = this.cache.get(query);
    if (!entry) return null;

    const isExpired = Date.now() - entry.timestamp > this.CACHE_TTL;
    if (isExpired) {
      this.cache.delete(query);
      return null;
    }

    return entry.results;
  }

  /**
   * Store results in memory cache
   */
  private setCache(query: string, results: SearchResult[]): void {
    this.cache.set(query, {
      results,
      timestamp: Date.now(),
    });
  }

  /**
   * Scrape official PAJE/CMG pages directly (fallback when no search API available)
   * Returns SearchResult[] compatible format for Claude analysis
   */
  async scrapePajeOfficialSources(): Promise<SearchResult[]> {
    const PAJE_URLS = [
      { url: 'https://www.service-public.fr/particuliers/vosdroits/F345', title: 'CMG - Service-Public.fr' },
      { url: 'https://www.caf.fr/allocataires/droits-et-prestations/s-informer-sur-les-aides/petite-enfance/le-complement-de-libre-choix-du-mode-de-garde', title: 'CMG - CAF.fr' },
      { url: 'https://www.service-public.fr/particuliers/vosdroits/F2552', title: 'PAJE Conditions - Service-Public.fr' },
    ];

    const results: SearchResult[] = [];

    for (const page of PAJE_URLS) {
      try {
        const response = await fetch(page.url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          console.warn(`⚠️ Scrape ${page.url}: HTTP ${response.status}`);
          continue;
        }

        const html = await response.text();
        const text = this.stripHtml(html);
        const snippet = text.substring(0, 3000);

        results.push({
          url: page.url,
          title: page.title,
          snippet,
          source: 'scrape',
        });
        console.log(`✅ Scraped ${page.url} (${snippet.length} chars)`);
      } catch (err) {
        console.error(`⚠️ Failed to scrape ${page.url}:`, err instanceof Error ? err.message : err);
      }
    }

    return results;
  }

  /**
   * Scrape official PSU/CNAF pages directly (fallback when no search API available)
   * Returns SearchResult[] compatible format for Claude analysis
   */
  async scrapePsuOfficialSources(): Promise<SearchResult[]> {
    const PSU_URLS = [
      { url: 'https://www.caf.fr/partenaires/les-partenaires-petite-enfance/la-prestation-de-service-unique', title: 'PSU - CAF.fr Partenaires' },
      { url: 'https://www.service-public.fr/particuliers/vosdroits/F2642', title: 'Accueil collectif - Service-Public.fr' },
      { url: 'https://www.cnaf.fr/nous-connaitre/nos-missions/petite-enfance', title: 'Petite enfance - CNAF.fr' },
    ];

    const results: SearchResult[] = [];

    for (const page of PSU_URLS) {
      try {
        const response = await fetch(page.url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          console.warn(`⚠️ Scrape ${page.url}: HTTP ${response.status}`);
          continue;
        }

        const html = await response.text();
        const text = this.stripHtml(html);
        const snippet = text.substring(0, 3000);

        results.push({
          url: page.url,
          title: page.title,
          snippet,
          source: 'scrape',
        });
        console.log(`✅ Scraped ${page.url} (${snippet.length} chars)`);
      } catch (err) {
        console.error(`⚠️ Failed to scrape ${page.url}:`, err instanceof Error ? err.message : err);
      }
    }

    return results;
  }

  /**
   * Strip HTML tags and clean text for analysis
   */
  private stripHtml(html: string): string {
    return html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&euro;/g, '€')
      .replace(/&#?\w+;/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Clear cache (useful for testing or manual refresh)
   */
  clearCache(query?: string): void {
    if (query) {
      this.cache.delete(query);
      console.log(`✅ Cache cleared for query: "${query}"`);
    } else {
      this.cache.clear();
      console.log('✅ Cache cleared for all queries');
    }
  }

  /**
   * Get cache stats for debugging
   */
  getCacheStats(): { size: number; queries: string[] } {
    const queries = Array.from(this.cache.keys());
    return {
      size: this.cache.size,
      queries,
    };
  }
}

/**
 * Google Custom Search API Response Format
 * Docs: https://developers.google.com/custom-search/v1/reference/rest/v1/cse/list#response
 */
interface GoogleSearchResponse {
  items?: GoogleSearchItem[];
  queries?: {
    request: [{ totalResults: string }];
  };
}

interface GoogleSearchItem {
  title: string;
  link: string;
  snippet: string;
  pagemap?: {
    metatags?: Array<Record<string, string>>;
    cse_image?: Array<{ src: string }>;
  };
}

// Export singleton instance
export const webSearchService = new WebSearchService();
