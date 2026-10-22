create table if not exists public.schedules (
  id text primary key,
  category text not null check (category in ('homeroom', 'department', 'subject', 'training')),
  title text not null,
  date date not null,
  start_time text not null default '',
  end_time text not null default '',
  place text not null default '',
  memo text not null default '',
  reminder_minutes integer check (reminder_minutes is null or reminder_minutes >= 0),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.schedules
add column if not exists reminder_minutes integer;

alter table public.schedules
drop constraint if exists schedules_category_check;

alter table public.schedules
add constraint schedules_category_check
check (category in ('homeroom', 'department', 'subject', 'training'));

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'schedules_reminder_minutes_check'
  ) then
    alter table public.schedules
    add constraint schedules_reminder_minutes_check
    check (reminder_minutes is null or reminder_minutes >= 0);
  end if;
end $$;

alter table public.schedules enable row level security;

drop policy if exists "Public read schedules" on public.schedules;
drop policy if exists "Public insert schedules" on public.schedules;
drop policy if exists "Public update schedules" on public.schedules;
drop policy if exists "Public delete schedules" on public.schedules;

create policy "Public read schedules"
on public.schedules
for select
to anon
using (true);

create policy "Public insert schedules"
on public.schedules
for insert
to anon
with check (true);

create policy "Public update schedules"
on public.schedules
for update
to anon
using (true)
with check (true);

create policy "Public delete schedules"
on public.schedules
for delete
to anon
using (true);

create index if not exists schedules_date_idx on public.schedules (date);
create index if not exists schedules_category_idx on public.schedules (category);
create index if not exists schedules_completed_idx on public.schedules (completed);

create table if not exists public.work_tasks (
  id text primary key,
  category text not null check (category in ('homeroom', 'department', 'subject', 'training')),
  title text not null,
  start_date date not null,
  end_date date not null,
  memo text not null default '',
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

alter table public.work_tasks
drop constraint if exists work_tasks_category_check;

alter table public.work_tasks
add constraint work_tasks_category_check
check (category in ('homeroom', 'department', 'subject', 'training'));

alter table public.work_tasks enable row level security;

drop policy if exists "Public read work tasks" on public.work_tasks;
drop policy if exists "Public insert work tasks" on public.work_tasks;
drop policy if exists "Public update work tasks" on public.work_tasks;
drop policy if exists "Public delete work tasks" on public.work_tasks;

create policy "Public read work tasks"
on public.work_tasks
for select
to anon
using (true);

create policy "Public insert work tasks"
on public.work_tasks
for insert
to anon
with check (true);

create policy "Public update work tasks"
on public.work_tasks
for update
to anon
using (true)
with check (true);

create policy "Public delete work tasks"
on public.work_tasks
for delete
to anon
using (true);

create index if not exists work_tasks_period_idx on public.work_tasks (start_date, end_date);
create index if not exists work_tasks_category_idx on public.work_tasks (category);
create index if not exists work_tasks_completed_idx on public.work_tasks (completed);

create table if not exists public.page_settings (
  person_id text primary key,
  header_title text not null default '',
  header_eyebrow text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.page_settings enable row level security;

drop policy if exists "Public read page settings" on public.page_settings;
drop policy if exists "Public insert page settings" on public.page_settings;
drop policy if exists "Public update page settings" on public.page_settings;

create policy "Public read page settings"
on public.page_settings
for select
to anon
using (true);

create policy "Public insert page settings"
on public.page_settings
for insert
to anon
with check (true);

create policy "Public update page settings"
on public.page_settings
for update
to anon
using (true)
with check (true);

-- 행사 관리(A 페이지 보조 탭)
create table if not exists public.school_events (
  id text primary key,
  title text not null,
  start_date date,
  end_date date,
  owner text not null default '',
  memo text not null default '',
  stages jsonb not null default '["기획","안내","접수·제출","준비","실시","정리"]'::jsonb,
  current_stage integer not null default 0 check (current_stage >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_event_logs (
  id text primary key,
  event_id text not null references public.school_events (id) on delete cascade,
  log_date date not null,
  type text not null check (type in ('notice', 'submit', 'plan', 'note')),
  content text not null,
  target text not null default '',
  due_date date,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists school_event_logs_event_idx on public.school_event_logs (event_id);
create index if not exists school_event_logs_date_idx on public.school_event_logs (log_date);

alter table public.school_events enable row level security;
alter table public.school_event_logs enable row level security;

drop policy if exists "Public read school events" on public.school_events;
drop policy if exists "Public insert school events" on public.school_events;
drop policy if exists "Public update school events" on public.school_events;
drop policy if exists "Public delete school events" on public.school_events;
create policy "Public read school events" on public.school_events for select to anon using (true);
create policy "Public insert school events" on public.school_events for insert to anon with check (true);
create policy "Public update school events" on public.school_events for update to anon using (true) with check (true);
create policy "Public delete school events" on public.school_events for delete to anon using (true);

drop policy if exists "Public read school event logs" on public.school_event_logs;
drop policy if exists "Public insert school event logs" on public.school_event_logs;
drop policy if exists "Public update school event logs" on public.school_event_logs;
drop policy if exists "Public delete school event logs" on public.school_event_logs;
create policy "Public read school event logs" on public.school_event_logs for select to anon using (true);
create policy "Public insert school event logs" on public.school_event_logs for insert to anon with check (true);
create policy "Public update school event logs" on public.school_event_logs for update to anon using (true) with check (true);
create policy "Public delete school event logs" on public.school_event_logs for delete to anon using (true);
