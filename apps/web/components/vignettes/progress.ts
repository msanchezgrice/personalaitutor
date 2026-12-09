/**
 * Browser-side vignette progress: the learner's best score and last draft per
 * vignette, kept in localStorage ("saved on this device"). Nothing here is
 * sent to the server. Every access is guarded so private-mode browsers and
 * server rendering just get empty progress.
 */

const KEY = "mast_vignette_progress_v1";

export type VignetteProgressEntry = {
  best: number;
  last: number;
  attempts: number;
  draft?: string;
  updatedAt: string;
};

export type VignetteProgress = Record<string, VignetteProgressEntry>;

export function readVignetteProgress(): VignetteProgress {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as VignetteProgress) : {};
  } catch {
    return {};
  }
}

function write(progress: VignetteProgress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage full or blocked: progress just isn't kept.
  }
}

export function saveVignetteDraft(slug: string, draft: string): void {
  if (typeof window === "undefined") return;
  const progress = readVignetteProgress();
  const entry = progress[slug];
  progress[slug] = { best: entry?.best ?? 0, last: entry?.last ?? 0, attempts: entry?.attempts ?? 0, draft: draft.slice(0, 8000), updatedAt: new Date().toISOString() };
  write(progress);
}

export function recordVignetteScore(slug: string, total: number, draft: string): VignetteProgressEntry {
  const progress = readVignetteProgress();
  const entry = progress[slug];
  const next: VignetteProgressEntry = {
    best: Math.max(entry?.best ?? 0, total),
    last: total,
    attempts: (entry?.attempts ?? 0) + 1,
    draft: draft.slice(0, 8000),
    updatedAt: new Date().toISOString(),
  };
  progress[slug] = next;
  if (typeof window !== "undefined") write(progress);
  return next;
}
