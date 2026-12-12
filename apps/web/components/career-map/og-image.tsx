import { StudioMark } from "@/lib/og/studio-identity";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import React from "react";
import { ImageResponse } from "next/og";
import { describeCareerMapRole, getCareerMapLine, type CareerMap } from "@aitutor/shared";
import { BRAND_NAME } from "@/lib/site";

/**
 * Share image for a career map (used by GET /api/og/map/[token]): 1200x630 PNG
 * with the posted title of the top match on a blue station and its line, in
 * the remap look. The person's previous title and field are private and are
 * never drawn. Maps that are not completed get the plain brand card.
 */

export const CAREER_MAP_OG_SIZE = { width: 1200, height: 630 };

const INK = "#13172B";
const MUTED = "#4A5268";
const COBALT = "#2245e8";
const COBALT_DEEP = "#1932aa";
const GROUND = "#f5f7fe";
const HAIRLINE = "#e0e4ee";

export type OgFont = { name: string; data: ArrayBuffer; weight: 500 | 600 | 700; style: "normal" };

// Both faces use static Latin WOFF files because next/og does not read
// variable WOFF2 files. Bundle them with the function using static paths.
// The root workspace also runs the renderer when exporting ad creative.
let fonts: Promise<OgFont[]> | undefined;
export function loadCareerMapOgFonts(): Promise<OgFont[]> {
  if (!fonts) {
    fonts = Promise.all([
      readFile(join(process.cwd(), "public/fonts/bricolage-grotesque-700.woff"))
        .catch(() => readFile(join(process.cwd(), "apps/web/public/fonts/bricolage-grotesque-700.woff"))),
      readFile(join(process.cwd(), "public/fonts/dm-sans-600.woff"))
        .catch(() => readFile(join(process.cwd(), "apps/web/public/fonts/dm-sans-600.woff"))),
    ]).then(([heading, body]): OgFont[] => [
      { name: "Bricolage Grotesque", data: Uint8Array.from(heading).buffer, weight: 700, style: "normal" },
      { name: "DM Sans", data: Uint8Array.from(body).buffer, weight: 600, style: "normal" },
    ]).catch(() => {
      fonts = undefined;
      return [];
    });
  }
  return fonts;
}

/** Where the title text starts: page padding (72) + station dot (34) + gap (22). */
export const CAREER_MAP_OG_TITLE_LEFT = 128;
/** The title should end at least this far from the right edge (the page padding is 72). */
export const CAREER_MAP_OG_TITLE_RIGHT_MARGIN = 120;
/**
 * Rough rendered width of one character of the title, as a share of the font
 * size (Outfit 700, letter-spacing -2). Calibrated on QA's measurement of the
 * live image ("Legal AI Operations Specialist", 30 characters at 76px, ended
 * at about x=1122: 0.436 em per character), plus headroom for wide letters.
 */
const OG_TITLE_EM_PER_CHAR = 0.47;

/** Steps the new title down by length so it ends with a comfortable margin. */
export function careerMapOgTitleSize(text: string): number {
  const length = text.trim().length;
  if (length <= 20) return 88;
  if (length <= 24) return 76;
  if (length <= 28) return 68;
  if (length <= 32) return 60;
  return 54;
}

/** Estimated x where the title ends, for tests and layout checks. */
export function estimateCareerMapOgTitleRight(text: string): number {
  return CAREER_MAP_OG_TITLE_LEFT + text.trim().length * careerMapOgTitleSize(text) * OG_TITLE_EM_PER_CHAR;
}

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <StudioMark />
      <div style={{ display: "flex", fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: 30, letterSpacing: -0.6, color: INK }}>{BRAND_NAME}</div>
    </div>
  );
}

/**
 * The element tree for a completed map, or null when the primary title is in
 * no catalog. Shows only the destination: the posted title (old maps with
 * retired ids resolve too), its line, the brand and the address. The person's
 * previous title and field are private and never drawn.
 */
export function careerMapOgElement(map: CareerMap): React.ReactElement | null {
  const role = describeCareerMapRole(map.primary);
  if (!role) return null;
  const title = role.postedTitle;
  const line = getCareerMapLine(role.line);
  const textLeft = CAREER_MAP_OG_TITLE_LEFT - 72;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: GROUND, fontFamily: "DM Sans", padding: "56px 72px 52px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Brand />
        <div style={{ display: "flex", fontWeight: 600, fontSize: 24, color: MUTED }}>Career map</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 22 }}>
        <div style={{ display: "flex", paddingLeft: textLeft, fontWeight: 600, fontSize: 30, color: COBALT_DEEP }}>Top match</div>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div style={{ display: "flex", flexShrink: 0, width: 34, height: 34, borderRadius: 17, background: "#ffbd17" }} />
          <div style={{ display: "flex", fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: careerMapOgTitleSize(title), lineHeight: 1.02, color: INK, letterSpacing: -2, maxWidth: CAREER_MAP_OG_SIZE.width - CAREER_MAP_OG_TITLE_LEFT - CAREER_MAP_OG_TITLE_RIGHT_MARGIN }}>{title}</div>
        </div>
        <div style={{ display: "flex", paddingLeft: textLeft }}>
          <div style={{ display: "flex", height: 10, width: 280, background: COBALT, borderRadius: 5 }} />
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 14, borderTop: `2px solid ${HAIRLINE}`, paddingTop: 26 }}>
        <div style={{ display: "flex", background: COBALT_DEEP, color: "#FFFFFF", fontWeight: 600, fontSize: 22, borderRadius: 10, padding: "8px 16px" }}>{`${line.label} line`}</div>
        <div style={{ display: "flex", flexGrow: 1 }} />
        <div style={{ display: "flex", fontSize: 22, fontWeight: 600, color: MUTED }}>myaiskilltutor.com/map</div>
      </div>
    </div>
  );
}

export function genericCareerMapOgElement(): React.ReactElement {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: GROUND, padding: "64px 72px", fontFamily: "DM Sans" }}>
      <Brand />
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: 84, lineHeight: 1.02, letterSpacing: -2.5, color: INK }}>Find your next job title.</div>
        <div style={{ display: "flex", fontSize: 30, color: MUTED }}>Four job matches in a free Career Map.</div>
      </div>
      <div style={{ display: "flex", height: 10, borderRadius: 5, background: COBALT, width: 360 }} />
    </div>
  );
}

/** Renders the PNG for a map (or the generic card when `map` is null or unusable). */
export async function renderCareerMapOgImage(map: CareerMap | null): Promise<ImageResponse> {
  const fonts = await loadCareerMapOgFonts();
  const element = map ? careerMapOgElement(map) : null;
  return new ImageResponse(element ?? genericCareerMapOgElement(), {
    ...CAREER_MAP_OG_SIZE,
    fonts: fonts.length ? fonts : undefined,
    headers: { "cache-control": element ? "public, max-age=3600, s-maxage=86400" : "public, max-age=300" },
  });
}
