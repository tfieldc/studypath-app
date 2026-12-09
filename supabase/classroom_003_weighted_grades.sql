-- StudyPath Classroom, step 3: weighted grades (types of work per subject, each with a weight).
-- Already applied to project studypath-classroom-ca. Run after classroom_002_subjects_progress.sql to recreate.

create table public.grade_categories (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.class_subjects(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  weight numeric not null check (weight > 0 and weight <= 100),
  created_at timestamptz not null default now()
);
create index on public.grade_categories (subject_id);

alter table public.assessments add column category_id uuid references public.grade_categories(id) on delete set null;
create index on public.assessments (category_id);

create or replace function public.check_assessment_subject() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.subject_id is not null and not exists (
    select 1 from class_subjects cs join students s on s.class_id = cs.class_id
    where cs.id = new.subject_id and s.id = new.student_id) then
    raise exception 'That subject is not part of this student''s class';
  end if;
  if new.category_id is not null and not exists (
    select 1 from grade_categories gc where gc.id = new.category_id and gc.subject_id = new.subject_id) then
    raise exception 'That type of work does not belong to the chosen subject';
  end if;
  return new;
end $$;

alter table public.grade_categories enable row level security;
create policy "teacher manages categories" on public.grade_categories for all
  using (public.is_class_teacher(public.subject_class(subject_id))) with check (public.is_class_teacher(public.subject_class(subject_id)));
create policy "parent reads categories" on public.grade_categories for select
  using (public.parent_in_class(public.subject_class(subject_id)));

revoke all on public.grade_categories from anon, authenticated;
grant select, delete on public.grade_categories to authenticated;
grant insert (subject_id, name, weight) on public.grade_categories to authenticated;
grant update (name, weight) on public.grade_categories to authenticated;
grant insert (category_id) on public.assessments to authenticated;
grant update (category_id) on public.assessments to authenticated;
