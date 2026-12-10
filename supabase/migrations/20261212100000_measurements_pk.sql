-- Vala 10 (SPEC §0.3r, V147), hapi 2 nga 2: çelësi kryesor i matjeve bëhet (user_id, id).
-- Niset pas lëshimit të 0.49.0, kur telefonat shkruajnë me `onConflict: 'user_id,id'`. Një app më i vjetër s'e shkruan
-- dot më tabelën (serveri s'ka më çelës unik vetëm te id): matjet e tij mbeten në telefon, të refuzuara, dhe provohen
-- sërish pas përditësimit. Asnjë rresht nuk ndryshon. Asnjë tabelë nuk e tregon body_measurements me çelës të huaj.

alter table public.body_measurements drop constraint body_measurements_pkey;
alter table public.body_measurements add constraint body_measurements_pkey primary key (user_id, id);
alter table public.body_measurements drop constraint body_measurements_user_id_id;

-- Kontrolli:
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'public.body_measurements'::regclass and contype in ('p', 'u') order by conname;
--   → body_measurements_pkey PRIMARY KEY (user_id, id), dhe asnjë kufizim tjetër unik.
