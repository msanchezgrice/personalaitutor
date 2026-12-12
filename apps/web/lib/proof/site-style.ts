/**
 * Site styles for a learner's public page (/u/{handle}). The page belongs to
 * the learner, so it does not have to look like My AI Skill Tutor: six styles
 * share one content structure and one component tree, and differ only by the
 * CSS variables below plus a few layout switches in site-page.module.css
 * (keyed on `data-site-style`).
 *
 * Pure module (no React, no server-only): the public page, the editors, the
 * /u/demo switcher and the contrast unit test all read the same tokens, so
 * what the test checks is what the page paints.
 */

export type SiteStyle = "plain" | "ledger" | "night" | "signal" | "grid" | "studio";
export type SiteAccent = "green" | "blue" | "violet" | "red" | "amber" | "slate";

export const SITE_STYLE_IDS: readonly SiteStyle[] = ["plain", "ledger", "night", "signal", "grid", "studio"];
export const SITE_ACCENT_IDS: readonly SiteAccent[] = ["green", "blue", "violet", "red", "amber", "slate"];

export const DEFAULT_SITE_STYLE: SiteStyle = "plain";
export const DEFAULT_SITE_ACCENT: SiteAccent = "blue";

export type SiteStyleMeta = { id: SiteStyle; label: string; description: string };

export const SITE_STYLES: readonly SiteStyleMeta[] = [
  { id: "plain", label: "Plain", description: "White page, neutral type, hairline rules. Reads like a clean résumé." },
  { id: "ledger", label: "Ledger", description: "Warm paper and serif headings. A classic résumé feel." },
  { id: "night", label: "Night", description: "Dark page, light type and one accent colour." },
  { id: "signal", label: "Signal", description: "A solid colour band at the top with large white type." },
  { id: "grid", label: "Grid", description: "Technical look with mono labels and ruled lines. Suits engineering and trades." },
  { id: "studio", label: "Studio", description: "Large display type and generous space. A portfolio feel." },
];

export const SITE_ACCENTS: ReadonlyArray<{ id: SiteAccent; label: string }> = [
  { id: "green", label: "Green" },
  { id: "blue", label: "Blue" },
  { id: "violet", label: "Violet" },
  { id: "red", label: "Red" },
  { id: "amber", label: "Amber" },
  { id: "slate", label: "Slate" },
];

export function isSiteStyle(value: unknown): value is SiteStyle {
  return typeof value === "string" && (SITE_STYLE_IDS as readonly string[]).includes(value);
}

export function isSiteAccent(value: unknown): value is SiteAccent {
  return typeof value === "string" && (SITE_ACCENT_IDS as readonly string[]).includes(value);
}

export function normalizeSiteStyle(value: unknown, fallback: SiteStyle = DEFAULT_SITE_STYLE): SiteStyle {
  return isSiteStyle(value) ? value : fallback;
}

export function normalizeSiteAccent(value: unknown, fallback: SiteAccent = DEFAULT_SITE_ACCENT): SiteAccent {
  return isSiteAccent(value) ? value : fallback;
}

/**
 * The three older Website Builder themes, mapped to the closest style so a
 * learner who picked one keeps a similar look. Only used when no style was
 * ever saved.
 */
export function siteStyleFromLegacyTheme(theme: unknown): { style: SiteStyle; accent: SiteAccent } | null {
  if (theme === "warm-editorial") return { style: "ledger", accent: "red" };
  if (theme === "studio-dark") return { style: "night", accent: "green" };
  if (theme === "executive-clean") return { style: "plain", accent: "blue" };
  return null;
}

/** Accent colours on a light page (white text on them passes 4.5:1). */
const ACCENT_LIGHT: Record<SiteAccent, string> = {
  green: "#0f6b4e",
  blue: "#2245e8",
  violet: "#6d28d9",
  red: "#b91c1c",
  amber: "#92400e",
  slate: "#334155",
};

/** Accent colours on the Night page (dark text on them passes 4.5:1). */
const ACCENT_DARK: Record<SiteAccent, string> = {
  green: "#6ee7b7",
  blue: "#93c5fd",
  violet: "#c4b5fd",
  red: "#fca5a5",
  amber: "#fcd34d",
  slate: "#cbd5e1",
};

export type SiteStylePalette = {
  bg: string;
  surface: string;
  ink: string;
  body: string;
  muted: string;
  hairline: string;
  border: string;
  /** Links and the title under the name. */
  accent: string;
  buttonBg: string;
  buttonInk: string;
  bandBg: string;
  bandInk: string;
  dark: boolean;
};

const SANS = 'var(--reading, "DM Sans"), system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SERIF = 'var(--font-ps-serif, "Source Serif 4"), Georgia, "Times New Roman", serif';
const PLEX_SANS = 'var(--font-ps-plex-sans, "IBM Plex Sans"), "DM Sans", system-ui, sans-serif';
const PLEX_MONO = 'var(--font-ps-plex-mono, "IBM Plex Mono"), ui-monospace, "SFMono-Regular", Menlo, monospace';
const GROTESK = 'var(--font-ps-grotesk, "Space Grotesk"), "DM Sans", system-ui, sans-serif';

type StyleBase = Omit<SiteStylePalette, "accent" | "buttonBg" | "buttonInk" | "bandBg" | "bandInk"> & {
  fonts: { display: string; text: string; label: string };
  radius: string;
};

const BASES: Record<SiteStyle, StyleBase> = {
  plain: {
    bg: "#ffffff",
    surface: "#ffffff",
    ink: "#111111",
    body: "#363636",
    muted: "#5c5c5c",
    hairline: "#e6e6e6",
    border: "#cccccc",
    dark: false,
    fonts: { display: SANS, text: SANS, label: SANS },
    radius: "8px",
  },
  ledger: {
    bg: "#f7f3ea",
    surface: "#fbf8f1",
    ink: "#2a2118",
    body: "#463b2f",
    muted: "#665846",
    hairline: "#e2d9c6",
    border: "#cbbfa6",
    dark: false,
    fonts: { display: SERIF, text: SANS, label: SANS },
    radius: "4px",
  },
  night: {
    bg: "#0f1214",
    surface: "#171b1e",
    ink: "#f1f3f2",
    body: "#cdd3d0",
    muted: "#a1aaa5",
    hairline: "#272d31",
    border: "#3c454a",
    dark: true,
    fonts: { display: SANS, text: SANS, label: SANS },
    radius: "8px",
  },
  signal: {
    bg: "#fafafa",
    surface: "#ffffff",
    ink: "#121417",
    body: "#3a3f45",
    muted: "#5b6168",
    hairline: "#e4e6e8",
    border: "#c9cdd1",
    dark: false,
    fonts: { display: SANS, text: SANS, label: SANS },
    radius: "8px",
  },
  grid: {
    bg: "#fbfbf9",
    surface: "#ffffff",
    ink: "#0d0d0d",
    body: "#33363a",
    muted: "#55595e",
    hairline: "#d6d9dc",
    border: "#a9aeb3",
    dark: false,
    fonts: { display: PLEX_SANS, text: PLEX_SANS, label: PLEX_MONO },
    radius: "0px",
  },
  studio: {
    bg: "#ffffff",
    surface: "#ffffff",
    ink: "#0a0a0a",
    body: "#333333",
    muted: "#595959",
    hairline: "#ebebeb",
    border: "#cfcfcf",
    dark: false,
    fonts: { display: GROTESK, text: SANS, label: SANS },
    radius: "999px",
  },
};

export function siteStylePalette(style: SiteStyle, accent: SiteAccent): SiteStylePalette {
  const base = BASES[style] ?? BASES[DEFAULT_SITE_STYLE];
  const accentColor = base.dark ? ACCENT_DARK[accent] : ACCENT_LIGHT[accent];
  const buttonBg = style === "plain" ? base.ink : accentColor;
  const buttonInk = base.dark ? base.bg : "#ffffff";
  return {
    bg: base.bg,
    surface: base.surface,
    ink: base.ink,
    body: base.body,
    muted: base.muted,
    hairline: base.hairline,
    border: base.border,
    dark: base.dark,
    accent: accentColor,
    buttonBg,
    buttonInk,
    bandBg: base.dark ? base.surface : ACCENT_LIGHT[accent],
    bandInk: base.dark ? base.ink : "#ffffff",
  };
}

/**
 * CSS custom properties for the page root. The `--rm-*` tokens are re-pointed
 * too, so the shared sections that come from other workstreams (live tool,
 * badges, voice model) pick up the person's style.
 */
export function siteStyleVars(style: SiteStyle, accent: SiteAccent): Record<string, string> {
  const base = BASES[style] ?? BASES[DEFAULT_SITE_STYLE];
  const p = siteStylePalette(style, accent);
  return {
    "--ps-bg": p.bg,
    "--ps-surface": p.surface,
    "--ps-ink": p.ink,
    "--ps-body": p.body,
    "--ps-muted": p.muted,
    "--ps-hairline": p.hairline,
    "--ps-border": p.border,
    "--ps-accent": p.accent,
    "--ps-button-bg": p.buttonBg,
    "--ps-button-ink": p.buttonInk,
    "--ps-band-bg": p.bandBg,
    "--ps-band-ink": p.bandInk,
    "--ps-font-display": base.fonts.display,
    "--ps-font-text": base.fonts.text,
    "--ps-font-label": base.fonts.label,
    "--ps-radius": base.radius,
    "--rm-ground": p.bg,
    "--rm-surface": p.surface,
    "--rm-ink": p.ink,
    "--rm-ink-2": p.ink,
    "--rm-body": p.body,
    "--rm-muted": p.muted,
    "--rm-faint": p.muted,
    "--rm-hairline": p.hairline,
    "--rm-border": p.border,
    "--rm-green": p.accent,
    "--rm-green-deep": p.accent,
    "--rm-green-ink": p.accent,
    "--rm-green-wash": `color-mix(in srgb, ${p.accent} 8%, ${p.surface})`,
    "--rm-green-tint": `color-mix(in srgb, ${p.accent} 16%, ${p.surface})`,
    "--rm-display": base.fonts.display,
    "--rm-text": base.fonts.text,
    colorScheme: p.dark ? "dark" : "light",
  };
}

// --- contrast (WCAG 2.x) ----------------------------------------------------------

function channel(value: number) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((ch) => ch + ch).join("") : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/** Every text-on-colour pair the page paints for a style and accent. */
export function siteStyleContrastPairs(style: SiteStyle, accent: SiteAccent): Array<{ name: string; fg: string; bg: string }> {
  const p = siteStylePalette(style, accent);
  const pairs = [
    { name: "ink on page", fg: p.ink, bg: p.bg },
    { name: "body on page", fg: p.body, bg: p.bg },
    { name: "muted on page", fg: p.muted, bg: p.bg },
    { name: "muted on surface", fg: p.muted, bg: p.surface },
    { name: "accent on page", fg: p.accent, bg: p.bg },
    { name: "accent on surface", fg: p.accent, bg: p.surface },
    { name: "button text", fg: p.buttonInk, bg: p.buttonBg },
    { name: "ink on secondary button", fg: p.ink, bg: p.surface },
  ];
  if (style === "signal") pairs.push({ name: "band text", fg: p.bandInk, bg: p.bandBg });
  return pairs;
}
