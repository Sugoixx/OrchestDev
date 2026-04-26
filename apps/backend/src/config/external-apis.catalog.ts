export type ExternalApiCategory = 'ai' | 'billing' | 'messaging' | 'infra' | 'integrations';
export type ExternalApiFieldKind = 'secret' | 'text' | 'url';

export interface ExternalApiFieldDefinition {
  key: string;
  label: string;
  kind: ExternalApiFieldKind;
  envVars: string[];
  placeholder?: string;
  testRequired?: boolean;
  defaultValue?: string;
}

export interface ExternalApiDefinition {
  id: string;
  name: string;
  description: string;
  category: ExternalApiCategory;
  docsUrl?: string;
  fields: ExternalApiFieldDefinition[];
}

export const EXTERNAL_API_CATALOG: ExternalApiDefinition[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'Chat, réponses, modèles et outils OpenAI.',
    category: 'ai',
    docsUrl: 'https://platform.openai.com/api-keys',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'secret', envVars: ['AI_API_KEY', 'OPENAI_API_KEY'], placeholder: 'sk-...', testRequired: true },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', envVars: ['OPENAI_BASE_URL'], defaultValue: 'https://api.openai.com/v1' },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude, messages et batch Anthropic.',
    category: 'ai',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'secret', envVars: ['ANTHROPIC_API_KEY'], placeholder: 'sk-ant-...', testRequired: true },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', envVars: ['ANTHROPIC_BASE_URL'], defaultValue: 'https://api.anthropic.com' },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    description: 'Agrégateur multi-modèles OpenRouter.',
    category: 'ai',
    docsUrl: 'https://openrouter.ai/keys',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'secret', envVars: ['OPENROUTER_API_KEY'], placeholder: 'sk-or-...', testRequired: true },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', envVars: ['OPENROUTER_BASE_URL'], defaultValue: 'https://openrouter.ai/api/v1' },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    description: 'Modèles Gemini (Flash, Pro, Ultra) via Google AI Studio.',
    category: 'ai',
    docsUrl: 'https://ai.google.dev/gemini-api/terms',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'secret', envVars: ['GEMINI_API_KEY', 'GOOGLE_AI_API_KEY'], placeholder: 'AIza...', testRequired: true },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', envVars: ['GEMINI_BASE_URL'], defaultValue: 'https://generativelanguage.googleapis.com' },
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    description: 'Modèles Mistral (Tiny, Small, Medium, Large, Codestral) via Mistral AI API.',
    category: 'ai',
    docsUrl: 'https://console.mistral.ai/api-keys',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'secret', envVars: ['MISTRAL_API_KEY'], placeholder: 'mistral-...', testRequired: true },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', envVars: ['MISTRAL_BASE_URL'], defaultValue: 'https://api.mistral.ai/v1' },
    ],
  },
  {
    id: 'ollama',
    name: 'Ollama',
    description: 'Provider local/self-hosted sans clé API.',
    category: 'ai',
    docsUrl: 'https://ollama.com/',
    fields: [
      { key: 'baseUrl', label: 'Base URL', kind: 'url', envVars: ['OLLAMA_BASE_URL'], defaultValue: 'http://localhost:11434', testRequired: true },
    ],
  },
  {
    id: 'whisper',
    name: 'Whisper',
    description: 'Transcription audio OpenAI Whisper.',
    category: 'ai',
    docsUrl: 'https://platform.openai.com/docs/guides/speech-to-text',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'secret', envVars: ['WHISPER_API_KEY', 'AI_API_KEY', 'OPENAI_API_KEY'], placeholder: 'sk-...', testRequired: true },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', envVars: ['WHISPER_BASE_URL', 'OPENAI_BASE_URL'], defaultValue: 'https://api.openai.com/v1' },
    ],
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: 'Bot Telegram, webhook et messages bidirectionnels.',
    category: 'messaging',
    docsUrl: 'https://core.telegram.org/bots#how-do-i-create-a-bot',
    fields: [
      { key: 'botToken', label: 'Bot Token', kind: 'secret', envVars: ['TELEGRAM_BOT_TOKEN'], placeholder: '123456:ABC...', testRequired: true },
      { key: 'webhookSecret', label: 'Webhook Secret', kind: 'secret', envVars: ['TELEGRAM_WEBHOOK_SECRET'], placeholder: 'secret-token' },
      { key: 'botUsername', label: 'Bot Username', kind: 'text', envVars: ['TELEGRAM_BOT_USERNAME'], placeholder: '@notaly_bot' },
      { key: 'webhookUrl', label: 'Webhook URL', kind: 'url', envVars: ['TELEGRAM_WEBHOOK_URL'], placeholder: 'https://api.notaly.../api/telegram/webhook' },
    ],
  },
  {
    id: 'stripe',
    name: 'Stripe',
    description: 'Paiements web, checkout, abonnements et webhooks.',
    category: 'billing',
    docsUrl: 'https://dashboard.stripe.com/apikeys',
    fields: [
      { key: 'secretKey', label: 'Secret Key', kind: 'secret', envVars: ['STRIPE_SECRET_KEY'], placeholder: 'sk_live_...', testRequired: true },
      { key: 'webhookSecret', label: 'Webhook Secret', kind: 'secret', envVars: ['STRIPE_WEBHOOK_SECRET'], placeholder: 'whsec_...' },
      { key: 'priceStarterMonthly', label: 'Starter Monthly Price ID', kind: 'text', envVars: ['STRIPE_PRICE_STARTER_MONTHLY'], placeholder: 'price_...' },
      { key: 'priceStarterYearly', label: 'Starter Yearly Price ID', kind: 'text', envVars: ['STRIPE_PRICE_STARTER_YEARLY'], placeholder: 'price_...' },
      { key: 'priceProMonthly', label: 'Pro Monthly Price ID', kind: 'text', envVars: ['STRIPE_PRICE_PRO_MONTHLY'], placeholder: 'price_...' },
      { key: 'priceProYearly', label: 'Pro Yearly Price ID', kind: 'text', envVars: ['STRIPE_PRICE_PRO_YEARLY'], placeholder: 'price_...' },
      { key: 'priceLifetime', label: 'Lifetime Price ID', kind: 'text', envVars: ['STRIPE_PRICE_LIFETIME'], placeholder: 'price_...' },
    ],
  },
  {
    id: 'revenuecat',
    name: 'RevenueCat',
    description: 'Abonnements mobiles, webhooks et achats in-app.',
    category: 'billing',
    docsUrl: 'https://app.revenuecat.com/',
    fields: [
      { key: 'secretKey', label: 'Secret Key', kind: 'secret', envVars: ['REVENUECAT_SECRET_KEY'], placeholder: 'sk_...', testRequired: true },
      { key: 'webhookSecret', label: 'Webhook Secret', kind: 'secret', envVars: ['REVENUECAT_WEBHOOK_SECRET'], placeholder: 'whsec_...' },
      { key: 'androidKey', label: 'Android Public Key', kind: 'text', envVars: ['EXPO_PUBLIC_REVENUECAT_ANDROID_KEY'], placeholder: 'goog_...' },
      { key: 'iosKey', label: 'iOS Public Key', kind: 'text', envVars: ['EXPO_PUBLIC_REVENUECAT_IOS_KEY'], placeholder: 'appl_...' },
    ],
  },
  {
    id: 'expo',
    name: 'Expo / EAS',
    description: 'Builds Expo, OTA et publication.',
    category: 'infra',
    docsUrl: 'https://expo.dev/accounts',
    fields: [
      { key: 'accessToken', label: 'Access Token', kind: 'secret', envVars: ['EXPO_TOKEN'], placeholder: 'expo_...', testRequired: true },
      { key: 'projectId', label: 'Project ID', kind: 'text', envVars: ['EAS_PROJECT_ID', 'EXPO_PUBLIC_EAS_PROJECT_ID'], placeholder: 'uuid', testRequired: true },
    ],
  },
  {
    id: 'n8n',
    name: 'n8n',
    description: 'Webhook externe et automatisations legacy.',
    category: 'infra',
    docsUrl: 'https://docs.n8n.io/',
    fields: [
      { key: 'webhookUrl', label: 'Webhook URL', kind: 'url', envVars: ['N8N_WEBHOOK_URL'], placeholder: 'https://n8n.../webhook/...', testRequired: true },
      { key: 'coachWebhookUrl', label: 'Coach Webhook URL', kind: 'url', envVars: ['N8N_COACH_WEBHOOK_URL'], placeholder: 'https://n8n.../webhook/...' },
      { key: 'callbackSecret', label: 'Callback Secret', kind: 'secret', envVars: ['N8N_CALLBACK_SECRET'], placeholder: 'secret' },
    ],
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'API GitHub pour authentification OAuth, repos, issues, et webhooks.',
    category: 'infra',
    docsUrl: 'https://github.com/settings/tokens',
    fields: [
      { key: 'token', label: 'Personal Access Token', kind: 'secret', envVars: ['GITHUB_TOKEN', 'GITHUB_PAT'], placeholder: 'ghp_...', testRequired: true },
      { key: 'clientId', label: 'OAuth Client ID', kind: 'text', envVars: ['GITHUB_CLIENT_ID'], placeholder: 'Ov23li...' },
      { key: 'clientSecret', label: 'OAuth Client Secret', kind: 'secret', envVars: ['GITHUB_CLIENT_SECRET'], placeholder: 'abc123...' },
      { key: 'webhookSecret', label: 'Webhook Secret', kind: 'secret', envVars: ['GITHUB_WEBHOOK_SECRET'], placeholder: 'secret-token' },
    ],
  },
  {
    id: 'google_calendar',
    name: 'Google Calendar',
    description: 'Synchronisation bidirectionnelle DailyPlan ↔ Google Calendar.',
    category: 'integrations',
    docsUrl: 'https://console.cloud.google.com/apis/credentials',
    fields: [
      { key: 'clientId', label: 'OAuth Client ID', kind: 'text', envVars: ['GOOGLE_CALENDAR_CLIENT_ID'], placeholder: '...apps.googleusercontent.com', testRequired: true },
      { key: 'clientSecret', label: 'OAuth Client Secret', kind: 'secret', envVars: ['GOOGLE_CALENDAR_CLIENT_SECRET'], placeholder: 'GOCSPX-...', testRequired: true },
    ],
  },
  {
    id: 'todoist',
    name: 'Todoist',
    description: 'Export des idées déployées vers Todoist.',
    category: 'integrations',
    docsUrl: 'https://developer.todoist.com/appconsole.html',
    fields: [
      { key: 'clientId', label: 'Client ID', kind: 'text', envVars: ['TODOIST_CLIENT_ID'], placeholder: 'client-id', testRequired: true },
      { key: 'clientSecret', label: 'Client Secret', kind: 'secret', envVars: ['TODOIST_CLIENT_SECRET'], placeholder: 'client-secret', testRequired: true },
    ],
  },
];

export function getExternalApiDefinition(apiId: string): ExternalApiDefinition | undefined {
  return EXTERNAL_API_CATALOG.find((item) => item.id === apiId);
}