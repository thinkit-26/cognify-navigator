-- Teachers change a viva mark with a reason. The change goes through one function that checks the
-- caller is an admin, logs who changed what, updates the answer and recalculates the attempt.

alter table public.viva_answers add column teacher_reason text;
alter table public.viva_answers add column score_before_teacher numeric; -- the mark before the first teacher change

create table public.viva_mark_changes (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null references public.viva_answers(id) on delete cascade,
  session_id text not null,
  student_id uuid not null references auth.users(id) on delete cascade,
  question text not null,
  changed_by uuid not null references auth.users(id),
  old_score numeric,
  new_score numeric not null,
  reason text not null,
  changed_at timestamptz not null default now()
);
create index viva_mark_changes_changed_at_idx on public.viva_mark_changes (changed_at desc);

alter table public.viva_mark_changes enable row level security;
-- Read-only log for admins. Rows are only written by viva_change_mark.
create policy "Admins read mark changes" on public.viva_mark_changes
  for select to authenticated using (public.has_role((select auth.uid()), 'admin'));

create function public.viva_change_mark(p_answer_id uuid, p_score numeric, p_reason text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.viva_answers;
  total numeric;
  answered int;
  correct int;
  overall numeric;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only teachers can change marks' using errcode = '42501';
  end if;
  if p_score is null or p_score < 0 or p_score > 10 then
    raise exception 'The mark must be from 0 to 10' using errcode = '22023';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'Give a reason for the change' using errcode = '22023';
  end if;

  select * into a from public.viva_answers where id = p_answer_id for update;
  if not found then
    raise exception 'Answer not found' using errcode = 'P0002';
  end if;

  insert into public.viva_mark_changes (answer_id, session_id, student_id, question, changed_by, old_score, new_score, reason)
  values (a.id, a.session_id, a.user_id, a.question, auth.uid(), a.score, p_score, btrim(p_reason));

  update public.viva_answers
  set score = p_score,
      is_correct = p_score >= 7,
      teacher_reason = btrim(p_reason),
      score_before_teacher = coalesce(a.score_before_teacher, a.score)
  where id = a.id;

  -- Recalculate the attempt from its stored marks (out of 10 each).
  select coalesce(sum(coalesce(score, 0)), 0), count(*), count(*) filter (where is_correct)
  into total, answered, correct
  from public.viva_answers where session_id = a.session_id;

  overall := round(total / (10 * greatest(answered, 1)) * 100);
  update public.viva_sessions set overall_score = overall, correct_count = correct where session_id = a.session_id;

  return json_build_object('overall_score', overall, 'correct_count', correct);
end;
$$;

revoke all on function public.viva_change_mark(uuid, numeric, text) from public, anon;
grant execute on function public.viva_change_mark(uuid, numeric, text) to authenticated;
