-- Cross-questioning: the one follow-up asked for a partly right answer, the reply, and the mark before
-- the reply raised it. grader says who marked the answer (llm, keywords when the AI failed, rules for blanks).
alter table public.viva_answers add column follow_up_question text;
alter table public.viva_answers add column follow_up_answer text;
alter table public.viva_answers add column score_before_follow_up numeric;
alter table public.viva_answers add column grader text;
