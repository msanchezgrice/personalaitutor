/**
 * Fonts for the learner site styles (lib/proof/site-style.ts): Ledger uses
 * Source Serif 4, Grid uses IBM Plex Sans and Mono, Studio uses Space Grotesk.
 * They load from Google Fonts with a plain stylesheet link, the same way the
 * root layout loads Inter and Outfit (the content security policy already
 * allows it). next/font/google does not build here under Turbopack. The style
 * tokens name each family directly and keep system fallbacks behind it.
 */
export const SITE_FONT_STYLESHEET_HREF =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400;600&family=Source+Serif+4:ital,wght@0,400;0,600;1,400;1,600&family=Space+Grotesk:wght@500;600&display=swap";

/** Kept for the page props; the families are referenced by name, so no class is needed. */
export const SITE_FONT_CLASSNAME = "";
