-- Vala 3 (V110, V112; SPEC §0.3k).
-- Superset-et dhe qarqet: slotet e njëpasnjëshme të një dite me të njëjtin numër grupi bëhen një grup
-- (2 superset, 3–4 qark). Null = ushtrim vetëm. Vetëm zgjerim: asnjë rresht ekzistues nuk ndryshon.
alter table public.program_slots
  add column if not exists superset_group smallint check (superset_group between 1 and 20);

-- Kardio: një rresht për çdo herë, me datën e ditës së ushqimit (V46), llojin, minutat, distancën dhe intensitetin.
create table public.cardio_logs (
  date date not null,
  kind text not null check (kind in ('walk', 'run', 'cycle', 'elliptical', 'row', 'swim', 'stairs', 'jump_rope', 'hike', 'other')),
  minutes smallint not null check (minutes between 1 and 600),
  distance_km numeric(5, 2) check (distance_km is null or distance_km between 0 and 300),
  intensity text not null default 'moderate' check (intensity in ('moderate', 'vigorous')),
  logged_at timestamptz not null default now()
);
select private.setup_sync_table('cardio_logs');

create index cardio_logs_date_idx on public.cardio_logs (user_id, date);
