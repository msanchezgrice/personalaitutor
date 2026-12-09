# QA3 desktop: Proof Studio (myaiskilltutor.com), 1440x900, signed in as QA Tester
Persona: Jordan Vale, Tidewater Booking (fictional). Map: /map/43izM__6onbn9pv2Z0GJiRWXdkfFGE0S.
Video: desktop/qa3-proof-studio-desktop.mp4 (1114 s, 28 clips joined).

## Stage table
| Stage | Result | Timings / notes |
|---|---|---|
| A Start state | Done | Dashboard, map, hub, site, model, log all show a clear next step. No dead ends. |
| B Map | Done | POST /api/career-map 200, 19 s. Same map on /dashboard/map and in "Your route" on /dashboard. |
| C Site | Partly done. AI draft FAILED. Manual path used. | Draft: 124 s, 502 PROOF_SITE_DRAFT_FAILED, twice. Manual save blocked by a 119-char translation (limit 110) until shortened. Save 200, edit persisted after reload, preview OK, publish 200 in 5 s, signed-out page 200. |
| D Build log | Done | Draft 200 in 6 s. Save and publish 200 (5 s). Signed-out post 200. Share image fetched and checked. |
| E Voice model | Done, except demo choice | Create 200. Six samples added (6 of 40). Tune 200 in 12 s, status Tuned. Test run 200 in 6 s (3 s on re-run). Publish 200 in 5 s. Public run 200 in 4 s. Prompt-injection task refused in 1 s, no samples printed. Demo could not be set to my run (P-08). |
| F Hub and home | Done | Hub shows Live for all three; home says "All three pieces are live". |
| G Cleanup | Done and verified | Model unpublished (status Tuned), post unpublished ("Unpublished... link no longer works"), site unpublished (profile published:false). Signed out: /u/qa-tester 404, post URL 404, public model run 404 VOICE_MODEL_NOT_FOUND. |

## Findings by severity
- blocker: 2 (P-01, P-02)
- major: 7 (P-03 to P-09)
- minor: 7 (P-10, P-11, P-12, P-14, P-17, P-18, P-19)
- polish: 3 (P-13, P-15, P-16)
Full list: desktop/findings.json

### Blocker
- P-01 Site: "Draft it from my map" fails (502 PROOF_SITE_DRAFT_INVALID_OUTPUT:translations.2.before), after 124 s, twice.
- P-02 Site: Save and publish blocked by one 119-character map line; limit is 110.

### Major
- P-03 Site: save error does not name the field.
- P-04 Map: claims AI-powered work that the résumé does not contain.
- P-05 Public site: same unsupported AI claims visible to employers.
- P-06 Build log draft: adds "includes an AI assistant", not in the notes.
- P-07 Build log post: duplicate og tags; first og:image is the site default, first og:url is the homepage.
- P-08 Voice model: no way to choose the demo; a saved payment-method example stays on the public page.
- P-09 Voice model: tuned output invents "This is a known issue we're working to fix."

## Worked as it should
- Map generation (19 s) and the same map on /dashboard/map, the dashboard "Your route" card and the hub.
- Manual site fields, save with persistence after reload, preview in a new tab, publish and signed-out view.
- Build-log draft from rough notes, review banner before use, save, publish, signed-out post, post-specific share image (renders correctly).
- Voice model: sample counter, tune (12 s), tuned output clearly closer to the samples' short, next-step voice than the base output.
- Public comparison runs signed out (4 s), refuses to print the samples (injection test), and unpublish removes all public access.

## Could not check
- The AI draft output for the site (never produced); so its accuracy against the résumé is untested.
- Choosing a demo with a new test result: no UI control was found.
- Real link-preview crawler behaviour (LinkedIn, X, Slack): only the HTML head was checked.
- Mobile (not in scope), billing (not touched on purpose), delete model/post, redraft from map, and the "Try again" recovery on the build-log drafter.
- The origin of the pre-existing payment-method test run and demo on the QA model (it was there before my first run).
- Preview of the build-log post body rendering in the editor beyond the signed-out page.

## Cleanup
Unpublish completed for the voice model, the post and the site. Verified signed out: /u/qa-tester 404; post URL 404; public model run 404. No publish state left behind (the public profile is also now unpublished).
