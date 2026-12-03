-- Students can no longer write marks. The backend (service role) saves every answer, mark and result;
-- teachers change marks through viva_change_mark. A student may only create the row that ties a new
-- viva to their account, with no score columns.
-- Apply only after the backend that saves results (core/results.py) is running on the server.

drop policy if exists "Students update their own viva sessions" on public.viva_sessions;
drop policy if exists "Students create their own viva answers" on public.viva_answers;
drop policy if exists "Students update their own viva answers" on public.viva_answers;

revoke insert, update, delete on public.viva_sessions from anon, authenticated;
grant insert (user_id, session_id, chapters, topics, total_questions) on public.viva_sessions to authenticated;

revoke insert, update, delete on public.viva_answers from anon, authenticated;
