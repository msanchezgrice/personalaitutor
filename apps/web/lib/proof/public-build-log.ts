import type { BuildLogEntry } from "@aitutor/shared";

/**
 * Defence in depth for public project pages (/u/{handle}/projects/{slug}):
 * only build-log entries that describe shipped work are shown. Anything that
 * came from a private tutor chat (the learner's own words or a summary of
 * them), internal failures, and chat bookkeeping never reach a public page,
 * even if an older writer put them in build_log_entries.
 */

const PRIVATE_MESSAGE_PATTERNS: ReadonlyArray<RegExp> = [
  /^\s*user message\s*:/i,
  /^\s*tutor session message\s*:/i,
  /^\s*tutor chat turn\b/i,
  /\breply generated for\s*:/i,
  /\bresponse failed\s*:/i,
  /^\s*project\.chat\b/i,
];

const PRIVATE_METADATA_KEYS = ["tutorSessionId", "streamed", "reason", "chatMessage", "prompt"];

export function isPublicBuildLogEntry(entry: Pick<BuildLogEntry, "message" | "level" | "metadata">): boolean {
  if (!entry || typeof entry.message !== "string" || !entry.message.trim()) return false;
  if (entry.level === "error") return false;
  if (PRIVATE_MESSAGE_PATTERNS.some((pattern) => pattern.test(entry.message))) return false;
  const metadata = entry.metadata ?? {};
  if (PRIVATE_METADATA_KEYS.some((key) => Object.prototype.hasOwnProperty.call(metadata, key))) return false;
  const source = typeof metadata.source === "string" ? metadata.source.toLowerCase() : "";
  if (source.includes("chat") || source.includes("tutor")) return false;
  return true;
}

export function publicBuildLogEntries<T extends Pick<BuildLogEntry, "message" | "level" | "metadata">>(entries: T[] | null | undefined): T[] {
  return (entries ?? []).filter(isPublicBuildLogEntry);
}
