import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { HEADLINE_MIN_POSTINGS, POSTED_AS_MIN_POSTINGS, findFamilyByTitle, getTitleCount, normalizeTitle } from "@aitutor/shared";
import { AD_LANDINGS } from "@/lib/ad-landings";

/**
 * Every example route in the archived ad images or a current /lp page, checked against the
 * career catalog the same way as tests/unit/remapped-catalog-backing.test.ts:
 * the new title is a catalog title at or above the headline floor, and the old
 * title is one of that family's listed source backgrounds.
 *
 * Listed backgrounds are editorial (written by model agents when the catalog
 * was built, 2026-12-10), not posting data. No posting sample backs any route
 * here (2026-12-11). KNOWN_UNLISTED are the routes that fail even the listed
 * check; they stay for the owner to decide. A fixed route must come off the
 * list, and a new route may not join it.
 */
type Route = { where: string; from: string; to: string };

const root = path.resolve(__dirname, "../..");
const controlSpec = JSON.parse(readFileSync(path.join(root, "thoughts/shared/design/ads-2026-12/specs/career-map-c.json"), "utf8")) as {
  patches: Array<{ lines?: Array<{ text: string }> }>;
};
const routeAdSpec = JSON.parse(readFileSync(path.join(root, "thoughts/shared/design/ads-2026-12/specs/career-map-a.json"), "utf8")) as typeof controlSpec;

/** Archived round 1 control in thoughts/shared/design/ads-2026-12. The current Career Map C uses no historical route pairs. Left labels are in the base image, not the spec. */
const CONTROL_ROWS: Route[] = [
  { where: "career-map-c", from: "QA Tester", to: "Product Analyst" },
  { where: "career-map-c", from: "Recruiter", to: "AI Trainer" },
  { where: "career-map-c", from: "Copywriter", to: "Content Manager" },
  { where: "career-map-c", from: "Concept Artist", to: "Graphic Designer" },
];

const ROUTES: Route[] = [
  ...CONTROL_ROWS,
  { where: "career-map-a", from: "Growth Marketing Manager", to: "Go-to-Market Engineer" },
  ...AD_LANDINGS.flatMap((landing) => (landing.proof?.kind === "route" ? [{ where: `lp ${landing.id} + 2026-12b ad`, from: landing.proof.from, to: landing.proof.to }] : [])),
  ...["Instructional Designer", "Customer Success Manager", "AI Trainer"].map((to) => ({ where: "teacher-careers-after", from: "Teacher", to })),
];

const KNOWN_UNLISTED: Record<string, string> = {
  "Recruiter -> AI Trainer": "career-map-c row 2: Recruiter is not a listed background for AI Trainer",
  "Copywriter -> Content Manager": "career-map-c row 3: Copywriter is a posted-as title of Content Manager, not a listed background",
  "Concept Artist -> Graphic Designer": "career-map-c row 4: Concept Artist is not a listed background for Graphic Designer",
};

const key = (route: Route) => `${route.from} -> ${route.to}`;
const familyOf = (title: string) => findFamilyByTitle(title)?.family ?? null;
const listed = (route: Route) => familyOf(route.to)?.sourceBackgrounds.some((source) => normalizeTitle(source) === normalizeTitle(route.from)) ?? false;

describe("ad and /lp example routes are backed by the career catalog", () => {
  test("the route list matches what the images and pages show", () => {
    const controlTexts = controlSpec.patches.flatMap((patch) => patch.lines ?? []).map((line) => line.text);
    // Rows 1, 3 and 4 were re-lettered over the base image; row 2 (AI Trainer) is the base image's own text.
    expect(controlTexts).toEqual(["Product Analyst", "Content Manager", "Graphic Designer"]);
    expect(routeAdSpec.patches.flatMap((patch) => patch.lines ?? []).map((line) => line.text)).toContain("Growth Marketing Manager");
    const lpRoutes = ROUTES.filter((route) => route.where.startsWith("lp ")).map(key);
    expect(lpRoutes).toEqual(["Store Manager -> Operations Manager", "Customer Service Representative -> Customer Success Manager"]);
  });

  test("every new title is a catalog title with a posting count at its floor", () => {
    for (const route of ROUTES) {
      expect(familyOf(route.to), key(route)).not.toBeNull();
      const floor = route.where === "teacher-careers-after" ? POSTED_AS_MIN_POSTINGS : HEADLINE_MIN_POSTINGS;
      expect(getTitleCount(route.to)?.count ?? 0, key(route)).toBeGreaterThanOrEqual(floor);
    }
  });

  test("old titles not listed as a background are exactly the known list", () => {
    const unlisted = ROUTES.filter((route) => !listed(route)).map(key).sort();
    expect(unlisted).toEqual(Object.keys(KNOWN_UNLISTED).sort());
  });
});
