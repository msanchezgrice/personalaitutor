# REVIEW

## Checks

- `hyperframes lint`: 0 errors, 0 warnings.
- `hyperframes check --json`: ok.
  - Lint, runtime, layout, motion and contrast have 0 errors.
  - Craft warnings that remain:
    - `film_silent` (the film is silent on purpose).
    - `text_below_floor` on the 17 px URL bar text, which is chrome and not story.
- The camera layers carry `data-layout-allow-overflow`, because the camera crops the capture by design.
- The ChatGPT window covered the /mcp window's text. The covered window is now hidden once the slide lands.
- I pulled 37 frames from the draft render and 20 from the final master, and looked at all of them.
- Vertical cut:
  - `check` is ok.
  - Two `outside_safe_zone` warnings remain: the call to action sits about 440 px above the bottom edge, which is inside the platforms' bottom UI band.
  - I looked at five frames.

## Fixed after looking

- The title and count punch-ins cut the left edge of the text. The zoom went from 1.42 to 1.30 and 1.36.
- The voice model punch-in hid the model card. The zoom went from 1.55 to 1.30, with the frame recentred.
- The catalog scroll strip had a 90 px blank seam between two captures. The third capture is dropped; the camera now ends on the "checked Dec 10, 2026" label.
- The caption "Counts refreshed every day." was wrong: the daily job re-counts at most 100 titles per run. It now reads "Every count shows the date it was checked.", with the /roles "US postings, last 30 days, checked Dec 10, 2026" label highlighted.
- The ChatGPT window was empty for 0.6 s. Its reveal now starts 0.25 s earlier.
- The split-screen windows were too high and too large. They are now at scale 0.68, y 120.
- The end card held for 4 s with nothing moving. The scene went from 6.5 s to 5.5 s.
- In the vertical cut:
  - The hook text touched the crop edge. The crop widened to 1728 px.
  - The logo appeared twice at the end. The cut now stops before the close scene.

## Defaults this film used anyway

- A browser window on a light ground in every scene. This is deliberate: real UI is the subject.
- Centred end-card lockup. The launch guidance calls for it.
