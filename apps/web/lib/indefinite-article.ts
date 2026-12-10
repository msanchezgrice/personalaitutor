/**
 * "a" or "an" for a job title or role, chosen by the first sound, not the first
 * letter: "an AI Product Manager", "an HR Analyst", "a UX Researcher",
 * "a User Research Lead", "an Hourly Planner".
 */

/** Letters whose spoken name starts with a vowel sound (A, eF, aitcH, eL, eM, eN, oh, aR, eS, eX, eye, ee). */
const VOWEL_SOUND_LETTERS = new Set("AEFHILMNORSX");

/** Words spelled with a vowel that start with a consonant sound ("you", "w"). */
const CONSONANT_SOUND_VOWEL_START = /^(uni(?!n)|use|usa|usu|uti|ura|ure|uri|uro|ubi|uga|euro|eu|ewe|one$|once$)/;

/** Words spelled with "h" that start with a vowel sound. */
const SILENT_H = /^(hour|honest|honor|honour|heir)/;

export function indefiniteArticle(phrase: string): "a" | "an" {
  const word = phrase.trim().match(/^[A-Za-z0-9&]+/)?.[0] ?? "";
  if (!word) return "a";

  if (/^\d/.test(word)) {
    // "an 8-week plan", "an 11-person team", "an 18-month role".
    return /^8/.test(word) || /^1[18](?!\d)/.test(word) ? "an" : "a";
  }

  // Initialisms (no lowercase letters) are read letter by letter: "an SEO lead", "a UX lead".
  if (!/[a-z]/.test(word)) return VOWEL_SOUND_LETTERS.has(word[0]) ? "an" : "a";

  const lower = word.toLowerCase();
  if (SILENT_H.test(lower)) return "an";
  if (CONSONANT_SOUND_VOWEL_START.test(lower)) return "a";
  return /^[aeiou]/.test(lower) ? "an" : "a";
}

/** "an AI Product Manager". Returns an empty string for an empty phrase. */
export function withIndefiniteArticle(phrase: string): string {
  const trimmed = phrase.trim();
  return trimmed ? `${indefiniteArticle(trimmed)} ${trimmed}` : "";
}
