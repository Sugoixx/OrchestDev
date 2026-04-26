import crypto from "node:crypto";

export interface GitHubWebhookDeliveryInput {
  deliveryId: string;
  eventType: string;
  repository: string;
  trigger: string;
  payload: Record<string, unknown>;
}

export interface StoredGitHubWebhookDelivery extends GitHubWebhookDeliveryInput {
  receivedAt: string;
}

export function verifyGitHubSignature({
  secret,
  body,
  signature
}: {
  secret: string;
  body: string;
  signature?: string;
}) {
  if (!secret) {
    return true;
  }

  if (!signature?.startsWith("sha256=")) {
    return false;
  }

  const expected = `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export function parseGitHubTrigger(
  headers: Record<string, string | string[] | undefined>,
  payload: Record<string, any>
) {
  const event = headerValue(headers["x-github-event"]) || "manual";
  const repo = payload?.repository?.full_name || payload?.repo || "";
  const changedFiles = collectChangedFiles(payload);

  const touchesBacklog = changedFiles.some(isBacklogPath);
  return {
    trigger: event === "push" && touchesBacklog ? "backlog_update" : event,
    repo,
    changedFiles
  };
}

export function createGitHubWebhookDelivery(
  input: GitHubWebhookDeliveryInput
): StoredGitHubWebhookDelivery {
  return {
    deliveryId: input.deliveryId,
    eventType: input.eventType,
    repository: input.repository,
    trigger: input.trigger,
    payload: sanitizeGitHubPayload(input.payload),
    receivedAt: new Date().toISOString()
  };
}

export function deliveryIdFromHeaders(headers: Record<string, string | string[] | undefined>, body: string) {
  const delivery = headers["x-github-delivery"];
  if (Array.isArray(delivery)) {
    return delivery[0] || fallbackDeliveryId(body);
  }
  return delivery || fallbackDeliveryId(body);
}

function headerValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function sanitizeGitHubPayload(payload: Record<string, unknown>): Record<string, unknown> {
  return sanitizeValue(payload) as Record<string, unknown>;
}

function collectChangedFiles(payload: any): string[] {
  const commits = Array.isArray(payload?.commits) ? payload.commits : [];
  const headCommit = payload?.head_commit ? [payload.head_commit] : [];
  const allCommits = [...commits, ...headCommit];

  const files = new Set<string>();
  for (const commit of allCommits) {
    for (const key of ["added", "modified", "removed"]) {
      for (const file of commit?.[key] || []) {
        if (typeof file === "string") {
          files.add(file);
        }
      }
    }
  }

  return [...files];
}

function isBacklogPath(file: string) {
  const normalized = file.replace(/\\/g, "/").split("/").pop()?.toLowerCase() || "";
  return normalized === "backlog.md" || /^backlog_\d+_.+\.md$/.test(normalized);
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    if (/(token|secret|password|authorization|signature|private_key)/i.test(key)) {
      sanitized[key] = "[redacted]";
    } else {
      sanitized[key] = sanitizeValue(nested);
    }
  }
  return sanitized;
}

function fallbackDeliveryId(body: string) {
  return `sha256:${crypto.createHash("sha256").update(body).digest("hex")}`;
}
