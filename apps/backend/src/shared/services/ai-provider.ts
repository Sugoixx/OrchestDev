import Anthropic from '@anthropic-ai/sdk';
import axios from 'axios';
import { env } from '../../config/env';

/**
 * Chat message format (compatible with all providers)
 */
export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

/**
 * Chat response with token usage tracking
 */
export interface ChatResponse {
  text: string;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
  model: string;
  provider: string;
}

/**
 * AI Provider Interface — abstraction for Claude, Ollama, etc.
 */
export interface AiProvider {
  /**
   * Send chat messages and get response
   * @param messages Array of chat messages
   * @param systemPrompt Optional system prompt to prepend
   * @returns Assistant response text
   */
  chat(messages: ChatMessage[], systemPrompt?: string): Promise<string>;

  /**
   * Send chat messages and get response with usage metadata
   */
  chatWithUsage(messages: ChatMessage[], systemPrompt?: string): Promise<ChatResponse>;

  /**
   * Provider name for logging/debugging
   */
  getName(): string;
}

/**
 * Claude Provider — uses Anthropic API
 */
export class ClaudeProvider implements AiProvider {
  private client: Anthropic;
  private model: string;

  constructor(apiKey: string, model: string = 'claude-sonnet-4-20250514') {
    this.client = new Anthropic({ apiKey });
    this.model = model;
  }

  async chat(messages: ChatMessage[], systemPrompt?: string): Promise<string> {
    const response = await this.chatWithUsage(messages, systemPrompt);
    return response.text;
  }

  async chatWithUsage(messages: ChatMessage[], systemPrompt?: string): Promise<ChatResponse> {
    const allMessages = messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: allMessages as Anthropic.MessageParam[],
    });

    // Extract text content from response
    const textContent = response.content.find((block) => block.type === 'text');
    if (!textContent || textContent.type !== 'text') {
      throw new Error('No text content in Claude response');
    }

    return {
      text: textContent.text,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        total_tokens: response.usage.input_tokens + response.usage.output_tokens,
      },
      model: this.model,
      provider: 'claude',
    };
  }

  getName(): string {
    return `Claude (${this.model})`;
  }
}

/**
 * Ollama Provider — uses local Ollama LLM server
 */
export class OllamaProvider implements AiProvider {
  private baseUrl: string;
  private model: string;

  constructor(baseUrl: string = 'http://localhost:11434', model: string = 'mistral') {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
    this.model = model;
  }

  async chat(messages: ChatMessage[], systemPrompt?: string): Promise<string> {
    const response = await this.chatWithUsage(messages, systemPrompt);
    return response.text;
  }

  async chatWithUsage(messages: ChatMessage[], systemPrompt?: string): Promise<ChatResponse> {
    // Add system prompt as first message if provided
    const allMessages = systemPrompt
      ? [{ role: 'system' as const, content: systemPrompt }, ...messages]
      : messages;

    const response = await axios.post(`${this.baseUrl}/api/chat`, {
      model: this.model,
      messages: allMessages,
      stream: false,
      temperature: 0.7,
    });

    // Ollama returns { message: { role, content } }
    if (!response.data.message?.content) {
      throw new Error('No content in Ollama response');
    }

    return {
      text: response.data.message.content,
      usage: response.data.eval_count ? {
        input_tokens: response.data.prompt_eval_count || 0,
        output_tokens: response.data.eval_count || 0,
        total_tokens: (response.data.prompt_eval_count || 0) + (response.data.eval_count || 0),
      } : undefined,
      model: this.model,
      provider: 'ollama',
    };
  }

  getName(): string {
    return `Ollama (${this.model}) @ ${this.baseUrl}`;
  }
}

/**
 * Factory function to get AI provider based on configuration
 * @param providerType 'claude' | 'ollama'
 * @param configEnv Environment config
 * @returns Configured AI provider instance
 */
export function getAiProvider(providerType: 'claude' | 'ollama', configEnv = env): AiProvider {
  if (providerType === 'claude') {
    if (!configEnv.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY not configured. Set it in .env or environment variables.');
    }
    return new ClaudeProvider(configEnv.ANTHROPIC_API_KEY, configEnv.ANTHROPIC_MODEL);
  }

  if (providerType === 'ollama') {
    return new OllamaProvider(configEnv.OLLAMA_URL, configEnv.OLLAMA_MODEL);
  }

  throw new Error(`Unknown AI provider: ${providerType}`);
}

/**
 * Helper: Get default AI provider based on env configuration
 * Falls back to Ollama if Claude API key missing
 */
export function getDefaultAiProvider(configEnv = env): AiProvider {
  // Check which provider is configured as default
  const preferredProvider = configEnv.AI_CHAT_PROVIDER;

  // Try preferred provider
  if (preferredProvider === 'claude' && configEnv.ANTHROPIC_API_KEY) {
    return new ClaudeProvider(configEnv.ANTHROPIC_API_KEY, configEnv.ANTHROPIC_MODEL);
  }

  // Fall back to Ollama
  console.info(
    `ℹ️  Using Ollama provider (Claude not configured or preferred provider unavailable)`
  );
  return new OllamaProvider(configEnv.OLLAMA_URL, configEnv.OLLAMA_MODEL);
}

/**
 * Helper: Get PAJE analyzer provider
 * Default is Claude, falls back to Ollama
 */
export function getPajeAnalyzerProvider(configEnv = env): AiProvider {
  const preferredProvider = configEnv.AI_PAJE_PROVIDER;

  if (preferredProvider === 'claude' && configEnv.ANTHROPIC_API_KEY) {
    return new ClaudeProvider(configEnv.ANTHROPIC_API_KEY, configEnv.ANTHROPIC_MODEL);
  }

  return new OllamaProvider(configEnv.OLLAMA_URL, configEnv.OLLAMA_MODEL);
}

// ===================================================================
// DYNAMIC AI CONFIGURATION (DB + env merge, cached 5 min)
// ===================================================================

let cachedAiConfig: typeof env | null = null;
let aiConfigCacheExpiry = 0;

/**
 * Clear the cached AI config (call after settings update)
 */
export function clearAiSettingsCache(): void {
  cachedAiConfig = null;
  aiConfigCacheExpiry = 0;
}

/**
 * Get effective AI configuration: DB settings override env defaults.
 * Cached for 5 minutes to avoid repeated DB reads.
 */
export async function getEffectiveAiConfig(): Promise<typeof env> {
  const now = Date.now();
  if (cachedAiConfig && aiConfigCacheExpiry > now) {
    return cachedAiConfig;
  }

  try {
    const { getAiSettingsDecrypted } = await import('../../modules/settings/settings.service');
    const dbSettings = await getAiSettingsDecrypted();

    cachedAiConfig = {
      ...env,
      ANTHROPIC_API_KEY: dbSettings.anthropic_api_key || env.ANTHROPIC_API_KEY,
      ANTHROPIC_MODEL: dbSettings.anthropic_model || env.ANTHROPIC_MODEL,
      AI_PAJE_PROVIDER: (dbSettings.ai_paje_provider || env.AI_PAJE_PROVIDER) as 'claude' | 'ollama',
      SEARCH_API_KEY: dbSettings.search_api_key || env.SEARCH_API_KEY,
      SEARCH_ENGINE_ID: dbSettings.search_engine_id || env.SEARCH_ENGINE_ID,
      OLLAMA_URL: dbSettings.ollama_url || env.OLLAMA_URL,
      OLLAMA_MODEL: dbSettings.ollama_model || env.OLLAMA_MODEL,
    };
    aiConfigCacheExpiry = now + 5 * 60 * 1000;
    return cachedAiConfig;
  } catch {
    // Fallback to env if DB is unavailable
    return env;
  }
}

/**
 * Get a configured AI provider using effective config (DB + env merged)
 * Use this in async contexts instead of getAiProvider(env.X, env)
 */
export async function getConfiguredAiProvider(purpose: 'paje' | 'chat' = 'paje'): Promise<AiProvider> {
  const config = await getEffectiveAiConfig();
  const providerType = purpose === 'paje' ? config.AI_PAJE_PROVIDER : config.AI_CHAT_PROVIDER;
  return getAiProvider(providerType, config);
}
