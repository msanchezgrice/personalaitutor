/**
 * Dashboard copy sanitation (live E2E fix 2026-07-07, finding #3).
 *
 * The Home hero shows a project step or daily summary. Reject bookkeeping
 * lines ("AI Tutor reply generated for: hey", "memory.refresh") that must
 * never render as product copy — when every candidate is noise, callers fall
 * back to their default line.
 *
 * Mirrored by `isDashboardCopyNoise` in `apps/web/public/gemini-runtime.js`
 * (the static runtime cannot import this module) — keep the pattern lists in
 * sync.
 */

const DASHBOARD_COPY_NOISE_PATTERNS = [
  "memory.refresh",
  "ai tutor reply generated",
  "reply generated for",
  "tutor reply generated",
  "generation completed",
  "artifact generated",
] as const;

export function isDashboardCopyNoise(value: string | null | undefined): boolean {
  const normalized = String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!normalized) return false;
  return DASHBOARD_COPY_NOISE_PATTERNS.some((pattern) => normalized.includes(pattern));
}

export function sanitizeDashboardCopy(value: string | null | undefined): string {
  const normalized = String(value || "").trim();
  if (!normalized) return "";
  if (isDashboardCopyNoise(normalized)) return "";
  return normalized;
}

/** A title can include an entire exercise, including its copyable prompt. */
function briefStep(value: string): string {
  const firstLine = value.trim().split(/\r?\n/, 1)[0].trim();
  const headline = firstLine.split(/\.\s+(?=[A-Z0-9“"])/, 1)[0];
  if (headline.length <= 96) return headline;
  const excerpt = headline.slice(0, 96);
  const boundary = excerpt.lastIndexOf(" ");
  return (boundary > 44 ? excerpt.slice(0, boundary) : excerpt).trimEnd() + "…";
}

/** Ordered module steps are the same ones shown in the workbench. */
export function nextProjectStep(steps: readonly { title: string; status: string }[]): string {
  const next = steps.find((step) => step.status === "in_progress") ?? steps.find((step) => step.status === "not_started");
  return briefStep(sanitizeDashboardCopy(next?.title));
}
