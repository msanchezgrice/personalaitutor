# Career map evaluation

The map separates directions worth exploring from evidence of a raise. A published occupational relationship, a wage band and a listing each answer a different question. None establishes that a particular person will be hired.

## Reproduce

From this directory, run with Node 22 and a Python environment with NumPy. Use the [official O*NET 31.1 CSV archive](https://www.onetcenter.org/database.html). The SHA-256 of the input archive is recorded in `data/atlas.json`. This study does not require customer records, job feed access or an LLM.

```sh
python3 train_atlas.py /path/to/db_31_1_csv.zip
node evaluate_atlas.mjs
node --test test/contract.mjs test/matching.mjs test/atlas.mjs
node assets.cjs
```

Run `pnpm test` at the workspace root. The live-feed test is optional and separate. With the local review server running and a configured Hirebase gateway, run `STUDIO_ORIGIN=http://127.0.0.1:47833 node test/atlas-markets.mjs`. This makes 12 location and occupation searches. It uses the existing product account.

## What the evaluation means

* The published relationship table supplies weak labels. Seed 316 fixes masking and sampling. For each of 879 occupations, simulate 100%, 85%, 65% and 45% evidence coverage in the skills, knowledge, activities and abilities tables. Missing values take training means. A separate exercise uses four onboarding variants per occupation with different scope, tenure, goals and tasks.
* Hold out all endpoints in computer and mathematical occupations, healthcare practitioners and technicians, sales, and transportation. Fit 141,156 pairwise comparisons on the other 687 occupations. Candidate features for unseen jobs are available at retrieval time. The 192 held-out occupations never supply training pairs. Unlisted relations used as negatives can include viable moves.
* On complete profiles, five-result precision was 65.21% learned and 68.13% similarity. On sparse profiles, the figures were 38.54% and 30.52%. See `evaluation.cases` for every regime. These scores measure recovery of O*NET relationships before any restriction to the published relationship graph. They do not predict pay, eligibility, interviews, conversion or a causal effect on retention.
* Keep the learned weights offline. Search uses the complete occupation vectors, cosine similarity and a limited set of published relationships with preparation levels within one upward job zone. The first two warehouse alternatives and the cashier-to-teller route are explicit editorial additions. The pay goal filters out lower preparation levels in the related-skills panel. The user's existing career map remains the main choice.
* The separate onboarding exercise verifies route generation from intended occupations, task availability, search terms and 14,064 synthetic pay checks. It does not test unconstrained free text, a browser or inventory availability. The market smoke test uses current supply, which can change independently.

## Wage, supply and trend boundaries

* The server fetches only an allowlisted occupation code and a state from O*NET OnLine. Exact metro names or named NYC boroughs are tried before the state and national rows. This intentionally falls back for suburbs outside the metro name. Wage references use 2025 OEWS data. US projections use 2025–35 and include replacements. Never treat projected openings as active listings. Review the source years and table headers before switching vintages.
* The 25th, 50th and 75th percentiles are scenario choices for under two, two to under eight, and eight or more relevant years. Missing tenure uses the median. No claim is made that those percentiles were measured for that experience level. A self-reported rate takes precedence. Only the advertised floor in the same pay period can support a personal increase. No silent conversion of hours to annual earnings. Missing or implausible inputs degrade to a plain search.
* Canonical searches add filtered occupational aliases within the existing four-title cap. The gateway stays server-side. Related titles and disclosed pay can improve recall, but noisy syndicated data needs employer confirmation. Use one check at a time for location, credentials, schedule, work examples or pay before encouraging a user to invest in an application.
* No private visitor or job snapshots belong in source control. To evaluate with outcomes, log anonymized candidate-set version, visible rank, confirmed requirements, user corrections, save, employer handoff and voluntary interview or offer feedback. Split by person and time. Recheck a fresh held-out sample before changing the ranking rule.

See [data attribution](data/CREDITS.txt), [wage definitions](https://www.bls.gov/oes/oes_perc.htm) and [occupational projections](https://www.bls.gov/emp/tables/occupational-projections-and-characteristics.htm).
