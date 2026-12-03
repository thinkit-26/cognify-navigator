-- The viva runs inside the website now (Cloudflare server functions), which keep no memory between
-- requests, so each attempt's progress lives on its row: the questions picked, which one is current,
-- and a first answer waiting for its follow-up reply (never the answer key).
alter table public.viva_sessions add column question_ids integer[];
alter table public.viva_sessions add column current_index integer not null default 0;
alter table public.viva_sessions add column pending jsonb;
