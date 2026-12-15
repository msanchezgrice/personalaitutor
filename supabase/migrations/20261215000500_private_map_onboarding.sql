-- The submission lives and is deleted with its owner map. Never select it for a shared view.
alter table public.career_maps add column if not exists workspace_onboarding jsonb
  check (workspace_onboarding is null or (jsonb_typeof(workspace_onboarding) = 'object'
    and octet_length(workspace_onboarding::text) <= 12288));
comment on column public.career_maps.workspace_onboarding is
  'Private submitted workspace goals, quiz answers and lesson. Omitted from map JSON, public views, model inputs and analytics.';
