-- Career Map owner key hash (2026-12-09).
-- Additive, idempotent, nullable so legacy pre-deploy career_maps rows continue working.
alter table public.career_maps
  add column if not exists owner_key_hash text;
