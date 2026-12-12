# My AI Skill Tutor artwork and video

Run from the workspace root with the locked dependencies installed and Playwright Chromium available. Artwork uses the local portrait prints, typefaces and SVG mark. Video needs FFmpeg and FFprobe on the path.

- `node scripts/creative/brand.cjs` renders favicons, platform headers and link cards.
- `pnpm exec vitest run tests/tools/export-studio-ads.test.ts` renders the campaign set from the server artwork components. It also updates the corresponding public PNGs.
- `node scripts/creative/shoot.cjs` collects fictional examples in a local browser.
- `node scripts/creative/films.cjs --proof` renders frames for inspection. Omit `--proof` to produce MP4s, captions and posters.

## Tour capture

Use an isolated development checkout with an in-memory store. Serve the web app only on localhost. Keep the temporary capture pages out of commits and builds.

1. Run `node scripts/creative/fixture.cjs`. The generator uses the existing Maya Ortiz examples, the local copy of the dashboard and the video harnesses in `thoughts/shared/video/2026-12-10-feature-tour/capture`.
2. Start the development server on localhost port 6418 with `PERSISTENCE_MODE=memory` and `INCLUDE_SYNTHETIC_TALENT=1`. Set `CAPTURE_URL` if the port changes.
3. Run the shot collector and inspect the PNGs. Run `node scripts/creative/fixture.cjs --clean` when done, including after a failed capture. Confirm `apps/web/app/capture` is absent before building.
4. Place the original, unbranded ChatGPT walkthrough in `tmp/creative/original/job-titles-chatgpt-walkthrough.mp4`. It is available at `a0d7ae2:apps/web/public/video/job-titles-chatgpt-walkthrough.mp4` in Git. The narrator takes and music bed live under the feature tour's `audio` directory.
5. Render the films. Review narration, captions, first and last frames, prices, player controls and mobile cropping before copying approved deliverables to `apps/web/public/video`. Keep the source recording out of subsequent overlays.

`CREATIVE_DIR` overrides `tmp/creative` for both tools. `VIDEO_OUT` overrides `tmp/creative/video`. Nothing here publishes to any external account.
