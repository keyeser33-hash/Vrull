-- Vala 5 (SPEC §0.3m, V122, V124): zakonet dhe cikli. Vetëm shtesë: asnjë rresht ekzistues nuk ndryshon.
--
-- 1. habits (V122): deri në 6 zakone të përdoruesit, me ditët ISO të javës (1 = e hënë … 7 = e diel, si `training_days`).
-- 2. habit_logs (V122): një rresht për zakon dhe ditë ushqimi (V46); `done` false kur hiqet shenja, që id-ja natyrore
--    (V119) të mbetet e njëjta në dy telefona.
-- 3. cycle_logs (V124): fillimi dhe mbarimi i menstruacioneve. Privat: vetëm pronari e lexon (politikat e zakonshme);
--    asnjë funksion i miqve, i mentorit ose i AI-së nuk e lexon.
-- 4. user_settings.cycle_tracking (V124): i fikur për të gjithë.

create table public.habits (
  name text not null check (char_length(btrim(name)) between 1 and 40),
  days smallint[] not null default '{1,2,3,4,5,6,7}' check (cardinality(days) between 1 and 7 and days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  position smallint not null default 0 check (position between 0 and 99),
  archived_at timestamptz
);
select private.setup_sync_table('habits');

create table public.habit_logs (
  habit_id uuid not null references public.habits (id) on delete cascade,
  date date not null,
  done boolean not null default true
);
select private.setup_sync_table('habit_logs');

create unique index habit_logs_habit_date on public.habit_logs (habit_id, date) where deleted_at is null;
create index habit_logs_date_idx on public.habit_logs (user_id, date);

create table public.cycle_logs (
  start_date date not null,
  end_date date check (end_date is null or (end_date >= start_date and end_date <= start_date + 14))
);
select private.setup_sync_table('cycle_logs');

create unique index cycle_logs_user_start on public.cycle_logs (user_id, start_date) where deleted_at is null;

alter table public.user_settings
  add column cycle_tracking boolean not null default false;

-- Kontrolli pas nisjes (vetëm lexim):
--   select table_name, (select relrowsecurity from pg_class where oid = ('public.' || table_name)::regclass) as rls
--     from information_schema.tables where table_schema = 'public' and table_name in ('habits', 'habit_logs', 'cycle_logs');
--   select tablename, count(*) from pg_policies where schemaname = 'public' and tablename in ('habits', 'habit_logs', 'cycle_logs') group by 1;
--   select indexname from pg_indexes where schemaname = 'public' and tablename in ('habit_logs', 'cycle_logs');
--   select column_name, data_type, column_default from information_schema.columns
--     where table_schema = 'public' and table_name = 'user_settings' and column_name = 'cycle_tracking';
