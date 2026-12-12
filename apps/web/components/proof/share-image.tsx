import { StudioMark } from "@/lib/og/studio-identity";
import React from "react";
import { ImageResponse } from "next/og";
import { loadCareerMapOgFonts } from "@/components/career-map/og-image";
import { BRAND_NAME } from "@/lib/site";

/**
 * Share images (1200x630 PNG) for a learner's public profile and project
 * pages, in the same look as the build log and career map cards. They show
 * only what the public page shows: name, public title, project title and one
 * line. Never the learner's private "before -> now" title pair.
 */

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

const INK = "#13172B";
const MUTED = "#4A5268";
const COBALT = "#2245e8";
const COBALT_DEEP = "#1932aa";
const GROUND = "#f5f7fe";
const HAIRLINE = "#e0e4ee";

export function clipShareText(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function headingSize(text: string, sizes: { short: number; medium: number; long: number; longest: number }) {
  const length = text.length;
  if (length <= 22) return sizes.short;
  if (length <= 36) return sizes.medium;
  if (length <= 60) return sizes.long;
  return sizes.longest;
}

function Brand({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <StudioMark />
        <div style={{ display: "flex", fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: 30, letterSpacing: -0.6, color: INK }}>{BRAND_NAME}</div>
      </div>
      <div style={{ display: "flex", fontWeight: 600, fontSize: 24, color: MUTED }}>{label}</div>
    </div>
  );
}

function Footer({ url }: { url: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24, borderTop: `2px solid ${HAIRLINE}`, paddingTop: 26 }}>
      <div style={{ display: "flex", height: 10, width: 120, borderRadius: 5, background: COBALT, flexShrink: 0 }} />
      <div style={{ display: "flex", flexGrow: 1 }} />
      <div style={{ display: "flex", fontSize: 22, fontWeight: 600, color: MUTED }}>{url}</div>
    </div>
  );
}

export function profileShareImageElement(input: { name: string; title: string; url: string }): React.ReactElement {
  const name = clipShareText(input.name, 48);
  const title = clipShareText(input.title, 80);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: GROUND, fontFamily: "DM Sans", padding: "56px 72px 52px" }}>
      <Brand label="Proof of work" />
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 22 }}>
        <div style={{ display: "flex", fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: headingSize(name, { short: 96, medium: 80, long: 64, longest: 56 }), lineHeight: 1.04, letterSpacing: -2, color: INK, maxWidth: 1056 }}>
          {name}
        </div>
        {title ? (
          <div style={{ display: "flex", fontWeight: 600, fontSize: title.length > 48 ? 34 : 42, lineHeight: 1.2, color: COBALT_DEEP, maxWidth: 1056 }}>{title}</div>
        ) : null}
      </div>
      <Footer url={clipShareText(input.url, 70)} />
    </div>
  );
}

export function projectShareImageElement(input: { title: string; line: string; builder: string; url: string }): React.ReactElement {
  const title = clipShareText(input.title, 90);
  const line = clipShareText(input.line, 150);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: GROUND, fontFamily: "DM Sans", padding: "56px 72px 52px" }}>
      <Brand label="Project" />
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: 22 }}>
        <div style={{ display: "flex", fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: headingSize(title, { short: 84, medium: 72, long: 60, longest: 50 }), lineHeight: 1.06, letterSpacing: -1.5, color: INK, maxWidth: 1056 }}>
          {title}
        </div>
        {line ? <div style={{ display: "flex", fontSize: 30, lineHeight: 1.35, color: MUTED, maxWidth: 1000 }}>{line}</div> : null}
        {input.builder ? (
          <div style={{ display: "flex", fontSize: 28, fontWeight: 600, color: COBALT_DEEP, maxWidth: 1056 }}>{clipShareText(input.builder, 70)}</div>
        ) : null}
      </div>
      <Footer url={clipShareText(input.url, 70)} />
    </div>
  );
}

/**
 * Renders a share image to PNG bytes; fonts load from Google Fonts and fall
 * back to the built-in font on any failure. The image is drawn here, not
 * while the response streams, so a drawing failure throws to the caller and
 * can never go out as a cacheable 200 with a broken body.
 */
export async function renderShareImage(element: React.ReactElement): Promise<Response> {
  const fonts = await loadCareerMapOgFonts();
  const drawn = new ImageResponse(element, { ...SHARE_IMAGE_SIZE, fonts: fonts.length ? fonts : undefined });
  const png = await drawn.arrayBuffer();
  if (!png.byteLength) throw new Error("SHARE_IMAGE_EMPTY");
  return new Response(png, {
    status: 200,
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=300, s-maxage=300",
      "x-content-type-options": "nosniff",
    },
  });
}
