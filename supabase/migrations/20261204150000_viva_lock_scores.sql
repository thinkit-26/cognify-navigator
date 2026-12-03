-- Students can no longer write attempts or marks. The backend (service role) creates each attempt for
-- the signed-in student and saves every answer, mark and result; teachers change marks through
-- viva_change_mark. Students keep reading their own rows and adding integrity flags.
-- Apply only after the backend that saves results (core/results.py) is running on the server.

drop policy if exists "Students create their own viva sessions" on public.viva_sessions;
drop policy if exists "Students update their own viva sessions" on public.viva_sessions;
drop policy if exists "Students create their own viva answers" on public.viva_answers;
drop policy if exists "Students update their own viva answers" on public.viva_answers;

revoke insert, update, delete on public.viva_sessions from anon, authenticated;
revoke insert, update, delete on public.viva_answers from anon, authenticated;
