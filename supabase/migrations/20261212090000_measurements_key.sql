-- Vala 10 (SPEC §0.3r, V147), hapi 1 nga 2: çelësi i matjeve bëhet (user_id, id).
-- Id-ja e një matjeje del nga llogaria dhe data (id natyrore, V119), ndaj një mik që e njeh llogarinë mund të provonte
-- një rresht me atë id dhe të mësonte nga konflikti i çelësit kryesor në cilat ditë je matur. Me çelësin (user_id, id)
-- rreshti i mikut nuk përplaset më me tëndin. Asnjë rresht nuk ndryshon.
-- Ky hap shton vetëm kufizimin unik, që app-i 0.49.0 e përdor (`onConflict: 'user_id,id'`); app-et e vjetra shkruajnë
-- ende me `id`. Hapi 2 (20261212100000_measurements_pk.sql) e bën çelës kryesor pasi telefonat të jenë përditësuar.

alter table public.body_measurements
  add constraint body_measurements_user_id_id unique (user_id, id);

-- Kontrolli:
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'public.body_measurements'::regclass and contype in ('p', 'u') order by conname;
