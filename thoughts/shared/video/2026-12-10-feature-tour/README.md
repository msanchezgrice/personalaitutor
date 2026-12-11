# Feature tour film (2026-12-10)

A 97 s HyperFrames film of My AI Skill Tutor at 1920x1080 and 30 fps. It is silent; captions carry the story. There is also a 31 s vertical cut.

Outputs (not wired into any page):

- `apps/web/public/video/feature-tour-16x9.mp4`
- `apps/web/public/video/feature-tour-poster.jpg` (the frame at 13.5 s)
- `apps/web/public/video/feature-tour-9x16.mp4`

## Files

- `build.py` writes `index.html` and `compositions/*.html`. Edit the scene table, captions and timings there, never in the generated HTML.
- `assets/shots/` holds the captures at 2880x1620 (a 1440x810 viewport at 2x). `assets/type/` holds the typing states of the résumé box. Fonts are the site's Outfit and Inter, from @fontsource. GSAP is local and nothing loads from the network.
- `vertical/` is the 1080x1920 cut: the master's 0–24 s and 84–91.4 s, cropped by `capture/make-vertical-cut.sh`, under the logo and the call to action.
- `capture/` has the capture scripts (`shoot.cjs` with `plan.js`) and copies of the two temporary Next.js harness pages used for the signed-in screens. Those pages were deleted from `apps/web` before committing.
- `SPEC.md` is the plan and `REVIEW.md` lists what was checked.

## Re-render

```sh
cd thoughts/shared/video/2026-12-10-feature-tour
python3 build.py
npx hyperframes@0.10.33 check --json        # needs Chrome; run outside the sandbox
npx hyperframes@0.10.33 render --quality looks --output /tmp/looks.mp4
ffmpeg -i /tmp/looks.mp4 -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -tune stillimage -r 30 -movflags +faststart -an ../../../../apps/web/public/video/feature-tour-16x9.mp4
ffmpeg -ss 13.5 -i /tmp/looks.mp4 -frames:v 1 -q:v 3 ../../../../apps/web/public/video/feature-tour-poster.jpg

# vertical
sh capture/make-vertical-cut.sh /tmp/looks.mp4
cd vertical && npx hyperframes@0.10.33 render --quality looks --output /tmp/vlooks.mp4
ffmpeg -i /tmp/vlooks.mp4 -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -r 30 -movflags +faststart -an ../../../../../apps/web/public/video/feature-tour-9x16.mp4
```

## Re-capture

1. Public pages are captured from production.
2. Signed-in screens need the app running locally in memory mode, with the harness pages restored:
   - Copy `capture/harness-*.tsx.txt` to `apps/web/app/tour-capture/{[scene],map}/page.tsx`.
   - Run `next dev -p 6397` with `PERSISTENCE_MODE=memory` and placeholder Clerk keys.
3. Run `node capture/shoot.cjs capture/plan.js [ids]`.
   - Playwright comes from the repo's `@playwright/test`.
   - Chrome is the HyperFrames `chrome-headless-shell`.
4. Delete the harness pages again afterwards.

The posting counts on screen are the snapshot checked on Dec 10, 2026. Re-capture if the film is used after the counts change.
