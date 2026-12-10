import "server-only";
import { z } from "zod";
import {
  describeCareerMapRole,
  normalizeForGrounding,
  resolveOpenAiWritingModel,
  type CareerMap,
  type ProofSiteDraft,
} from "@aitutor/shared";
import { callOpenAiResponses } from "@/lib/openai-responses";

/**
 * Drafts the proof site copy from the learner's career map. The model writes
 * only the tagline and the bio; the translations are copied from the map in
 * code (they already exist there, so asking the model to rewrite them only
 * created a way to fail). Grounded only in the map and the learner's name: no
 * employers, numbers or results that are not already in the map.
 *
 * Failure contract: up to three attempts (normal, strict, strict at low
 * temperature). Bad JSON, schema misses and ungrounded numbers are retried.
 * When every attempt fails it throws PROOF_SITE_DRAFT_INVALID_OUTPUT:<reason>;
 * a missing key throws OPENAI_CONFIG_MISSING. Nothing is ever invented to fill
 * the gap. Errors carry `model` and `attempts` so the route can log them.
 */

export type ProofSiteDraftProfile = { name: string };

export type ProofSiteDraftResult = {
  draft: ProofSiteDraft;
  model: string;
  /** Deterministic fields taken straight from the map, for the editor to prefill. */
  newTitle: string;
  previousRole: string;
};

/** What the model writes. Translations are never taken from the model. */
export type ProofSiteDraftCopy = { tagline: string; bio: string };

export const PROOF_SITE_DRAFT_LIMITS = {
  tagline: { min: 8, max: 110 },
  bio: { min: 40, max: 600 },
  before: { max: 160 },
  now: { max: 90 },
  translations: 6,
} as const;

export const PROOF_SITE_DRAFT_MAX_ATTEMPTS = 3;
const ATTEMPT_TEMPERATURES = [0.5, 0.3, 0.1] as const;

const copySchema = z.object({
  tagline: z.string().min(PROOF_SITE_DRAFT_LIMITS.tagline.min).max(PROOF_SITE_DRAFT_LIMITS.tagline.max),
  bio: z.string().min(PROOF_SITE_DRAFT_LIMITS.bio.min).max(PROOF_SITE_DRAFT_LIMITS.bio.max),
});

/**
 * The map's top title as employers post it, plus its one-line description and
 * whether it is the title the person already holds. Old maps with retired ids
 * resolve to the live family; a raw id is never used.
 */
function mapTitle(map: CareerMap): { title: string; blurb: string; sameTitle: boolean } | null {
  const role = describeCareerMapRole(map.primary, { previousTitle: map.person?.previousTitle ?? null });
  return role ? { title: role.postedTitle, blurb: role.blurb, sameTitle: role.moveType === "same-title" } : null;
}

function mapSourceText(map: CareerMap, profile: ProofSiteDraftProfile) {
  const title = mapTitle(map);
  return [
    profile.name,
    map.person.displayName ?? "",
    map.person.previousTitle,
    map.person.previousField,
    map.person.yearsExperience ?? "",
    title?.title ?? "",
    title?.blurb ?? "",
    map.primary.summary,
    ...map.translations.flatMap((row) => [row.before, row.evidence, row.now, row.explanation]),
    ...map.gaps.flatMap((row) => [row.gap, row.closeWith]),
    map.proofPlan.site.headline,
    map.proofPlan.site.summary,
  ].join("\n");
}

const RETRY_HINTS: Record<string, string> = {
  NOT_JSON: "it was not a valid JSON object",
  EMPTY_RESPONSE: "it was empty",
  UNGROUNDED_NUMBER: "it had a number that is not in the facts",
  tagline: `the tagline was missing or shorter than ${PROOF_SITE_DRAFT_LIMITS.tagline.min} characters`,
  bio: `the bio was missing or shorter than ${PROOF_SITE_DRAFT_LIMITS.bio.min} characters`,
};

export function buildProofSiteDraftPrompt(input: { map: CareerMap; profile: ProofSiteDraftProfile; strict?: boolean; lastIssue?: string }): string {
  const { map, profile } = input;
  const title = mapTitle(map);
  const newTitle = title?.title ?? map.person.previousTitle;
  // With no resolvable title the page shows the person's own title, so it is the same-title case too.
  const sameTitle = title ? title.sameTitle : true;
  const facts = {
    name: profile.name,
    previousTitle: map.person.previousTitle,
    previousField: map.person.previousField,
    yearsExperience: map.person.yearsExperience,
    newTitle,
    newTitleMeans: title?.blurb ?? null,
    newTitleIsTheirCurrentTitle: sameTitle,
    mapSummary: map.primary.summary,
    siteHeadline: map.proofPlan.site.headline,
    translations: map.translations.map((row) => ({ before: row.before, now: row.now, why: row.explanation })),
  };

  const titleRule = sameTitle
    ? `- The person already holds this title ("${newTitle}"). In the tagline and bio, describe updated work under the same title: what they did, and how that work is done now. Do not say they are moving into, switching to or taking their experience into a new title.`
    : `- In the tagline and bio, describe "${newTitle}" as where the person is heading with their experience (for example "I am taking six years of support work into support operations"), not as their current job.`;
  const taglineExample = sameTitle
    ? 'e.g. "I plan game launches. I am updating that work for how marketing teams run launches now."'
    : 'e.g. "I ran game launches for seven years. I am taking that into go-to-market engineering."';
  const hint = input.lastIssue ? RETRY_HINTS[input.lastIssue] : undefined;

  return [
    "You write the copy for a person's public proof page: a one-page site that shows an employer what the person did before and the job title it maps to, as employers post it.",
    "Write in the first person, as the person. Plain, short sentences. No hype words (unlock, seamless, supercharge, game-changer, passionate, cutting-edge, revolutionize). No emoji.",
    "The page already lists the translations below word for word. You write only the tagline and the bio.",
    "",
    "Use ONLY the facts below. Grounding rules (strict):",
    "- Do not name any employer, studio, client, school or product that is not written in the facts.",
    "- Do not add any number, percentage, date, count or result that is not written in the facts. If a number appears, copy it exactly.",
    "- Do not claim work the person has not done, tools they have not used, or results they have not reported.",
    '- Each translation\'s "now" is the skill the old work maps to, the direction the person is heading. It is not work they have done. Never write that the person already runs, leads, builds or uses AI systems unless a "before" line in the facts says so.',
    titleRule,
    "- State a number of years only when the facts give one; never write \"about N years\".",
    input.strict
      ? `- Your last answer broke these rules${hint ? ` (${hint})` : ""}. This time use no digits anywhere except copied from the facts, keep the tagline under ${PROOF_SITE_DRAFT_LIMITS.tagline.max} characters and the bio between ${PROOF_SITE_DRAFT_LIMITS.bio.min} and ${PROOF_SITE_DRAFT_LIMITS.bio.max} characters.`
      : "",
    "",
    "FACTS (JSON):",
    JSON.stringify(facts, null, 2),
    "",
    "Return STRICT JSON with exactly these keys:",
    "{",
    `  "tagline": string, ${PROOF_SITE_DRAFT_LIMITS.tagline.min}-${PROOF_SITE_DRAFT_LIMITS.tagline.max} characters. One short first-person sentence on what the person did and the work it leads to, built from the translations (${taglineExample}). Do not write "I now build", "I now run" or any other claim of current AI work.`,
    `  "bio": string, ${PROOF_SITE_DRAFT_LIMITS.bio.min}-${PROOF_SITE_DRAFT_LIMITS.bio.max} characters. Two to four first-person sentences: what they did before, the kind of work it maps to, and what they are building next to prove it. Only the facts.`,
    "}",
    "Return the JSON object only.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

function stripFences(raw: string) {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function collapse(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

const TRAILING_JOINERS = /[\s,;:–—-]+$/;

/** Cuts at the last word boundary inside `max`, dropping a dangling joiner. */
export function cutAtWord(text: string, max: number): string {
  const value = collapse(text);
  if (value.length <= max) return value;
  const head = value.slice(0, max);
  if (/\s/.test(value[max] ?? "")) return head.replace(TRAILING_JOINERS, "");
  const space = head.lastIndexOf(" ");
  return (space > 0 ? head.slice(0, space) : head).replace(TRAILING_JOINERS, "");
}

/** Cuts at the last sentence end inside `max`, or the last word boundary when no sentence end fits. */
export function cutAtSentence(text: string, max: number, min = 1): string {
  const value = collapse(text);
  if (value.length <= max) return value;
  const head = value.slice(0, max + 1);
  let end = -1;
  for (const match of head.matchAll(/[.!?](?=\s|$)/g)) {
    if (match.index !== undefined && match.index < max) end = match.index;
  }
  if (end + 1 >= min) return value.slice(0, end + 1);
  return cutAtWord(value, max);
}

/**
 * Parses the model's answer into tagline and bio. Over-long fields are cut at
 * a sentence end (or word boundary) inside the limit; a missing or too-short
 * field throws PROOF_SITE_DRAFT_INVALID_OUTPUT:<field>. Any `translations` key
 * (the old answer shape) is ignored.
 */
export function parseProofSiteDraftCopy(raw: string): ProofSiteDraftCopy {
  let json: unknown;
  try {
    json = JSON.parse(stripFences(raw));
  } catch {
    throw new Error("PROOF_SITE_DRAFT_INVALID_OUTPUT:NOT_JSON");
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new Error("PROOF_SITE_DRAFT_INVALID_OUTPUT:ROOT");
  }
  const record = json as Record<string, unknown>;
  const candidate = {
    tagline: typeof record.tagline === "string" ? cutAtSentence(record.tagline, PROOF_SITE_DRAFT_LIMITS.tagline.max, PROOF_SITE_DRAFT_LIMITS.tagline.min) : record.tagline,
    bio: typeof record.bio === "string" ? cutAtSentence(record.bio, PROOF_SITE_DRAFT_LIMITS.bio.max, PROOF_SITE_DRAFT_LIMITS.bio.min) : record.bio,
  };
  const parsed = copySchema.safeParse(candidate);
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path.join(".") || "ROOT";
    throw new Error(`PROOF_SITE_DRAFT_INVALID_OUTPUT:${path}`);
  }
  return parsed.data;
}

/** The map's own translations, in order, at most six, each field cut to the site limits at a word boundary. */
export function proofSiteTranslationsFromMap(map: CareerMap): ProofSiteDraft["translations"] {
  return map.translations.slice(0, PROOF_SITE_DRAFT_LIMITS.translations).map((row) => ({
    before: cutAtWord(row.before, PROOF_SITE_DRAFT_LIMITS.before.max),
    now: cutAtWord(row.now, PROOF_SITE_DRAFT_LIMITS.now.max),
  }));
}

function sourceNumbers(map: CareerMap, profile: ProofSiteDraftProfile) {
  return new Set(normalizeForGrounding(mapSourceText(map, profile)).match(/\d+(?:[.,]\d+)?/g) ?? []);
}

function hasUngroundedNumber(text: string, allowed: Set<string>) {
  return (normalizeForGrounding(text).match(/\d+(?:[.,]\d+)?/g) ?? []).some((number) => !allowed.has(number));
}

/**
 * Returns null when the tagline and bio are grounded in the map, otherwise the
 * reason. Checks that every digit run appears in the source facts. The
 * translations are copied from the map, so they are not checked here.
 */
export function findProofSiteDraftGroundingIssue(draft: ProofSiteDraftCopy, map: CareerMap, profile: ProofSiteDraftProfile): string | null {
  const allowed = sourceNumbers(map, profile);
  return hasUngroundedNumber(`${draft.tagline}\n${draft.bio}`, allowed) ? "UNGROUNDED_NUMBER" : null;
}

/**
 * Grounds the copy, repairing what can be repaired without inventing anything:
 * bio sentences that carry an ungrounded number are dropped when at least the
 * bio minimum remains. A tagline with an ungrounded number is an issue.
 */
export function groundProofSiteDraftCopy(
  copy: ProofSiteDraftCopy,
  map: CareerMap,
  profile: ProofSiteDraftProfile,
): { ok: true; copy: ProofSiteDraftCopy } | { ok: false; issue: string } {
  const allowed = sourceNumbers(map, profile);
  if (hasUngroundedNumber(copy.tagline, allowed)) return { ok: false, issue: "UNGROUNDED_NUMBER" };
  if (!hasUngroundedNumber(copy.bio, allowed)) return { ok: true, copy };
  const kept = copy.bio
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence.trim() && !hasUngroundedNumber(sentence, allowed))
    .join(" ")
    .trim();
  if (kept.length < PROOF_SITE_DRAFT_LIMITS.bio.min) return { ok: false, issue: "UNGROUNDED_NUMBER" };
  return { ok: true, copy: { tagline: copy.tagline, bio: kept } };
}

export function proofSitePreviousRole(map: CareerMap): string {
  return map.person.previousTitle;
}

function issueFromError(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error);
  if (message.startsWith("PROOF_SITE_DRAFT_INVALID_OUTPUT:")) return message.slice("PROOF_SITE_DRAFT_INVALID_OUTPUT:".length);
  return null;
}

function annotate(error: unknown, model: string, attempts: number): Error {
  const wrapped = error instanceof Error ? error : new Error(String(error));
  return Object.assign(wrapped, { model, attempts });
}

export async function draftProofSite(input: {
  map: CareerMap;
  profile: ProofSiteDraftProfile;
  /** The request's deadline (epoch ms) for every attempt; see aiDeadlineFor. */
  deadlineAt?: number;
}): Promise<ProofSiteDraftResult> {
  const model = resolveOpenAiWritingModel();
  const title = mapTitle(input.map);
  let lastIssue: string | undefined;

  for (let attempt = 0; attempt < PROOF_SITE_DRAFT_MAX_ATTEMPTS; attempt += 1) {
    let raw: string;
    try {
      raw = await callOpenAiResponses({
        prompt: buildProofSiteDraftPrompt({ ...input, strict: attempt > 0, lastIssue }),
        model,
        tier: "writing",
        feature: "proof-site-draft",
        deadlineAt: input.deadlineAt,
        temperature: ATTEMPT_TEMPERATURES[attempt] ?? 0.1,
        textFormat: { type: "json_object" },
        maxOutputTokens: 1200,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith("OPENAI_API_KEY_MISSING")) {
        throw annotate(new Error("OPENAI_CONFIG_MISSING"), model, attempt + 1);
      }
      if (message.startsWith("OPENAI_EMPTY_RESPONSE")) {
        lastIssue = "EMPTY_RESPONSE";
        continue;
      }
      throw annotate(error, model, attempt + 1);
    }

    let copy: ProofSiteDraftCopy;
    try {
      copy = parseProofSiteDraftCopy(raw);
    } catch (error) {
      const issue = issueFromError(error);
      if (!issue) throw annotate(error, model, attempt + 1);
      lastIssue = issue;
      continue;
    }

    const grounded = groundProofSiteDraftCopy(copy, input.map, input.profile);
    if (!grounded.ok) {
      lastIssue = grounded.issue;
      continue;
    }

    return {
      draft: { ...grounded.copy, translations: proofSiteTranslationsFromMap(input.map) },
      model,
      newTitle: title?.title ?? input.map.person.previousTitle,
      previousRole: proofSitePreviousRole(input.map),
    };
  }

  throw annotate(new Error(`PROOF_SITE_DRAFT_INVALID_OUTPUT:${lastIssue ?? "UNKNOWN"}`), model, PROOF_SITE_DRAFT_MAX_ATTEMPTS);
}
