import crypto from "node:crypto";

export type RepositoryTrigger =
  | "github_push"
  | "backlog_update"
  | "manual_dashboard_action"
  | "scheduled_scan";

export interface RepositoryConfigInput {
  id?: string;
  name?: string;
  repoUrl: string;
  localPath: string;
  defaultBranch?: string;
  githubAuthRef?: string | null;
  enabledTriggers?: RepositoryTrigger[];
}

export interface RepositoryConfig {
  id: string;
  name: string;
  repoUrl: string;
  localPath: string;
  defaultBranch: string;
  githubAuthRef: string | null;
  enabledTriggers: RepositoryTrigger[];
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_ENABLED_TRIGGERS: RepositoryTrigger[] = [
  "github_push",
  "backlog_update",
  "manual_dashboard_action"
];

const ALLOWED_INPUT_FIELDS = new Set([
  "id",
  "name",
  "repoUrl",
  "localPath",
  "defaultBranch",
  "githubAuthRef",
  "enabledTriggers"
]);

const SECRET_FIELD_PATTERN = /(token|secret|password|privatekey|apikey|accesskey)/i;

export function createRepositoryConfig(input: RepositoryConfigInput): RepositoryConfig {
  rejectPlaintextSecretFields(input);

  const repoUrl = normalizeRequiredString(input.repoUrl, "repoUrl");
  const localPath = normalizeRequiredString(input.localPath, "localPath");
  const now = new Date().toISOString();

  return {
    id: normalizeOptionalString(input.id) || crypto.randomUUID(),
    name: normalizeOptionalString(input.name) || deriveRepositoryName(repoUrl),
    repoUrl,
    localPath,
    defaultBranch: normalizeOptionalString(input.defaultBranch) || "main",
    githubAuthRef: normalizeOptionalString(input.githubAuthRef) || null,
    enabledTriggers: normalizeEnabledTriggers(input.enabledTriggers),
    createdAt: now,
    updatedAt: now
  };
}

export function repositoryJobPayload(repository: RepositoryConfig, payload: Record<string, unknown>) {
  return {
    ...payload,
    repositoryId: repository.id,
    repoUrl: repository.repoUrl,
    repositoryPath: repository.localPath,
    baseBranch: repository.defaultBranch,
    githubAuthRef: repository.githubAuthRef,
    enabledTriggers: repository.enabledTriggers
  };
}

function rejectPlaintextSecretFields(input: RepositoryConfigInput) {
  for (const key of Object.keys(input)) {
    if (!ALLOWED_INPUT_FIELDS.has(key)) {
      throw new Error(`Unsupported repository config field: ${key}`);
    }

    if (SECRET_FIELD_PATTERN.test(key)) {
      throw new Error(
        `Repository configs must store secret references only; rejected plaintext secret field: ${key}`
      );
    }
  }
}

function normalizeEnabledTriggers(value: RepositoryTrigger[] | undefined): RepositoryTrigger[] {
  if (!value || value.length === 0) {
    return DEFAULT_ENABLED_TRIGGERS;
  }

  const allowed = new Set<RepositoryTrigger>([
    "github_push",
    "backlog_update",
    "manual_dashboard_action",
    "scheduled_scan"
  ]);

  const normalized = [...new Set(value)].filter((trigger) => allowed.has(trigger));
  if (normalized.length === 0) {
    throw new Error("enabledTriggers must contain at least one supported trigger");
  }
  return normalized;
}

function normalizeRequiredString(value: unknown, field: string) {
  const normalized = normalizeOptionalString(value);
  if (!normalized) {
    throw new Error(`${field} is required`);
  }
  return normalized;
}

function normalizeOptionalString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function deriveRepositoryName(repoUrl: string) {
  const withoutGit = repoUrl.replace(/\.git$/i, "");
  const parts = withoutGit.split(/[/:\\]/).filter(Boolean);
  return parts.slice(-2).join("/") || repoUrl;
}
