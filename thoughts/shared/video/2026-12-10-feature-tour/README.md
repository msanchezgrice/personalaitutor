# Feature tour film (2026-12-10)

A 97 s HyperFrames film of My AI Skill Tutor at 1920x1080 and 30 fps, with a narrator and a quiet music bed. The captions stay, so it still works with the sound off. There is also a 31 s vertical cut with a shorter narration.

Outputs (not wired into any page):

- `apps/web/public/video/feature-tour-16x9.mp4`
- `apps/web/public/video/feature-tour-poster.jpg` (the frame at 13.5 s)
- `apps/web/public/video/feature-tour-9x16.mp4`

## Files

- `build.py` writes `index.html` and `compositions/*.html`. Edit the scene table, captions and timings there, never in the generated HTML.
- `assets/shots/` holds the captures at 2880x1620 (a 1440x810 viewport at 2x). `assets/type/` holds the typing states of the résumé box. Fonts are the site's Outfit and Inter, from @fontsource. GSAP is local and nothing loads from the network.
- `vertical/` is the 1080x1920 cut: the master's 0–24 s and 84–91.4 s, cropped by `capture/make-vertical-cut.sh`, under the logo and the call to action.
- `capture/` has the capture scripts (`shoot.cjs` with `plan.js`) and copies of the two temporary Next.js harness pages used for the signed-in screens. Those pages were deleted from `apps/web` before committing.
- `narration.md` is the voice script with each line's start and end time, for both cuts.
- `audio/` holds the sound: `voice/*.mp3` (one file per line), `music-bed.mp3`, and `mix.py`, which levels, places and ducks them and adds the AAC track to the silent renders.
- `SPEC.md` is the plan and `REVIEW.md` lists what was checked.

## Re-render

```sh
cd thoughts/shared/video/2026-12-10-feature-tour
python3 build.py
npx hyperframes@0.10.33 check --json        # needs Chrome; run outside the sandbox
npx hyperframes@0.10.33 render --quality looks --output /tmp/looks.mp4
ffmpeg -i /tmp/looks.mp4 -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -tune stillimage -r 30 -movflags +faststart -an /tmp/silent-16x9.mp4
ffmpeg -ss 13.5 -i /tmp/looks.mp4 -frames:v 1 -q:v 3 ../../../../apps/web/public/video/feature-tour-poster.jpg

# vertical
sh capture/make-vertical-cut.sh /tmp/looks.mp4
cd vertical && npx hyperframes@0.10.33 render --quality looks --output /tmp/vlooks.mp4
ffmpeg -i /tmp/vlooks.mp4 -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -r 30 -movflags +faststart -an /tmp/silent-9x16.mp4

# sound: copies the picture untouched and adds the mixed AAC track
cd ../audio && python3 mix.py /tmp/silent-16x9.mp4 /tmp/silent-9x16.mp4 ../../../../../apps/web/public/video
```

If a scene's timing changes, move the line's start in `mix.py` (and `narration.md`). The script stops if any line would run over a scene change.

## Sound

- **Voice:** stock preset voice "Faye" on ElevenLabs v4 Turbo, generated through Higgsfield on Dec 10, 2026. It is a library voice, not a clone of anyone. Each line is a separate take; 137 and 471 are written out in words because the voice read "137" as "136".
- **Music:** "music-bed.mp3", a 98 s instrumental generated for this film with ElevenLabs Music v2.5 through Higgsfield (prompt: light, modern, steady soft pulse, felt piano and soft pads, no vocals). Licence: whatever Higgsfield's terms grant for output generated on the account's Ultra plan. Those terms were not read in this session, so confirm commercial use and any attribution rule there before using the voice or music outside this product's own marketing.
- **Mix (`audio/mix.py`):** each line is trimmed of edge silence and levelled to -16 LUFS. Under each line the music sits 20 dB below that line, measured; in gaps of 0.7 s or more it rises to 12 dB below, with 0.35 s ramps. The music fades in over 1.5 s and out over the last 3 s. A linear loudness pass sets the whole mix to -16 LUFS with true peak under -1.5 dBTP. Audio is AAC-LC, 48 kHz stereo, 160 kb/s.
- **Measured (ffmpeg ebur128):** 16:9 at -16.0 LUFS integrated, true peak -1.4 dBFS, LRA 5.2 LU. 9:16 at -16.0 LUFS, true peak -1.6 dBFS. Voice over music per line: 20 dB, except the first line at 21 dB (music still fading in) and the last at 25 dB (the music's own ending decays under it).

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
