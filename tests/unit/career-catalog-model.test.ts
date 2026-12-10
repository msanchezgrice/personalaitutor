import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { ALL_CAREER_MAP_TITLE_IDS, getLegacyCareerMapTitle } from "../../packages/shared/src/career-map";
import { CAREER_PATHS } from "../../packages/shared/src/matrix";
import {
  CAREER_FIELDS,
  CAREER_PATH_IDS,
  CAREER_ROLE_FAMILIES,
  COUNTS_SNAPSHOT,
  LIVE_FAMILY_IDS,
  getFamily,
  getTitleCount,
  isOfferable,
  isThin,
  normalizeTitle,
  postedTitles,
  resolveFamilyId,
  type CareerRoleFamily,
} from "../../packages/shared/src/career-catalog";

const SEED_PATH = path.resolve(__dirname, "../../docs/planning/2026-12-10-career-catalog-research/catalog-seed.json");
const LINE_IDS = ["growth", "product", "evals", "operations", "creative"];

/** Posted strings the seed listed under two families; each is kept once (see the family files). */
const SEED_DUPLICATES_RESOLVED: Record<string, { keptIn: string; droppedFrom: string }> = {
  "Benefits Specialist": { keptIn: "hris-analyst", droppedFrom: "eligibility-specialist" },
  "Technical Support Specialist": { keptIn: "it-support-specialist", droppedFrom: "customer-support-specialist" },
  "Content Designer": { keptIn: "product-designer", droppedFrom: "technical-writer" },
};

type SeedFamily = {
  id: string;
  field: string;
  headline: string;
  alsoPostedAs: { title: string; postings30d: number }[];
  kind: string;
  reach: string;
  baseFamily: string | null;
  legacyIds: string[];
};
type Seed = { checkedAt: string; source: string; families: SeedFamily[]; counts: Record<string, number> };

describe("catalog shape", () => {
  test("ids are unique, kebab-case and listed in LIVE_FAMILY_IDS", () => {
    const ids = CAREER_ROLE_FAMILIES.map((family) => family.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect([...LIVE_FAMILY_IDS]).toEqual(ids);
    expect(CAREER_ROLE_FAMILIES.length).toBe(133);
  });

  test("every family uses a known field, line and learning path", () => {
    const fields = new Set<string>(CAREER_FIELDS.map((field) => field.id));
    for (const family of CAREER_ROLE_FAMILIES) {
      expect(fields.has(family.field), family.id).toBe(true);
      expect(LINE_IDS, family.id).toContain(family.line);
      expect(CAREER_PATH_IDS as readonly string[], family.id).toContain(family.careerPathId);
    }
  });

  test("CAREER_PATH_IDS mirrors matrix CAREER_PATHS", () => {
    expect([...CAREER_PATH_IDS].sort()).toEqual(CAREER_PATHS.map((entry) => entry.id).sort());
  });

  test("every field file keeps the identical object shape", () => {
    const required = [
      "id", "field", "headline", "alsoPostedAs", "kind", "reach", "contentStatus", "blurb", "line", "careerPathId",
      "signals", "sourceBackgrounds", "coreCapabilities", "typicalGaps", "taskVocabulary", "newsTerms", "legacyIds",
    ];
    const optional = ["baseFamilyId", "barrier", "blsSocCode", "blsOccupationTitle", "honestObstacleNote"];
    for (const family of CAREER_ROLE_FAMILIES) {
      const keys = Object.keys(family);
      for (const key of required) expect(keys, `${family.id} missing ${key}`).toContain(key);
      for (const key of keys) expect([...required, ...optional], `${family.id} has unknown key ${key}`).toContain(key);
      expect(["draft", "ready"]).toContain(family.contentStatus);
    }
  });

  test("baseFamilyId points at an existing, different family", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      if (!family.baseFamilyId) continue;
      expect(getFamily(family.baseFamilyId), `${family.id} -> ${family.baseFamilyId}`).not.toBeNull();
      expect(family.baseFamilyId).not.toBe(family.id);
    }
  });

  test("signals are lowercase and BLS codes look like SOC codes", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      for (const signal of family.signals) expect(signal, family.id).toBe(signal.toLowerCase());
      if (family.blsSocCode) expect(family.blsSocCode).toMatch(/^\d{2}-\d{4}$/);
    }
  });
});

describe("posted titles and counts (derived rules)", () => {
  test("every live family headline has a snapshot count of at least 25", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      const count = getTitleCount(family.headline);
      expect(count, family.headline).not.toBeNull();
      expect(count!.count, family.headline).toBeGreaterThanOrEqual(25);
      expect(isOfferable(family)).toBe(true);
    }
  });

  test("families whose headline count is 25-99 are flagged thin", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      const count = getTitleCount(family.headline)!.count;
      expect(isThin(family), family.id).toBe(count >= 25 && count <= 99);
    }
    expect(isThin(getFamily("ai-governance-manager")!)).toBe(true);
    expect(isThin(getFamily("ai-trainer")!)).toBe(false);
  });

  test("no headline or posted string appears in two families (even after normalisation)", () => {
    const owner = new Map<string, string>();
    for (const family of CAREER_ROLE_FAMILIES) {
      const own = new Set<string>();
      for (const title of [family.headline, ...family.alsoPostedAs]) {
        expect(own.has(title.toLowerCase()), `${title} listed twice in ${family.id}`).toBe(false);
        own.add(title.toLowerCase());
        // "Senior Accountant" and "Accountant" share a key inside one family; across families keys must differ.
        const key = normalizeTitle(title);
        const previous = owner.get(key);
        expect(previous === undefined || previous === family.id, `"${title}" collides with ${previous} in ${family.id}`).toBe(true);
        owner.set(key, family.id);
      }
    }
  });

  test("seed duplicates are kept in the family where they fit and only there", () => {
    for (const [title, { keptIn, droppedFrom }] of Object.entries(SEED_DUPLICATES_RESOLVED)) {
      expect(getFamily(keptIn)!.alsoPostedAs).toContain(title);
      expect(getFamily(droppedFrom)!.alsoPostedAs).not.toContain(title);
    }
  });

  test("every posted string has a snapshot count", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      for (const title of family.alsoPostedAs) expect(getTitleCount(title), `${family.id}: ${title}`).not.toBeNull();
    }
  });

  test("postedTitles drops strings under 10 postings at read time", () => {
    const governance = getFamily("ai-governance-manager")!;
    expect(governance.alsoPostedAs).toContain("AI Governance Specialist"); // 9 in the snapshot
    const shown = postedTitles(governance).map((entry) => entry.title);
    expect(shown).not.toContain("AI Governance Specialist");
    expect(shown).toContain("AI Governance Analyst"); // exactly 10
    for (const family of CAREER_ROLE_FAMILIES) {
      for (const entry of postedTitles(family)) expect(entry.count, `${family.id}: ${entry.title}`).toBeGreaterThanOrEqual(10);
    }
  });

  test("the snapshot carries its date and source", () => {
    expect(COUNTS_SNAPSHOT.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(COUNTS_SNAPSHOT.source.length).toBeGreaterThan(10);
    expect(Object.keys(COUNTS_SNAPSHOT.counts).length).toBeGreaterThan(100);
  });
});

describe("legacy ids (back-compat)", () => {
  test("there are 83 legacy ids and every one resolves", () => {
    expect(ALL_CAREER_MAP_TITLE_IDS.length).toBe(83);
    for (const id of ALL_CAREER_MAP_TITLE_IDS) {
      const resolved = resolveFamilyId(id);
      expect(resolved, id).not.toBeNull();
    }
  });

  test("each legacy id is either a live id or listed in exactly one family's legacyIds", () => {
    const live = new Set(LIVE_FAMILY_IDS);
    for (const id of ALL_CAREER_MAP_TITLE_IDS) {
      const owners = CAREER_ROLE_FAMILIES.filter((family) => family.legacyIds.includes(id));
      if (live.has(id)) {
        expect(owners.every((family) => family.id === id), id).toBe(true);
      } else {
        expect(owners.length, id).toBe(1);
      }
    }
  });

  test("legacyIds only name ids from the old catalogs", () => {
    const old = new Set(ALL_CAREER_MAP_TITLE_IDS);
    for (const family of CAREER_ROLE_FAMILIES) {
      for (const id of family.legacyIds) expect(old.has(id), `${family.id}: ${id}`).toBe(true);
    }
  });

  test("a live id is not retired; a retired id reports its old title from the old catalog", () => {
    expect(resolveFamilyId("ai-trainer")).toEqual({ family: getFamily("ai-trainer"), retired: false });
    const retired = resolveFamilyId("model-evaluator")!;
    expect(retired.family.id).toBe("ai-trainer");
    expect(retired.retired).toBe(true);
    expect(retired.legacyTitle).toBe(getLegacyCareerMapTitle("model-evaluator")!.title);
    expect(retired.legacyTitle).toBe("Model Evaluator");
    const broad = resolveFamilyId("ap-ar-process-automation-specialist")!;
    expect(broad.family.id).toBe("accounts-payable-specialist");
    expect(broad.legacyTitle).toBe("AP/AR Process Automation Specialist");
    expect(resolveFamilyId("not-a-real-id")).toBeNull();
    expect(resolveFamilyId("")).toBeNull();
  });
});

const seedExists = fs.existsSync(SEED_PATH);
describe.skipIf(!seedExists)("seed-fixed properties match catalog-seed.json", () => {
  const seed: Seed = seedExists ? (JSON.parse(fs.readFileSync(SEED_PATH, "utf8")) as Seed) : { checkedAt: "", source: "", families: [], counts: {} };

  test("same families, in seed order", () => {
    expect(CAREER_ROLE_FAMILIES.map((family) => family.id)).toEqual(seed.families.map((family) => family.id));
  });

  test("field, headline, alsoPostedAs, kind, reach, baseFamilyId and legacyIds are unchanged", () => {
    for (const entry of seed.families) {
      const family = getFamily(entry.id) as CareerRoleFamily;
      expect(family.field).toBe(entry.field);
      expect(family.headline).toBe(entry.headline);
      const expectedAlso = entry.alsoPostedAs
        .map((item) => item.title)
        .filter((title) => SEED_DUPLICATES_RESOLVED[title]?.droppedFrom !== entry.id);
      expect(family.alsoPostedAs, entry.id).toEqual(expectedAlso);
      expect(family.kind).toBe(entry.kind);
      expect(family.reach).toBe(entry.reach);
      expect(family.baseFamilyId ?? null).toBe(entry.baseFamily);
      expect(family.legacyIds).toEqual(entry.legacyIds);
    }
  });

  test("the snapshot equals the seed counts (regenerate with scripts/career-catalog/build-counts-snapshot.mjs)", () => {
    expect(COUNTS_SNAPSHOT.checkedAt).toBe(seed.checkedAt);
    expect(COUNTS_SNAPSHOT.source).toBe(seed.source);
    expect(COUNTS_SNAPSHOT.counts).toEqual(seed.counts);
  });
});
