# AI models in the backend: what runs today and what to move to

Date: December 10, 2026. Status: proposal. Nothing in production has been switched.

## Summary

- Every AI call in the product goes to OpenAI. No Anthropic or Gemini model is called anywhere. The one other provider is River, which trains and samples a small open model (Qwen) for Model Lab.
- There are 21 call sites. 17 of them follow two settings (`OPENAI_MODEL`, default `gpt-4.1-mini`, and `OPENAI_WRITING_MODEL`, default `gpt-4.1`). Four ignore those settings and need a code change before any switch takes full effect.
- Recommended first step: stay on OpenAI and move to three tiers, `gpt-6.2-sol` for the writing users judge us on, `gpt-6.1-terra` for chat and everyday drafting, `gpt-6-luna` for high-volume background work. This is the only option that needs no new provider key or adapter.
- Recommended second step: add Anthropic for the two places where output quality is the product: generated sites and sandbox apps (`claude-opus-5-5`) and the Career Map (`claude-sonnet-5-5`). Decide with a side-by-side test on the saved test personas before switching.
- Gemini: no feature needs it today. It is the best candidate for a fallback provider and for the news summaries if we want a second cheap option. I would not add a third provider until one of its models wins a test on our own prompts.

Production settings could not be read (Vercel hides them), so "today" below means the code defaults. If `OPENAI_MODEL` or `OPENAI_WRITING_MODEL` is set in Vercel, production differs from this table.

## Prices used (per 1M tokens, input / output)

| Provider | Model | Price | Notes |
|---|---|---|---|
| OpenAI (today) | `gpt-4.1` | $2 / $8 | Writing default |
| OpenAI (today) | `gpt-4.1-mini` | $0.40 / $1.60 | Default everywhere else |
| OpenAI | `gpt-6.2-astra` | $8 / $40 | Top tier; not proposed for any feature |
| OpenAI | `gpt-6.2-sol` | $2 / $10 | Same input price as `gpt-4.1` |
| OpenAI | `gpt-6.1-terra` | $1 / $5 | |
| OpenAI | `gpt-6-luna` | $0.10 / $0.50 | A quarter of the price of `gpt-4.1-mini` |
| OpenAI | `gpt-realtime-2.1` | text $4 / $24, audio $32 / $64 | Voice |
| OpenAI | `gpt-transcribe` | $0.0045 per minute | `gpt-4o-mini-transcribe` is $0.003 per minute |
| Anthropic | `claude-opus-5-5` | $4 / $20 | Always reasons before answering; no temperature setting |
| Anthropic | `claude-sonnet-5-5` | $2 / $10 | |
| Anthropic | `claude-haiku-5-5` | $0.10 / $0.50 | For prompts up to 100K tokens |
| Gemini | `gemini-4-carbon` | $4 / $20 | |
| Gemini | `gemini-4-neon` | $3 / $15 | |
| Gemini | `gemini-4-hydrogen` | $1.50 / $7.50 | |
| Gemini | `gemini-3.8-flash` | $0.75 / $3.75 | Rises to $1.50 / $7.50 after December 31, 2026 |
| Gemini | `gemini-3.5-flash-lite` | $0.30 / $2.50 | |

Sources, read December 10, 2026: OpenAI pricing (https://developers.openai.com/api/docs/pricing), Gemini pricing (https://aistudio.google.com/docs/pricing), Anthropic model reference bundled with Claude Code (dated November 3, 2026). `gemini-4-argon` is deprecated and routes to Carbon from December 15, 2026, so it is not proposed.

## Every call site today

"Default" is `OPENAI_MODEL` or `gpt-4.1-mini`. "Writing" is `OPENAI_WRITING_MODEL` or `gpt-4.1`. Paths are under `apps/web/` unless they start with `packages/`.

| # | Feature | Where | Model today | User waits? |
|---|---|---|---|---|
| 1 | Tutor chat (dashboard) | `app/api/tutor/chat/route.ts:142` | Default, streamed | Yes |
| 2 | Old one-shot tutor reply | `lib/runtime.ts:2743` | Default | Only if the chat route is missing |
| 3 | Old tutor-session reply | `lib/tutor-session.ts:611` | Default | Same |
| 4 | Project tool-action draft | `lib/runtime.ts:3129` | `gpt-4.1-mini`, own request code | Yes |
| 5 | Social post ideas | `lib/runtime.ts:4354` | `gpt-4.1-mini`, own request code | Yes |
| 6 | Career Map | `lib/career-map/generate.ts:913` | Default | Yes, about 20 seconds |
| 7 | Assessment report | `lib/assessment-report.ts:254` | Default | Yes |
| 8 | Résumé updater | `lib/resume-updater/generate.ts:24` | Writing | Yes |
| 9 | Proof site copy | `lib/proof/site-draft.ts:285` | Writing | Yes |
| 10 | Build-log post draft | `lib/build-log/draft.ts:154` | Default | Yes |
| 11 | Sandbox app, generate | `app/api/proof/sandbox-generate/route.ts:178` | Default | Yes |
| 12 | Sandbox app, refine | same file, `:260` | Default | Yes |
| 13 | Vignette grader | `app/api/vignettes/evaluate/route.ts:66` | Default | Yes |
| 14 | Voice-model style tune | `lib/voice-model/tune.ts:142` | Default | Yes |
| 15 | Voice-model run | `lib/voice-model/run.ts:163` | The model saved when it was tuned, else Default | Yes |
| 16 | Project artifact and website content | `packages/shared/src/artifact-content.ts:321` | Default | Yes |
| 17 | Daily action re-score | `packages/shared/src/briefing-rescore.ts:191` | Default | Both |
| 18 | News summary, one call per story | `packages/daily-content/src/engine.ts:407` | `gpt-4.1-mini`, hard-coded | Mostly background |
| 19 | Model Lab training-pair prep | `lib/model-lab/train.ts:46` | Default | Background |
| 20 | Model Lab train and sample | `lib/model-lab/river.ts` | `Qwen/Qwen3.5-9B` on River | Background and compare |
| 21 | Voice onboarding prototype | `app/chat-onboarding-prototype/realtime/route.ts:56` | `gpt-realtime` and `gpt-4o-mini-transcribe` | Off in production |

There are no embeddings, image generation or text-to-speech calls.

### Problems found while listing them

1. **Four call sites ignore the shared settings**: #4 and #5 (own request code with the model written inline), #18 (hard-coded, so it ignores `OPENAI_MODEL`), and #21 (its own setting, with the transcription model hard-coded).
2. **A wrong model name is saved**: `daily_briefings.model` records the Default setting, but the summaries run on the hard-coded `gpt-4.1-mini`.
3. **No timeouts**: the shared OpenAI client never gives up on a slow request. Only the chat stream can be cancelled.
4. **No retry on a failed request and no fallback model**: the second attempts that exist are for answers that fail validation, not for errors.
5. **Old model names reach users**: the voice model's "Base model" on public profiles, a static `gpt-4.1-mini` in the example profile (`components/proof/example-profile.tsx:94`), and mentions in two guide content files. Saved voice models keep their old model until they are tuned again.
6. **Loose output format**: every JSON call asks for "a JSON object" and checks the shape afterwards. None uses a strict schema, which is why most calls need a second, stricter attempt.

## Proposal by feature

The "Pick" column is my recommendation. The other columns are the closest equivalent from each provider, so the choice can be changed feature by feature.

| Feature | Today | OpenAI | Anthropic | Gemini | Pick |
|---|---|---|---|---|---|
| Career Map (#6) | `gpt-4.1-mini` | `gpt-6.2-sol` | `claude-sonnet-5-5` | `gemini-4-neon` | `gpt-6.2-sol` now; test `claude-sonnet-5-5` |
| Résumé updater (#8) | `gpt-4.1` | `gpt-6.2-sol` | `claude-sonnet-5-5` | `gemini-4-hydrogen` | `gpt-6.2-sol` |
| Proof site copy (#9) | `gpt-4.1` | `gpt-6.2-sol` | `claude-opus-5-5` | `gemini-4-neon` | `gpt-6.2-sol` now; test `claude-opus-5-5` |
| Sandbox app generate and refine (#11, #12) | `gpt-4.1-mini` | `gpt-6.2-sol` | `claude-opus-5-5` | `gemini-4-neon` | `claude-opus-5-5` once Anthropic is wired; `gpt-6.2-sol` until then |
| Artifact and website content (#16) | `gpt-4.1-mini` | `gpt-6.2-sol` | `claude-opus-5-5` | `gemini-4-neon` | Same as sandbox |
| Assessment report (#7) | `gpt-4.1-mini` | `gpt-6.1-terra` | `claude-sonnet-5-5` | `gemini-4-hydrogen` | `gpt-6.1-terra` |
| Tutor chat (#1 to #3) | `gpt-4.1-mini` | `gpt-6.1-terra` | `claude-sonnet-5-5` | `gemini-4-hydrogen` | `gpt-6.1-terra` |
| Project tool-action draft (#4) | `gpt-4.1-mini` | `gpt-6.1-terra` | `claude-sonnet-5-5` | `gemini-4-hydrogen` | `gpt-6.1-terra` |
| Social post ideas (#5) | `gpt-4.1-mini` | `gpt-6.1-terra` | `claude-sonnet-5-5` | `gemini-3.8-flash` | `gpt-6.1-terra` |
| Build-log post draft (#10) | `gpt-4.1-mini` | `gpt-6.1-terra` | `claude-sonnet-5-5` | `gemini-3.8-flash` | `gpt-6.1-terra` |
| Voice-model tune and run (#14, #15) | `gpt-4.1-mini` | `gpt-6.1-terra` | `claude-sonnet-5-5` | `gemini-4-hydrogen` | `gpt-6.1-terra` |
| Vignette grader (#13) | `gpt-4.1-mini` | `gpt-6-luna` | `claude-haiku-5-5` | `gemini-3.5-flash-lite` | `gpt-6-luna` |
| Daily action re-score (#17) | `gpt-4.1-mini` | `gpt-6-luna` | `claude-haiku-5-5` | `gemini-3.5-flash-lite` | `gpt-6-luna` |
| News summaries (#18) | `gpt-4.1-mini` | `gpt-6-luna` | `claude-haiku-5-5` | `gemini-3.5-flash-lite` | `gpt-6-luna` |
| Model Lab pair prep (#19) | `gpt-4.1-mini` | `gpt-6-luna` | `claude-haiku-5-5` | `gemini-3.5-flash-lite` | `gpt-6-luna` |
| Model Lab train and sample (#20) | Qwen on River | n/a | n/a | n/a | Leave as is: the point is a small open model the learner tunes |
| Voice onboarding prototype (#21) | `gpt-realtime` | `gpt-realtime-2.1` and `gpt-transcribe` | none | Gemini has a live voice API; not priced here | Update only if the prototype is revived |

### What this does to cost

Token counts are not logged, so these are estimates from reading the prompts, not measurements.

- A Career Map is roughly 6,000 tokens in and 4,500 out. On `gpt-4.1-mini` that is about 1 cent. On `gpt-6.2-sol` or `claude-sonnet-5-5` it is about 6 cents. On `claude-opus-5-5` about 11 cents, plus its reasoning tokens.
- The chat and drafting tier moves from $0.40 / $1.60 to $1 / $5, about three times the price per call.
- The background tier moves from $0.40 / $1.60 to $0.10 / $0.50, about a quarter of the price. News summaries are the highest-volume call, so this offsets part of the increase.
- The free Career Map and the free résumé updater are the calls anyone can trigger without paying. Both already have per-visitor limits; those limits are what caps the bill.

Logging input and output tokens per call (the API returns them) should ship with the switch, so the next version of this document has real numbers.

## How to do it

### Step 1: OpenAI only (about a day, no new keys)

1. Add a third setting for the background tier (for example `OPENAI_FAST_MODEL`) next to the two that exist in `packages/shared/src/openai-responses.ts`, and have each call site name its tier.
2. Route the four call sites that ignore the settings through the shared client (#4, #5, #18, #21).
3. Save the model that actually ran in `daily_briefings.model`.
4. Add a timeout, one retry on a server error, and a fallback model to the shared client.
5. Log tokens in and out per call.
6. Replace the model names users can see with a neutral label, or read them from the setting.
7. Set the three settings in Vercel and in the worker, then run the four saved test personas through the Career Map and the résumé updater and compare with today's output before switching production.

**Not verified:** whether the GPT-6 models accept the same request we send today. Reasoning models often reject a `temperature` value, and every one of our calls sets one. This needs one test request per tier before the switch; if they reject it, the shared client drops the setting for those models.

### Step 2: add Anthropic for sites, sandbox apps and the Career Map (2 to 3 days)

1. Add `ANTHROPIC_API_KEY` to Vercel and the worker (its own key for this product, not shared with another).
2. Add a small provider layer so a call site can say "writing tier" and the setting decides the provider. The official `@anthropic-ai/sdk` package is the supported route.
3. Differences that need code, not only a setting: `claude-opus-5-5` has no temperature, reasons before every answer (slower first token, more output tokens), and takes a JSON schema for structured output instead of "JSON mode". The prompts with temperature ladders (0.5, 0.3, 0.1 retries) need a different retry rule.
4. Sandbox app generation asks for up to 16,000 output tokens. It should stream, or it will hit request timeouts.
5. Run both providers side by side on the four personas and on five site and app prompts, and pick per feature.

### Step 3 (optional): Gemini as the fallback

If we want cover for an OpenAI outage, `gemini-4-hydrogen` for the chat tier and `gemini-3.5-flash-lite` for the background tier are the closest matches. It needs a `GEMINI_API_KEY` and a third adapter, and each prompt would need its own check. I would only do this after Step 1's fallback model shows how often OpenAI errors actually occur.

## Settings added

Step 1's plumbing is in the shared client (`packages/shared/src/openai-responses.ts`). With none of these set, every call runs on the same model as before.

| Setting | Default | What it does |
|---|---|---|
| `OPENAI_FAST_MODEL` | The everyday model (`OPENAI_MODEL`, else `gpt-4.1-mini`) | Model for the background tier: news summaries, daily re-score, vignette grader, Model Lab pair prep. |
| `OPENAI_FALLBACK_MODEL` | Not set (no fallback) | One extra attempt on this model when the main model times out, returns a 5xx or a 404, or rejects a parameter. Not used for 429s or other 4xx errors. |
| `OPENAI_TIMEOUT_MS` | Not set: 45 s per attempt for everyday and background calls, 90 s for writing calls | Per-attempt timeout for every call that does not set its own. Whole milliseconds from 1,000 to 600,000; anything else is ignored. |

`OPENAI_MODEL` (default `gpt-4.1-mini`) and `OPENAI_WRITING_MODEL` (default `gpt-4.1`) are unchanged. Each call is retried once on a network error, a timeout, a 408, 409, 429 or 5xx, and every call logs one `[ai]` line with its tier, model, feature, time, tokens and outcome. Routes pass a deadline a few seconds before their function limit, so retries and second prompts stop in time.

## Switched on December 10, 2026

Step 1 is live in production. Settings in Vercel: `OPENAI_MODEL=gpt-6.1-terra`, `OPENAI_WRITING_MODEL=gpt-6.2-sol`, `OPENAI_FAST_MODEL=gpt-6-luna`, `OPENAI_FALLBACK_MODEL=gpt-4.1-mini`. To go back, remove the four settings and redeploy.

- The writing tier now also covers the Career Map, sandbox apps, project artifacts, build log drafts and social post ideas, because those are what a learner shows other people.
- All three GPT-6 models refuse a `temperature` value. The client drops it after the first refusal and remembers that for the life of the server instance.
- Measured on the live site: a Career Map took 20 seconds on `gpt-6.2-sol` (6,471 tokens in, 1,406 out, about 2.7 cents); a résumé lookup took 2 to 3 seconds (769 in, 84 out); a vignette grade on `gpt-6-luna` took 6 seconds.
- The Render worker has no OpenAI key, so it makes no AI calls and needs no model settings.

## Decisions needed

1. Go ahead with Step 1 on the three OpenAI tiers above?
2. Add Anthropic for sites, sandbox apps and the Career Map (Step 2), or stay on one provider?
3. A monthly spend ceiling for the free tools, so the per-visitor limits can be set to match.
