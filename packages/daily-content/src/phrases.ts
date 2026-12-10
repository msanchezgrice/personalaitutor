/**
 * Whole-phrase matching for the news filter (build spec §7, 2026-12-10).
 *
 * A story is relevant to a briefing only when its title or summary contains
 * one of the briefing's phrases as a whole phrase (case-insensitive). A phrase
 * is matched word for word, so "sales" alone never satisfies "B2B sales" and
 * "model" alone never satisfies "foundation model". The only tolerance is a
 * plural or singular form of the phrase's last word ("executive assistants"
 * matches "executive assistant").
 */

/** Lowercase, every run of non-alphanumerics becomes one space. "FP&A" -> "fp a". */
export function normalizeForPhraseMatch(text: string | null | undefined): string {
  return (text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The normalized phrase plus the singular/plural form of its last word. */
export function phraseVariants(phrase: string): string[] {
  const normalized = normalizeForPhraseMatch(phrase);
  if (!normalized) return [];
  const words = normalized.split(" ");
  const last = words[words.length - 1];
  const stem = words.slice(0, -1);
  const variants = new Set<string>([normalized]);
  const swap = (word: string) => [...stem, word].join(" ");
  if (/^\d+$/.test(last) || last.length < 3) return [...variants];
  if (last.endsWith("ies") && last.length > 4) {
    variants.add(swap(`${last.slice(0, -3)}y`));
  } else if (last.endsWith("s") && !last.endsWith("ss") && last.length > 3) {
    variants.add(swap(last.slice(0, -1)));
  } else if (last.endsWith("y") && !/[aeiou]y$/.test(last)) {
    variants.add(swap(`${last.slice(0, -1)}ies`));
  } else if (/(s|x|ch|sh)$/.test(last)) {
    variants.add(swap(`${last}es`));
  } else {
    variants.add(swap(`${last}s`));
  }
  return [...variants];
}

/**
 * The phrases (as given, in the given order, deduplicated case-insensitively)
 * that appear in `text` as whole phrases.
 */
export function matchPhrases(text: string | null | undefined, phrases: readonly string[]): string[] {
  const haystack = ` ${normalizeForPhraseMatch(text)} `;
  if (haystack.trim() === "") return [];
  const matched: string[] = [];
  const seen = new Set<string>();
  for (const phrase of phrases) {
    const key = normalizeForPhraseMatch(phrase);
    if (!key || seen.has(key)) continue;
    if (phraseVariants(phrase).some((variant) => haystack.includes(` ${variant} `))) {
      seen.add(key);
      matched.push(phrase);
    }
  }
  return matched;
}

/** Deduplicate phrases case-insensitively, keeping the first spelling. */
export function uniquePhrases(phrases: Iterable<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of phrases) {
    const phrase = raw.trim();
    const key = normalizeForPhraseMatch(phrase);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(phrase);
  }
  return out;
}
