-- Narrated solutions: a derivation or problem explained in a YouTube video. Admins write, everyone reads.
-- Only the 11-character video id is stored, so a row can never point anywhere but YouTube.
create table public.narrated_solutions (
  id uuid primary key default gen_random_uuid(),
  class_level int not null check (class_level between 9 and 12),
  subject text not null,
  chapter text not null,
  chapter_no int,
  title text not null,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  created_at timestamptz not null default now()
);
create index narrated_solutions_lookup_idx on public.narrated_solutions (class_level, subject, chapter);
alter table public.narrated_solutions enable row level security;

create policy "Anyone can read narrated solutions" on public.narrated_solutions
  for select using (true);
create policy "Admins manage narrated solutions" on public.narrated_solutions
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
