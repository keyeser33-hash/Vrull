-- 0.45.0 (Vala 8a; SPEC V134–V136, §0.3p): Admini i Listës së Vrullit dhe fotot e pjatave. Vetëm shtesë: asnjë
-- kolonë ekzistuese nuk ndryshon, dhe app-et 0.44 vazhdojnë të sinkronizojnë.
--
-- Modeli (V134): skedarët e app-it janë versioni 1 i listës (21 298 ushqime). Serveri mban vetëm ndryshimet e
-- Adminit mbi to: rreshtat e ndryshuar, pjatat e reja dhe ushqimet e hequra (deleted_at). Telefoni merr rreshtat
-- "publikuar" me list_version më të madh se i veti.
--
-- 1. food_catalog_versions: rreshti i versionit 1 (skedarët), që list_version e rreshtave të ketë ku të referojë.
-- 2. food_catalog: fotoja (burimi dhe licenca, V136), ikona e zgjedhur nga Admini dhe receta e plotë e pjatës.
-- 3. food_catalog_drafts: draftet dhe "gati" të Adminit, të padukshme për të tjerët. Publikimi i kopjon te
--    food_catalog, që rreshti i publikuar të mos fshihet nga telefonat kur Admini e ndryshon sërish.
-- 4. publish_food_catalog(notes): një transaksion: versioni i ri, rreshtat "gati" te lista, draftet e tyre hiqen.
-- 5. Storage "food-photos": fotot e pjatave, private; përdoruesi lexon fotot e rreshtave të publikuar, i shkruan vetëm Admini.

-- 1. Versioni 1 = skedarët që vijnë me app-in.
insert into public.food_catalog_versions (version, published_at, row_count, notes)
values (1, '2026-11-16 00:00:00+00', 21298, 'Skedarët e app-it: 21 298 ushqime')
on conflict (version) do nothing;

-- 2. Kolonat e reja të listës.
alter table public.food_catalog
  -- { "path": "vrull-dish-byrek/1733480000000.jpg", "source": "Vrull", "author": "...", "url": "https://...",
  --   "license": "own" | "CC0-1.0" | "CC-BY-4.0" | "CC-BY-SA-4.0" }. "own" = e bërë nga Admini për Vrullin.
  add column photo jsonb check (
    photo is null or (
      jsonb_typeof(photo) = 'object'
      and photo ->> 'path' ~ '^[a-z0-9][a-z0-9-]{2,79}/[0-9]{10,16}\.(jpg|webp)$'
      and char_length(coalesce(photo ->> 'source', '')) between 1 and 120
      and (photo ->> 'license') in ('own', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0')
      and char_length(coalesce(photo ->> 'author', '')) <= 120
      and char_length(coalesce(photo ->> 'url', '')) <= 500
    )
  ),
  -- Çelësi i ikonës së Vrullit (src/catalog/food-icons.ts); bosh = rregullat e food-icon-map.ts.
  add column icon text check (icon is null or icon ~ '^[a-z0-9-]{1,40}$'),
  -- Pjesa tjetër e recetës së pjatës (CatalogDish pa përbërësit): { source: { label, title, url }, estimates[],
  -- estimate, readers, note: { sq, en }, portion: { sq, en }, cooked_weight_g }.
  add column recipe jsonb check (recipe is null or jsonb_typeof(recipe) = 'object');

-- 3. Draftet e Adminit.
create table public.food_catalog_drafts (
  -- I njëjti ID me rreshtin e listës që ndryshon, ose ID e re ("vrull-dish-tave-dheu").
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  -- Rreshti i plotë me kolonat e food_catalog (pa id, status, list_version, updated_at). Kontrollet e
  -- food_catalog vlejnë në publikim; app-i i kontrollon edhe para ruajtjes (src/catalog/admin.ts).
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  status text not null default 'draft' check (status in ('draft', 'gati')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.food_catalog_drafts enable row level security;
revoke all on public.food_catalog_drafts from anon, authenticated;
grant select, insert, update, delete on public.food_catalog_drafts to authenticated;
grant select, insert, update, delete on public.food_catalog_drafts to service_role;
create policy admin_all on public.food_catalog_drafts for all to authenticated
  using (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false))
  with check (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false));

-- 4. Publikimi. security invoker: RLS-ja e Adminit vlen brenda funksionit; një tjetër merr 42501.
create or replace function public.publish_food_catalog(notes text default null)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  next_version int;
  ready int;
  picked jsonb;
begin
  if not coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  -- Dy publikime njëherësh: i dyti pret të parin dhe merr versionin pas tij.
  perform pg_advisory_xact_lock(hashtext('publish_food_catalog'));
  -- Draftet "gati" lexohen dhe fshihen në të njëjtin hap (një snapshot): një draft që Admini e shënon "gati" gjatë
  -- publikimit nuk fshihet pa u publikuar. Fshirja kthen rreshtat që ushqejnë futjen më poshtë (versioni futet para tyre, FK).
  with taken as (
    delete from public.food_catalog_drafts where status = 'gati' returning id, data
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data)), '[]'::jsonb) into picked from taken;
  ready := jsonb_array_length(picked);
  if ready = 0 then
    raise exception 'nothing_ready' using errcode = 'P0001';
  end if;
  select greatest(coalesce(max(version), 1), 1) + 1 into next_version from public.food_catalog_versions;
  insert into public.food_catalog_versions (version, row_count, notes)
  values (next_version, ready, left(publish_food_catalog.notes, 500));

  insert into public.food_catalog as c (
    id, source, source_id, license, name_en, name_source, name_sq, name_sq_checked, food_group, kcal, protein_g,
    carbs_g, carbs_note, fat_g, fiber_g, portions, ingredients, recipe_source, also_in, common_rank, photo, icon, recipe,
    deleted_at, status, list_version, updated_at
  )
  select
    d_id.id, r.source, r.source_id, r.license, r.name_en, r.name_source, r.name_sq, coalesce(r.name_sq_checked, false),
    r.food_group, r.kcal, r.protein_g, r.carbs_g, r.carbs_note, r.fat_g, r.fiber_g, coalesce(r.portions, '[]'::jsonb),
    r.ingredients, r.recipe_source, coalesce(r.also_in, '{}'), r.common_rank, r.photo, r.icon, r.recipe,
    r.deleted_at, 'publikuar', next_version, now()
  from jsonb_array_elements(picked) d
  cross join lateral jsonb_populate_record(null::public.food_catalog, d.value -> 'data') r
  cross join lateral (select d.value ->> 'id' as id) d_id
  on conflict (id) do update set
    source = excluded.source, source_id = excluded.source_id, license = excluded.license,
    name_en = excluded.name_en, name_source = excluded.name_source, name_sq = excluded.name_sq,
    name_sq_checked = excluded.name_sq_checked, food_group = excluded.food_group, kcal = excluded.kcal,
    protein_g = excluded.protein_g, carbs_g = excluded.carbs_g, carbs_note = excluded.carbs_note, fat_g = excluded.fat_g, fiber_g = excluded.fiber_g,
    portions = excluded.portions, ingredients = excluded.ingredients, recipe_source = excluded.recipe_source,
    also_in = excluded.also_in, common_rank = excluded.common_rank, photo = excluded.photo, icon = excluded.icon,
    recipe = excluded.recipe, deleted_at = excluded.deleted_at, status = 'publikuar',
    list_version = excluded.list_version, updated_at = now();

  return next_version;
end;
$$;
revoke execute on function public.publish_food_catalog(text) from public, anon;
grant execute on function public.publish_food_catalog(text) to authenticated;

-- 5. Fotot e pjatave: <id e ushqimit>/<koha në ms>.jpg, deri 512 KB (app-i i zvogëlon në 1 200 px).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('food-photos', 'food-photos', false, 524288, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
-- Një përdorues lexon vetëm fotot e rreshtave të publikuar (dhe jo të hequr); Admini çdo foto, edhe të drafteve.
create policy food_photos_select on storage.objects for select to authenticated
  using (
    bucket_id = 'food-photos'
    and (
      coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false)
      or exists (
        select 1 from public.food_catalog c
        where c.photo ->> 'path' = name and c.status = 'publikuar' and c.deleted_at is null
      )
    )
  );
create policy food_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'food-photos' and coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false));
create policy food_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'food-photos' and coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false))
  with check (bucket_id = 'food-photos' and coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false));
create policy food_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'food-photos' and coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin')::boolean, false));

-- Kontrolli (pritet: versioni 1, 3 kolonat e reja, tabela e drafteve me RLS dhe 1 politikë, funksioni, kova
-- private me 4 politika):
--   select version, row_count from public.food_catalog_versions;
--   select column_name from information_schema.columns where table_name = 'food_catalog'
--     and column_name in ('photo', 'icon', 'recipe');
--   select relrowsecurity from pg_class where relname = 'food_catalog_drafts';
--   select proname, prosecdef from pg_proc where proname = 'publish_food_catalog';
--   select id, public, file_size_limit from storage.buckets where id = 'food-photos';
--   select policyname from pg_policies where schemaname = 'storage' and policyname like 'food_photos_%';

-- Prodhuar nga Claude (AI); rishikohet nga Andi
