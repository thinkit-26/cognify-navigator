-- An optional name for a paper (e.g. "Set 2, Delhi"), so papers of the same exam and year can be told apart.
alter table public.pyq_papers add column title text;
