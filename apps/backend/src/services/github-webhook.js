import crypto from "node:crypto";

export function verifyGitHubSignature({ secret, body, signature }) {
  if (!secret) {
    return true;
  }

  if (!signature?.startsWith("sha256=")) {
    return false;
  }

  const expected = `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export function parseGitHubTrigger(headers, payload) {
  const event = headers["x-github-event"] || "manual";
  const repo = payload?.repository?.full_name || payload?.repo || "";
  const changedFiles = [
    ...(payload?.head_commit?.added || []),
    ...(payload?.head_commit?.modified || []),
    ...(payload?.head_commit?.removed || [])
  ];

  const touchesBacklog = changedFiles.some((file) => file.toLowerCase().endsWith("backlog.md"));
  return {
    trigger: event === "push" && touchesBacklog ? "backlog_update" : event,
    repo,
    changedFiles
  };
}
