export type ModelTier = 'free' | 'normal' | 'premium';
export type ModelProvider = 'openai' | 'anthropic' | 'ollama' | 'local';

export interface ModelConfig {
  provider: ModelProvider;
  modelName: string;
  tier: ModelTier;
  costPerMTokInput: number;
  costPerMTokOutput: number;
  maxContextTokens?: number;
}

export interface RoutingPolicy {
  defaultTier: ModelTier;
  tierOverrides: Record<string, ModelTier>; // agentType -> tier
  providerOverrides: Record<string, ModelProvider>; // agentType -> provider
  modelOverrides: Record<string, string>; // agentType -> model name
  premiumRequiresJustification: boolean;
  budgetLimitUsd?: number;
}

export function parsePolicy(policy?: Partial<RoutingPolicy>): RoutingPolicy {
  return {
    defaultTier: 'normal',
    tierOverrides: {},
    providerOverrides: {},
    modelOverrides: {},
    premiumRequiresJustification: true,
    ...policy,
  };
}

export function selectModelForAgent(
  agentType: string,
  policy: RoutingPolicy
): ModelConfig {
  const tier = policy.tierOverrides[agentType] || policy.defaultTier;
  const provider = policy.providerOverrides[agentType] || (tier === 'premium' ? 'anthropic' : 'local');
  const modelName = policy.modelOverrides[agentType] || defaultModelFor(provider, tier);

  const costs = costTable[provider]?.[modelName] || { input: 0, output: 0 };

  return {
    provider,
    modelName,
    tier,
    costPerMTokInput: costs.input,
    costPerMTokOutput: costs.output,
  };
}

const defaultModelFor = (provider: ModelProvider, tier: ModelTier): string => {
  const models: Record<ModelProvider, Record<ModelTier, string>> = {
    openai: { free: 'gpt-3.5-turbo', normal: 'gpt-4', premium: 'gpt-4-turbo' },
    anthropic: { free: 'claude-3-haiku', normal: 'claude-3-sonnet', premium: 'claude-3-opus' },
    ollama: { free: 'llama2:7b', normal: 'codellama:7b', premium: 'codellama:34b' },
    local: { free: 'local-small', normal: 'local-medium', premium: 'local-large' },
  };
  return models[provider]?.[tier] || 'local-medium';
};

const costTable: Record<string, Record<string, { input: number; output: number }>> = {
  anthropic: {
    'claude-3-opus': { input: 15.0, output: 75.0 },
    'claude-3-sonnet': { input: 3.0, output: 15.0 },
    'claude-3-haiku': { input: 0.25, output: 1.25 },
  },
  openai: {
    'gpt-4': { input: 10.0, output: 30.0 },
    'gpt-4-turbo': { input: 10.0, output: 30.0 },
    'gpt-3.5-turbo': { input: 0.5, output: 1.5 },
  },
};
