-- StudyPath Classroom: a score can't be more than what it's out of (so never over 100%),
-- and "out of" can't be more than 1000. Negative scores were already blocked.
-- Applied to the live database on 2026-12-09 (no existing scores broke these rules).
alter table public.assessments
  add constraint assessments_score_not_over_max check (score <= max_score),
  add constraint assessments_max_score_limit check (max_score <= 1000);
