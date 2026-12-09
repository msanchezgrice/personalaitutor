# Model Lab video ads and film v2 (2026-12-08)

Sources for the videos in `apps/web/public/video/`.

- `ad.html?ad=interview|versus|steps&fmt=story|feed` draws the three Model Lab ads
  (story 1080x1920, feed 1080x1350). Copy follows `apps/web/lib/ad-landings.ts`.
- `film.html?seg=logo|model|profile|end` draws the four patches laid over the
  original film: the new logo mark, the extended model scene (loss curve, base
  vs tuned), the small model card in the profile scene, and the end card.
- `render.js <html> <out.mp4> <w> <h> <seconds> 30 "<query>"` films a page frame
  by frame with Playwright and pipes it to ffmpeg. `shot.js` saves single frames.
- Fonts: `@fontsource/outfit` and `@fontsource/inter` (copy the woff2 files to `fonts/`).
  `logo-mark.svg` is `apps/web/public/assets/branding/logo-mark.svg`.

Film v2 keeps the original narration. Eight seconds were added after "A model
tuned on her own campaigns": the picture is new, and the music under it is the
original bed (separated from the narration) looped twice with crossfades. The
old "1,200 of her launch emails" line is gone everywhere it was legible.

Honesty notes: Maya and her studio are fictional. The base-vs-tuned outputs in
the ads are labelled "Illustrative example". The loss curve shows a shape, no
numbers. "8 steps" and "LoRA" match the lab's defaults (`lib/model-lab/config.ts`).
Every ad ends on the real price line.
