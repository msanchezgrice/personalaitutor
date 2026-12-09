# QA, 2026-12-08

- `desktop/`: paid flows with the QA account (map, site, build log, voice model). 19 findings; the two blockers
  (site draft and save refused a 119-character map line) are fixed in `13100b9`.
- `mobile/`: signed-in dashboard at 390x844, read only. 15 findings.
- `post-deploy/`: the public funnel on desktop and phone after the engine fixes shipped: seven fictional
  résumés (`q-*.txt`) plus the recipe and injection fixtures. All mapped; the recipe was refused on both.
- `prod-check.js`, `pixel-flow.js`: the production checks for legal pages, the refusal, pixel events and the
  Global Privacy Control signal.

Everything the desktop run published (site, voice model, post) was unpublished again and verified signed out.
Videos and screenshots were not committed.
