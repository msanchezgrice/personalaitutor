import { getCareerMapTitle, type CareerMap } from "./career-map";
import { getCareerMapRoleProfile } from "./career-map-catalog";

/**
 * Stage 6: A/B résumé framing comparison (pure, deterministic).
 *
 * Aligns facts between two career map versions from the same visitor/session,
 * detects overlap (>60% shared facts), flags numerical/date disagreements
 * instead of silently picking one, and produces a per-role recommendation and
 * best-of bullet merge.
 */

export type CareerMapComparisonInput = {
  token: string;
  label?: string;
  inputText: string;
  map: CareerMap;
};

export type FactAlignmentRow = {
  status: "both" | "only_a" | "only_b";
  textA: string | null;
  textB: string | null;
  strongerVersion: "A" | "B" | "same";
};

export type MergedBullet = {
  source: "A" | "B";
  text: string;
};

export type CareerMapComparison = {
  overlapScore: number;
  summaryA: {
    topTitle: string;
    fit: string;
    evidenceCount: number;
    coveragePct: number;
    strongestLine: string;
    whatsMissing: string;
  };
  summaryB: {
    topTitle: string;
    fit: string;
    evidenceCount: number;
    coveragePct: number;
    strongestLine: string;
    whatsMissing: string;
  };
  roleVerdict: string;
  alignedFacts: FactAlignmentRow[];
  bestOfMerge: MergedBullet[];
  disagreements: string[];
  scoreCaveat: string;
};

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3);
}

/** Extracts substantive résumé lines for overlap and alignment comparison. */
export function extractResumeFactLines(text: string): string[] {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/^[\s•\-*·]+/, "").trim())
    .filter((line) => line.length >= 20 && normalizeTokens(line).length >= 3);
  return Array.from(new Set(lines)).slice(0, 60);
}

function tokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeTokens(a));
  const tokensB = new Set(normalizeTokens(b));
  if (!tokensA.size || !tokensB.size) return 0;
  let shared = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) shared += 1;
  }
  const denom = Math.min(tokensA.size, tokensB.size);
  return denom > 0 ? shared / denom : 0;
}

/** Computes fraction of shared fact lines/tokens between two résumés (0..1). */
export function computeResumeOverlap(textA: string, textB: string): number {
  const linesA = extractResumeFactLines(textA);
  const linesB = extractResumeFactLines(textB);
  if (!linesA.length || !linesB.length) {
    return tokenSimilarity(textA, textB);
  }
  let matchedA = 0;
  for (const lineA of linesA) {
    if (linesB.some((lineB) => tokenSimilarity(lineA, lineB) >= 0.45)) {
      matchedA += 1;
    }
  }
  return matchedA / Math.min(linesA.length, linesB.length);
}

function evidenceCoveragePct(map: CareerMap): number {
  const profile = getCareerMapRoleProfile(map.primary.titleId);
  const required = profile?.requiredCapabilities ?? [];
  const signals = new Set(
    (map.evidenceLedger ?? []).flatMap((fact) => fact.signals.map((s) => s.toLowerCase())),
  );
  if (required.length && signals.size) {
    const matched = required.filter((cap) =>
      Array.from(signals).some((sig) => sig.includes(cap.split(" ")[0]) || cap.includes(sig.split(" ")[0])),
    ).length;
    const base = Math.round(((matched + Math.min(map.translations.length, 4)) / (required.length + 4)) * 100);
    return Math.min(95, Math.max(40, base));
  }
  // Fallback derived cleanly from grounded translation quotes vs gaps.
  const backed = map.translations.length;
  const gaps = map.gaps.length;
  return Math.min(92, Math.max(35, Math.round((backed / (backed + gaps)) * 100)));
}

function extractFactNumbers(text: string): string[] {
  return (text.match(/\b\d+(?:[.,]\d+)?%?\b/g) ?? []).map((n) => n.replace(/,/g, ""));
}

function hasStrongerQuantification(candidate: string, baseline: string): boolean {
  const numsC = extractFactNumbers(candidate);
  const numsB = extractFactNumbers(baseline);
  if (numsC.length > numsB.length) return true;
  if (numsC.length === numsB.length && candidate.length > baseline.length + 12) return true;
  return false;
}

export function compareCareerMaps(a: CareerMapComparisonInput, b: CareerMapComparisonInput): CareerMapComparison {
  const titleA = getCareerMapTitle(a.map.primary.titleId)?.title ?? a.map.primary.titleId;
  const titleB = getCareerMapTitle(b.map.primary.titleId)?.title ?? b.map.primary.titleId;
  const linesA = extractResumeFactLines(a.inputText);
  const linesB = extractResumeFactLines(b.inputText);
  const usedB = new Set<number>();
  const alignedFacts: FactAlignmentRow[] = [];
  const bestOfMerge: MergedBullet[] = [];
  const disagreements: string[] = [];

  for (const lineA of linesA) {
    let bestIdx = -1;
    let bestSim = 0;
    for (let j = 0; j < linesB.length; j += 1) {
      if (usedB.has(j)) continue;
      const sim = tokenSimilarity(lineA, linesB[j]);
      if (sim > bestSim) {
        bestSim = sim;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0 && bestSim >= 0.45) {
      usedB.add(bestIdx);
      const lineB = linesB[bestIdx];
      const numsA = extractFactNumbers(lineA);
      const numsB = extractFactNumbers(lineB);
      if (numsA.length && numsB.length && numsA.join("|") !== numsB.join("|")) {
        disagreements.push(
          `These two versions give different dates or figures ("${lineA.slice(0, 72)}" vs "${lineB.slice(0, 72)}"). Worth making consistent before you send either.`,
        );
      }
      const stronger =
        lineA.toLowerCase() === lineB.toLowerCase()
          ? "same"
          : hasStrongerQuantification(lineB, lineA)
            ? "B"
            : hasStrongerQuantification(lineA, lineB)
              ? "A"
              : "same";
      alignedFacts.push({ status: "both", textA: lineA, textB: lineB, strongerVersion: stronger });
      bestOfMerge.push({ source: stronger === "B" ? "B" : "A", text: stronger === "B" ? lineB : lineA });
    } else {
      alignedFacts.push({ status: "only_a", textA: lineA, textB: null, strongerVersion: "A" });
      if (bestOfMerge.length < 8) bestOfMerge.push({ source: "A", text: lineA });
    }
  }

  for (let j = 0; j < linesB.length; j += 1) {
    if (usedB.has(j)) continue;
    alignedFacts.push({ status: "only_b", textA: null, textB: linesB[j], strongerVersion: "B" });
    if (bestOfMerge.length < 10) bestOfMerge.push({ source: "B", text: linesB[j] });
  }

  if (a.map.person.yearsExperience && b.map.person.yearsExperience && a.map.person.yearsExperience !== b.map.person.yearsExperience) {
    disagreements.push(
      `Version A states "${a.map.person.yearsExperience}" of experience while Version B states "${b.map.person.yearsExperience}". Worth aligning before applying.`,
    );
  }

  const covA = evidenceCoveragePct(a.map);
  const covB = evidenceCoveragePct(b.map);
  const roleVerdict =
    titleA === titleB
      ? covB > covA
        ? `Both target ${titleA}, and Version B backs more of its requirements (${covB}% vs ${covA}%). Send Version B.`
        : covA > covB
          ? `Both target ${titleA}, and Version A backs more of its requirements (${covA}% vs ${covB}%). Send Version A.`
          : `Both versions match ${titleA} closely (${covA}% coverage). Use the merged bullet set below.`
      : `For ${titleA} roles, send Version A. For ${titleB} roles, send Version B.`;

  return {
    overlapScore: computeResumeOverlap(a.inputText, b.inputText),
    summaryA: {
      topTitle: titleA,
      fit: a.map.primary.fit,
      evidenceCount: a.map.translations.length,
      coveragePct: covA,
      strongestLine: a.map.translations[0]?.evidence ?? a.map.primary.whatCounted?.[0] ?? a.map.person.previousTitle,
      whatsMissing: a.map.gaps[0]?.gap ?? "Public proof artifact",
    },
    summaryB: {
      topTitle: titleB,
      fit: b.map.primary.fit,
      evidenceCount: b.map.translations.length,
      coveragePct: covB,
      strongestLine: b.map.translations[0]?.evidence ?? b.map.primary.whatCounted?.[0] ?? b.map.person.previousTitle,
      whatsMissing: b.map.gaps[0]?.gap ?? "Public proof artifact",
    },
    roleVerdict,
    alignedFacts: alignedFacts.slice(0, 14),
    bestOfMerge: bestOfMerge.slice(0, 8),
    disagreements: Array.from(new Set(disagreements)).slice(0, 4),
    scoreCaveat: "Scores reflect how well each version matches the role profile, not a prediction of callbacks.",
  };
}
