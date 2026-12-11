import { describe, expect, test } from "vitest";
import { CAREER_MAP_STARTER_CHIPS } from "@aitutor/shared";
import { careerMapLandingContext, starterChipFromParam } from "@/components/career-map/input-helpers";

/** /map?from=lp&lp=<ad id>&chip=<starter chip id>: an ad page's CTA pre-applies its chip and names itself. */
describe("starter chip from the URL", () => {
  test("a known chip id resolves to that chip", () => {
    for (const chip of CAREER_MAP_STARTER_CHIPS) expect(starterChipFromParam(chip.id)).toBe(chip);
  });

  test("unknown or empty values resolve to nothing", () => {
    expect(starterChipFromParam(null)).toBeNull();
    expect(starterChipFromParam("")).toBeNull();
    expect(starterChipFromParam("<script>")).toBeNull();
  });
});

describe("landing context for career_map_started", () => {
  test("carries lp and chip ids, bounded and only from known shapes", () => {
    expect(careerMapLandingContext({ lp: "map-route-store-ops", chip: "ops-logistics" })).toEqual({ lp: "map-route-store-ops", chip: "ops-logistics" });
    expect(careerMapLandingContext({ lp: null, chip: "nope" })).toEqual({ lp: null, chip: null });
    expect(careerMapLandingContext({ lp: "x".repeat(200), chip: null }).lp).toHaveLength(80);
    expect(careerMapLandingContext({ lp: "a b<c>", chip: null }).lp).toBeNull();
  });
});
