import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { test, vi } from "vitest";
import { AD_2026_12B_IDS, type AdFormat } from "@/lib/ad-creatives-2026-12b";
import { GET as adImage } from "@/app/api/og/ad/[id]/route";
import { loadCareerMapOgFonts } from "@/components/career-map/og-image";

/**
 * Exports the 2026-12b ad images (apps/web/lib/ad-creatives-2026-12b.tsx) as
 * PNGs to apps/web/public/ads/2026-12b/<id>-feed.png and <id>-story.png,
 * through the /api/og/ad/<id>?format=... route itself. Counts and dates come from
 * the counts snapshot at run time: re-run when counts change, then re-upload.
 * Not part of `pnpm test` (tests/unit only). Needs network for Google Fonts
 * (Outfit, Inter) and stops without them.
 *
 *   pnpm ads:export-2026-12b            (all ads)
 *   ADS=count-ops-manager pnpm ads:export-2026-12b
 */

vi.stubGlobal("React", React);

const outDir = path.resolve(__dirname, "../../apps/web/public/ads/2026-12b");

test("export 2026-12b ad PNGs", async () => {
  const selected = process.env.ADS ? process.env.ADS.split(",").map((id) => id.trim()) : AD_2026_12B_IDS;
  const fonts = await loadCareerMapOgFonts();
  if (fonts.length < 3) throw new Error("FONTS_NOT_LOADED: run with network access (Google Fonts)");
  mkdirSync(outDir, { recursive: true });
  for (const id of selected) {
    for (const format of ["feed", "story"] as AdFormat[]) {
      const res = await adImage(new Request(`http://localhost/api/og/ad/${id}?format=${format}`), { params: Promise.resolve({ id }) });
      if (res.status !== 200) throw new Error(`AD_NOT_RENDERABLE:${id}:${format} (unknown id or a count under its floor)`);
      const png = await res.arrayBuffer();
      writeFileSync(path.join(outDir, `${id}-${format}.png`), Buffer.from(png));
      console.log(`${id}-${format}.png ${png.byteLength} bytes`);
    }
  }
}, 120_000);
