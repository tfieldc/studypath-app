-- StudyPath Classroom: a score can't be more than what it's out of (so never over 100%),
-- and "out of" can't be more than 1000. Negative scores were already blocked.
-- NOT VALID: applies to new and changed scores only, so any older rows don't stop this from applying.
alter table public.assessments
  add constraint assessments_score_not_over_max check (score <= max_score) not valid,
  add constraint assessments_max_score_limit check (max_score <= 1000) not valid;
