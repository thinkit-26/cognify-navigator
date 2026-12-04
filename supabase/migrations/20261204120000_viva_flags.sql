-- Integrity flags: moments a student left the viva tab, left full screen or pasted text. They are
-- notes for the teacher, not penalties. Students can add their own flags but never edit or delete them.

create table public.viva_flags (
  id bigint generated always as identity primary key,
  session_id text not null references public.viva_sessions(session_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('tab_hidden', 'left_fullscreen', 'paste')),
  question_number integer,
  detail text check (char_length(detail) <= 200),
  at timestamptz not null default now()
);
create index viva_flags_session_idx on public.viva_flags (session_id);

alter table public.viva_flags enable row level security;

create policy "Students add flags to their own vivas" on public.viva_flags
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.viva_sessions s where s.session_id = viva_flags.session_id and s.user_id = (select auth.uid()))
  );
create policy "Students and admins read flags" on public.viva_flags
  for select to authenticated using ((select auth.uid()) = user_id or public.has_role((select auth.uid()), 'admin'));
-- No update or delete policy: once recorded, a flag stays.

-- At most 200 flags per sitting; extra ones are dropped quietly.
create function public.viva_flags_cap() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.viva_flags where session_id = new.session_id) >= 200 then
    return null;
  end if;
  return new;
end;
$$;

create trigger viva_flags_cap before insert on public.viva_flags
  for each row execute function public.viva_flags_cap();
