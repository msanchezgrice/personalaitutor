# Career map video ads and the "title is the problem" film (2026-12-09)

Concept work. These videos show features the product does not have yet
(search strings, résumé rewrite, open jobs, two-version comparison, a working
proof project). Do not run them as ads or put the film on the site until the
features they show are live.

- `ad2.html` draws every scene. It reuses `engine.js`, `render.js`, `shot.js`,
  `base.css`, `logo-mark.svg` and the fonts from `../2026-12-08-model-lab/`,
  plus `@fontsource/jetbrains-mono` (500).
- Query: `v=retype|product|compare`, `bg=maint|claims|dispatch|office|works`,
  `fmt=story|feed|wide` (1080x1920, 1080x1350, 1920x1080).
  `photo=<file>&hook=<seconds>` opens on a full-bleed photo with a one-line hook.
  `tl=name:start:dur[:a>b;a>b]` sets a custom scene list; the optional fourth
  field maps scene time to the scene's own clock so it can follow narration.
- `jobs.txt` + `runjobs.sh` render all 24 ads and the film. `mix2.sh` adds the
  music beds (`music-a`, `music-b` from the Model Lab ads) and builds the film
  mix. `film3.tl` is the film's scene list, timed to the eight narration lines.

Honesty notes: every background, résumé line, job listing and score is a
fictional example and is labelled "Example" on screen. The photos in `photos/`
are generated; the people do not exist. No ad promises a job, an interview or
an income. The film's narration is a synthetic voice.
