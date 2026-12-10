# Environment Variables Instructions

This document lists every environment variable required or recommended for `myaiskilltutor`.

## Where To Set
- Local development: `.env.local` (do not commit)
- Vercel: Project Settings -> Environment Variables
- Environments to set in Vercel: `production`, `preview`, `development`

## Required For MVP Runtime

| Variable | Required | Used By | Exact Format | How To Obtain |
|---|---|---|---|---|
| `PERSISTENCE_MODE` | Yes | API runtime | `supabase` (prod) or `memory` (local-only) | Set manually |
| `SUPABASE_URL` | Yes | API runtime (`apps/web/lib/runtime.ts`) | `https://<project-ref>.supabase.co` | Supabase dashboard -> Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | API runtime writes/reads | Long JWT or `sb_secret_...` | Supabase dashboard -> API Keys -> service role |
| `SUPABASE_ANON_KEY` | Yes | Public anon checks + client-side compatibility | Long JWT or `sb_publishable_...` | Supabase dashboard -> API Keys -> anon/publishable |

## OAuth And Auth

| Variable | Required | Used By | Exact Format | How To Obtain |
|---|---|---|---|---|
| `CLERK_SECRET_KEY` | Yes (when Clerk enabled) | Auth backend integration | `sk_...` | Clerk dashboard -> API Keys |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes (when Clerk enabled) | Auth frontend integration | `pk_...` | Clerk dashboard -> API Keys |
| `LINKEDIN_CLIENT_ID` | Yes for LinkedIn OAuth | `/api/auth/linkedin/start` | App client id string | LinkedIn Developer App settings |
| `LINKEDIN_CLIENT_SECRET` | Yes for LinkedIn OAuth | LinkedIn callback token exchange | Secret string | LinkedIn Developer App settings |
| `LINKEDIN_REDIRECT_URI` | Yes for LinkedIn OAuth | LinkedIn callback validation | `https://<domain>/api/auth/linkedin/callback` | Must exactly match LinkedIn app redirect URI |
| `X_CLIENT_ID` | Yes for X OAuth | `/api/auth/x/start` | App client id string | X Developer Portal |
| `X_CLIENT_SECRET` | Yes for X OAuth | X callback token exchange | Secret string | X Developer Portal |
| `X_REDIRECT_URI` | Yes for X OAuth | X callback validation | `https://<domain>/api/auth/x/callback` | Must exactly match X app redirect URI |
| `ONBOARDING_SESSION_SECRET` | Yes in production | Onboarding session token signing/verification | High-entropy secret string | Generate with password manager/`openssl rand -base64 48` |
| `VOICE_MODEL_HASH_SECRET` | Yes in production | Voice model public runs: sha256 of visitor IPs for rate limits, and HMAC signatures on saved demos (`apps/web/lib/voice-model/rate-limit.ts`). Falls back to `IP_HASH_SECRET`. Without either in production it logs an error and derives a stable secret from `SUPABASE_SERVICE_ROLE_KEY`; outside production it uses a random per-process secret | High-entropy secret string, same value on every instance | Generate with `openssl rand -base64 48` |
| `CAREER_MAP_IP_SALT` | Recommended | Hashing visitor IPs for the anonymous career map and résumé extract rate limits (`apps/web/lib/career-map/rate-limit.ts`). Falls back to `IP_HASH_SECRET`, then `SUPABASE_SERVICE_ROLE_KEY`, then `CLERK_SECRET_KEY` | High-entropy secret string | Generate with `openssl rand -base64 48` |
| `VOICE_MODEL_LIMIT_IP_HOUR` / `VOICE_MODEL_LIMIT_MODEL_DAY` / `VOICE_MODEL_LIMIT_OWNER_DAY` | Optional | Public voice model run limits: per IP hash per hour (default 6), per model per day (default 80), across all of one learner's models per day (default 200) | Positive integer | Set manually |

## AI, Email, Deploy Integrations

| Variable | Required | Used By | Exact Format | How To Obtain |
|---|---|---|---|---|
| `OPENAI_API_KEY` | Yes for real AI generation | Agent/content generation paths | `sk-...` | OpenAI dashboard -> API keys |
| `RESEND_API_KEY` | Yes for real emails | Daily updates + fail-state alerts | `re_...` | Resend dashboard -> API keys |
| `RESEND_WEBHOOK_SECRET` | Recommended for email engagement tracking | Resend webhook signature verification (`/api/email/resend/webhook`) | `whsec_...` | Resend dashboard -> Webhooks -> Signing secret |
| `APP_BASE_URL` | Recommended | Canonical app URL + Stripe return URLs (`lib/site.ts`, billing checkout/portal) | `https://www.myaiskilltutor.com` | Set manually to canonical app origin |
| `NEXT_PUBLIC_APP_URL` | Optional fallback | Site URL fallback in browser/server helpers | `https://www.myaiskilltutor.com` | Set manually if not using `APP_BASE_URL` |
| `STRIPE_SECRET_KEY` | Yes for billing | Stripe Checkout, Customer Portal, webhook verification | `sk_live_...` or `sk_test_...` | Stripe dashboard -> Developers -> API keys |
| `STRIPE_PRICE_ID` | Yes for billing | Subscription Checkout session line item | `price_...` | Stripe dashboard -> Product catalog -> recurring monthly price |
| `STRIPE_WEBHOOK_SECRET` | Yes for billing webhooks | `/api/billing/webhook` signature verification | `whsec_...` | Stripe dashboard -> Developers -> Webhooks -> Signing secret |
| `NEXT_PUBLIC_POSTHOG_KEY` | Recommended | Browser analytics bootstrap (`app/layout.tsx`) | `phc_...` project key | PostHog project settings -> Project API Key |
| `NEXT_PUBLIC_POSTHOG_HOST` | Recommended | Browser analytics host | e.g. `https://us.i.posthog.com` | PostHog region host |
| `POSTHOG_PROJECT_API_KEY` | Optional override | Server-side PostHog capture for worker + email webhooks | `phc_...` project key | PostHog project settings -> Project API Key |
| `NEXT_PUBLIC_FB_PIXEL_ID` | Recommended | Meta Pixel browser tracking (`app/layout.tsx` + `lib/fb-pixel.ts`) | Numeric pixel id (e.g. `1245045833736130`) | Meta Events Manager -> Data Sources -> Pixel ID |
| `META_PIXEL_ID` | Recommended for CAPI relay | Meta server-side conversion relay (`/api/analytics/conversion`) | Numeric pixel id | Meta Events Manager -> Pixel ID |
| `META_CONVERSIONS_ACCESS_TOKEN` | Recommended for CAPI relay | Meta server-side conversion relay (`/api/analytics/conversion`) | Token string | Meta Events Manager -> Conversions API |
| `NEXT_PUBLIC_LINKEDIN_PARTNER_ID` | Recommended | LinkedIn Insight tag bootstrap (`app/layout.tsx`) | Numeric/string partner id | LinkedIn Campaign Manager -> Insight Tag |
| `NEXT_PUBLIC_LINKEDIN_SIGNUP_CONVERSION_ID` | Optional | LinkedIn signup conversion event (`lib/ad-conversions.ts`) | Numeric id | LinkedIn Campaign Manager conversion setup |
| `NEXT_PUBLIC_LINKEDIN_LEAD_CONVERSION_ID` | Optional | LinkedIn lead conversion event (`lib/ad-conversions.ts`) | Numeric id | LinkedIn Campaign Manager conversion setup |
| `NEXT_PUBLIC_X_PIXEL_ID` | Recommended | X pixel bootstrap (`app/layout.tsx`) | Pixel id string | X Ads Manager -> Pixel |
| `LINKEDIN_CONVERSIONS_API_URL` | Optional | Custom LinkedIn server relay endpoint (`/api/analytics/conversion`) | HTTPS URL | Internal relay service endpoint |
| `LINKEDIN_CONVERSIONS_API_TOKEN` | Optional | Auth for LinkedIn server relay endpoint | Bearer token string | Internal relay service secret |
| `X_CONVERSIONS_API_URL` | Optional | Custom X server relay endpoint (`/api/analytics/conversion`) | HTTPS URL | Internal relay service endpoint |
| `X_CONVERSIONS_API_TOKEN` | Optional | Auth for X server relay endpoint | Bearer token string | Internal relay service secret |
| `POSTHOG_CLI_API_KEY` | Required for PostHog CLI dashboard checks | `pnpm posthog:dashboard:spec` | `phx_...` personal API key | PostHog personal settings -> Personal API Keys |
| `POSTHOG_CLI_PROJECT_ID` | Required for PostHog CLI dashboard checks | `pnpm posthog:dashboard:spec` | Numeric or string project id | PostHog project URL / API |
| `POSTHOG_CLI_HOST` | Optional override for PostHog CLI | `pnpm posthog:dashboard:spec`, `pnpm posthog:weekly:report` | e.g. `https://us.posthog.com` | PostHog region host |
| `ADMIN_EMAIL_ALLOWLIST` | Optional | Protect internal operator routes like `/dashboard/admin/signups` | Comma-separated emails | App operator list |
| `VERCEL_TOKEN` | Needed for CI deploy automation | Scripts/deploy pipeline | Vercel personal/team token | Vercel settings -> Tokens |
| `RENDER_API_KEY` | Needed only if worker deploys via Render | Worker deploy automation | Render API token | Render dashboard -> API keys |

## Contact Enrichment (EnformionGO, admin-only data)

Enrichment is off until both `ENFORMION_AP_NAME` and `ENFORMION_AP_PASSWORD` are set; with either missing, no lookup runs, no record is written, and the server logs one `console.info` per cold start. Values are read at call time and never logged. See `apps/web/lib/enrichment/` and the "Contact enrichment" section of `AGENTS.md`.

| Variable | Required | Used By | Exact Format | How To Obtain |
|---|---|---|---|---|
| `ENFORMION_AP_NAME` | Yes to enable enrichment | `lib/enrichment/provider-enformion.ts` (`galaxy-ap-name` header) | Access Profile name string | EnformionGO dashboard -> API access profile |
| `ENFORMION_AP_PASSWORD` | Yes to enable enrichment | `lib/enrichment/provider-enformion.ts` (`galaxy-ap-password` header) | Access Profile password string | EnformionGO dashboard -> API access profile |
| `ENFORMION_API_BASE` | Optional | Base URL for `POST /PersonSearch` | Default `https://devapi.enformion.com` (no trailing slash needed) | EnformionGO account docs (use the production base if your plan gives one) |
| `CONTACT_ENRICHMENT_DAILY_CAP` | Optional | Global cap on provider calls per UTC day | Integer, default `200`; `0` stops all calls | Set manually |
| `CONTACT_ENRICHMENT_SKIP_EMAILS` | Optional | Emails never looked up (on top of `@example.com`, `@example.org`, `@test.*`, `+qa` addresses) | Comma-separated; an entry starting with `@` skips a whole domain | Set manually (team and QA addresses) |
| `CONTACT_ENRICHMENT_SALT` | Recommended | Salt for hashed opt-out emails (`lib/enrichment/optout.ts`); falls back to `SUPABASE_SERVICE_ROLE_KEY` with a fixed label | Long random string. Set once and never change it, or existing opt-outs stop matching | `openssl rand -hex 32` |

## Scheduled Jobs (Vercel Cron)

Every route under `/api/scheduler/*` registered in `apps/web/vercel.json` checks `Authorization: Bearer $CRON_SECRET` (`apps/web/lib/cron-auth.ts`). With `CRON_SECRET` unset every scheduler call answers 401 (fails closed), so the crons do nothing.

| Variable | Required | Used By | Exact Format | How To Obtain |
|---|---|---|---|---|
| `CRON_SECRET` | Yes in production | All `/api/scheduler/*` cron routes (`news-refresh`, `daily-update`, `weekly-report`, `winback`, `career-title-counts`). Vercel sends it automatically on cron calls when it is set on the project; send the same header for a manual run | High-entropy secret string | Generate with `openssl rand -hex 32`; set in Vercel (all environments) |

## Career Catalog Posting Counts (treg / Hirebase)

The daily cron `GET /api/scheduler/career-title-counts` (08:30 UTC) counts US job postings in the last 30 days for about 100 catalog titles per run (oldest count first) and stores them in `career_title_counts`; pages read the newest counts with `ensureLiveTitleCounts()` (`apps/web/lib/career-catalog/live-counts.ts`) and fall back to the bundled `counts-snapshot.json`. Without `TREG_TOKEN` the cron does nothing and answers `{ ok: true, skipped: "TREG_TOKEN missing" }`. The count endpoint is free. The token is read at call time and never logged. Use a token for this product only. The scripts in `scripts/career-catalog/` read the same variables from the shell.

| Variable | Required | Used By | Exact Format | How To Obtain |
|---|---|---|---|---|
| `TREG_TOKEN` | Yes to refresh counts | `lib/career-catalog/treg.ts` (`X-Treg-Token` header on `POST /call/hirebase.jobs.search.count`); `scripts/career-catalog/refresh-counts.mjs`; `scripts/career-catalog/discover-titles.mjs` (paid search, capped by `--max-usd`) | treg API token string | treg.to team settings -> API tokens (product-specific token) |
| `TREG_BASE_URL` | Optional | Same as above | Default `https://treg.to` (no trailing slash needed) | Set manually only for a proxy or test server |

## Worker Runtime (Optional Overrides)

| Variable | Required | Used By | Default |
|---|---|---|---|
| `WORKER_ID` | Optional | Worker identity | `worker-1` |
| `CLAIM_LIMIT` | Optional | Job claim batch size | `5` |
| `WORKER_POLL_MS` | Optional | Queue poll interval | `3000` |
| `SCHEDULER_POLL_MS` | Optional | Scheduler interval | `60000` |
| `DEFAULT_USER_ID` | Optional | Fallback user id for scripts | `user_test_0001` |

## Exact Redirect URI Values (Production)
- `LINKEDIN_REDIRECT_URI=https://myaiskilltutor.com/api/auth/linkedin/callback`
- `X_REDIRECT_URI=https://myaiskilltutor.com/api/auth/x/callback`

## Local Clerk Alignment (Development)
- Use `http://localhost:6396` as the canonical local origin (avoid mixing `127.0.0.1` and `localhost`).
- In Clerk dashboard for your **test** instance, add `http://localhost:6396` to:
  - Allowed Origins
  - Allowed Redirect URLs
- Keep key modes aligned locally:
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...`
  - `CLERK_SECRET_KEY=sk_test_...`
- Run `curl http://localhost:6396/api/auth/clerk/diagnostics` to verify origin/key wiring before E2E auth tests.

## Validation Checklist
1. `PERSISTENCE_MODE=supabase` in Vercel for all environments.
2. `SUPABASE_URL` and keys point to the same Supabase project.
3. LinkedIn/X redirect URIs in provider dashboards exactly match env values.
4. Run `pnpm verify:all` locally before deploy.
5. After deploy, test:
   - `/api/onboarding/start`
   - `/api/assessment/start`
   - `/api/profile/publish`
   - `/api/employers/talent`

## Current Placeholder Policy
Placeholders are currently set in Vercel for missing keys so deploys do not fail on missing-variable checks. Replace placeholder values before production go-live.
