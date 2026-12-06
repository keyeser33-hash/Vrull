-- Vala 4 (SPEC §0.3l, V113–V119): llogaria, profili, njësia e peshës, sugjerimet. Vetëm shtesë.
--
-- 1. user_settings: weight_unit (V115), display_name dhe avatar (V116). Sinkronizohen si kolonat e tjera; një app i
--    vjetër që nuk i njeh nuk i dërgon, ndaj vlera e serverit mbetet.
-- 2. feedback (V117): sugjerimet dhe problemet që dërgon përdoruesi nga "Ndihmë dhe sugjerime". Nuk sinkronizohet me
--    telefonin: secili shton vetëm për veten, vetëm admini (app_metadata.vrull_admin) i lexon dhe i shënon të lexuara.
-- 3. delete_my_account(check_only) (V113): fshin përdoruesin që thërret; çdo tabelë e tij ka `on delete cascade` te
--    auth.users. Skedarët e Storage-it i fshin app-i para thirrjes (Storage nuk lejon fshirje me SQL). Llogaria e adminit
--    nuk fshihet nga app-i. Me `check_only => true` bën vetëm kontrollet dhe nuk fshin: app-i e thërret para skedarëve,
--    që një admin ose një funksion që mungon të mos lërë llogarinë pa fotot.

alter table public.user_settings
  add column weight_unit text not null default 'kg' check (weight_unit in ('kg', 'lb')),
  add column display_name text check (char_length(btrim(display_name)) between 1 and 24),
  add column avatar text check (avatar like 'data:image/jpeg;base64,%' and char_length(avatar) <= 16000);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('idea', 'problem')),
  body text not null check (char_length(btrim(body)) between 10 and 1000),
  app_version text check (char_length(app_version) <= 20),
  diagnostics jsonb not null default '{}'::jsonb
    check (jsonb_typeof(diagnostics) = 'object' and pg_column_size(diagnostics) < 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index feedback_created_idx on public.feedback (created_at desc);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select, insert, update on public.feedback to authenticated;
grant select, insert, update, delete on public.feedback to service_role;

-- Secili shton vetëm për veten.
create policy feedback_insert on public.feedback for insert to authenticated
  with check ((select auth.uid()) = user_id);
-- Vetëm admini lexon dhe shënon të lexuar.
create policy feedback_select on public.feedback for select to authenticated
  using (coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true');
create policy feedback_update on public.feedback for update to authenticated
  using (coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true')
  with check (coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true');

create function public.delete_my_account(check_only boolean default false) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if exists (select 1 from auth.users where id = uid and coalesce((raw_app_meta_data ->> 'vrull_admin')::boolean, false)) then
    raise exception 'admin_account' using errcode = '42501';
  end if;
  if check_only then
    return;
  end if;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account(boolean) from public, anon;
grant execute on function public.delete_my_account(boolean) to authenticated;

-- Kontrolli pas nisjes (vetëm lexim):
--   select column_name, data_type, column_default from information_schema.columns
--     where table_schema = 'public' and table_name = 'user_settings' and column_name in ('weight_unit', 'display_name', 'avatar');
--   select relrowsecurity from pg_class where oid = 'public.feedback'::regclass;
--   select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'feedback';
--   select p.prosecdef, has_function_privilege('anon', p.oid, 'execute') as anon_exec,
--          has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
--     from pg_proc p where p.proname = 'delete_my_account';
