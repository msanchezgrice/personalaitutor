-- Wave 2 P0/P1 Security Hardening (2026-12-09)
-- 1. Enable RLS & revoke anon/authenticated access on catalog/content tables (server routes use service_role).
-- 2. Restrict billing_subscriptions client policy to SELECT-only and revoke anon/authenticated writes.
-- 3. Purge historical private AI Tutor chat rows (including legacy "reply generated for: <msg>") from public build_log_entries.
-- 4. Create RLS-protected anonymous_rate_limit_events table for durable cross-lambda per-IP & global daily rate caps.

ALTER TABLE public.career_paths ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_insights ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.career_paths,
  public.skill_domains,
  public.module_catalog,
  public.tool_catalog,
  public.verification_policies,
  public.news_insights
FROM anon, authenticated;

ALTER TABLE public.billing_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS billing_subscriptions_owner_all ON public.billing_subscriptions;
DROP POLICY IF EXISTS billing_subscriptions_owner_select ON public.billing_subscriptions;
CREATE POLICY billing_subscriptions_owner_select
  ON public.billing_subscriptions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.learner_profiles lp
      WHERE lp.id = billing_subscriptions.learner_profile_id
        AND lp.auth_user_id = auth.uid()::text
    )
  );
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.billing_subscriptions FROM anon, authenticated;

DELETE FROM public.build_log_entries
WHERE message ILIKE 'User message:%'
   OR message ILIKE 'Tutor session message:%'
   OR message ILIKE '%User message:%'
   OR message ILIKE '%Tutor session message:%'
   OR (
     message ILIKE '%reply generated for:%'
     AND message NOT ILIKE '%reply generated for: a private tutor chat turn%'
   );

CREATE TABLE IF NOT EXISTS public.anonymous_rate_limit_events (
  id bigserial PRIMARY KEY,
  scope text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_anon_rl_scope_ip_created
  ON public.anonymous_rate_limit_events (scope, ip_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_anon_rl_scope_created
  ON public.anonymous_rate_limit_events (scope, created_at DESC);

ALTER TABLE public.anonymous_rate_limit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.anonymous_rate_limit_events FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.anonymous_rate_limit_events_id_seq FROM anon, authenticated;
