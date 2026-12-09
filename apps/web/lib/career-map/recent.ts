import "server-only";

import { createHash } from "node:crypto";
import { CAREER_MAP_COOKIE_NAME } from "@aitutor/shared";

export const CAREER_MAP_RECENT_COOKIE_NAME = "mast_cm_recent";
const MAX_RECENT_MAPS = 3;
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export type RecentCareerMapEntry = {
  token: string;
  inputHash: string;
};

export function hashResumeTextForCompare(inputText: string): string {
  const normalized = inputText.toLowerCase().replace(/\s+/g, " ").trim();
  return createHash("sha256").update(normalized).digest("hex").slice(0, 16);
}

export function parseRecentCareerMapsCookie(cookieHeader: string | null | undefined): RecentCareerMapEntry[] {
  if (!cookieHeader) return [];
  const rawMatch = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${CAREER_MAP_RECENT_COOKIE_NAME}=`));
  if (!rawMatch) return [];
  const encoded = rawMatch.slice(CAREER_MAP_RECENT_COOKIE_NAME.length + 1).trim();
  if (!encoded) return [];
  try {
    const parsed = JSON.parse(decodeURIComponent(encoded));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is RecentCareerMapEntry =>
          Boolean(entry) &&
          typeof entry === "object" &&
          typeof entry.token === "string" &&
          entry.token.length >= 8 &&
          typeof entry.inputHash === "string" &&
          entry.inputHash.length >= 8,
      )
      .slice(0, MAX_RECENT_MAPS);
  } catch {
    return [];
  }
}

export function appendRecentCareerMapEntry(
  existing: RecentCareerMapEntry[],
  next: RecentCareerMapEntry,
): RecentCareerMapEntry[] {
  const filtered = existing.filter((entry) => entry.token !== next.token);
  return [next, ...filtered].slice(0, MAX_RECENT_MAPS);
}

export function serializeRecentCareerMapsCookie(entries: RecentCareerMapEntry[]): string {
  const parts = [
    `${CAREER_MAP_RECENT_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(entries.slice(0, MAX_RECENT_MAPS)))}`,
    "Path=/",
    `Max-Age=${COOKIE_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export function clearCareerMapCookie(): string {
  const parts = [
    `${CAREER_MAP_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}
