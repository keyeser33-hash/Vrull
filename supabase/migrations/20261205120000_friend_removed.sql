-- Miqtë, V99a (auditimi i 04.12.2026): pronari heq një mik nga grupi. Vetëm shtesë; kërkon 20261129020000_friends.sql
-- dhe 20261129030000_friend_challenges.sql. Ndryshojnë politikat e leximit të tabelave të grupit dhe
-- shtohen politika kufizuese për shkrimet e të hequrit.
--
-- 1. friend_removed: kush është hequr nga grupi. Vetëm pronari (app_metadata.vrull_admin) shton, heq dhe i sheh të
--    gjithë; i hequri sheh vetëm rreshtin e vet, që app-i i tij të tregojë "Nuk je më në grup" në vend të gabimit.
-- 2. friend_is_removed(uuid): kontrolli i politikave. Është security definer, sepse politika e lexon friend_removed
--    si përdoruesi që pyet, dhe ai nuk i sheh rreshtat e të tjerëve.
-- 3. Politikat e leximit (friend_cards, friend_challenges, friend_cheers): (a) karta dhe "Bravo" e të hequrit nuk
--    duken për askënd tjetër (pronari e sheh kartën e tij, që ta kthejë mbrapsht); (b) i hequri nuk lexon asgjë nga
--    grupi, përveç kartës së vet.
--
-- Asnjë tabelë e të dhënave të vërteta (setet, ushqimi, matjet) nuk ndryshon. Tabela nuk sinkronizohet me telefonin.

create table public.friend_removed (
  user_id uuid primary key references auth.users (id) on delete cascade,
  removed_at timestamptz not null default now(),
  removed_by uuid default auth.uid() references auth.users (id) on delete set null
);
alter table public.friend_removed enable row level security;
revoke all on public.friend_removed from anon, authenticated;
grant select, insert, delete on public.friend_removed to authenticated;
grant select, insert, update, delete on public.friend_removed to service_role;

create function public.friend_is_removed(uid uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.friend_removed where user_id = uid) $$;
revoke all on function public.friend_is_removed(uuid) from public, anon;
grant execute on function public.friend_is_removed(uuid) to authenticated, service_role;

-- Pronari sheh të gjithë; i hequri sheh vetëm veten.
create policy removed_select on public.friend_removed for select to authenticated
  using (
    coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true'
    or (select auth.uid()) = user_id
  );
-- Vetëm pronari heq dikë, jo veten.
create policy removed_insert on public.friend_removed for insert to authenticated
  with check (
    coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true'
    and user_id <> (select auth.uid())
    and removed_by = (select auth.uid())
  );
create policy removed_delete on public.friend_removed for delete to authenticated
  using (coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true');

-- Kartat: karta ime gjithmonë; të tjerat vetëm kur unë nuk jam hequr dhe zotëruesi i kartës nuk është hequr
-- (pronari i sheh të gjitha).
drop policy cards_select on public.friend_cards;
create policy cards_select on public.friend_cards for select to authenticated
  using (
    (select auth.uid()) = user_id
    or coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true'
    or (not public.friend_is_removed(user_id) and not public.friend_is_removed((select auth.uid())))
  );

-- Sfida: i hequri nuk lexon asgjë.
drop policy challenges_select on public.friend_challenges;
create policy challenges_select on public.friend_challenges for select to authenticated
  using (not public.friend_is_removed((select auth.uid())));

-- "Bravo": i hequri nuk lexon asgjë dhe "Bravo" e të hequrit (dhënë ose marrë) nuk duken.
drop policy cheers_select on public.friend_cheers;
create policy cheers_select on public.friend_cheers for select to authenticated
  using (
    not public.friend_is_removed((select auth.uid()))
    and not public.friend_is_removed(from_user)
    and not public.friend_is_removed(to_user)
  );

-- Shkrimet: i hequri nuk shkruan më te grupi (karta, sfidat, "Bravo"). Politika kufizuese (restrictive) shtohen
-- me AND te ato ekzistuese, ndaj politikat e 4a/4b mbeten siç janë.
create policy cards_insert_not_removed on public.friend_cards as restrictive for insert to authenticated
  with check (not public.friend_is_removed((select auth.uid())));
create policy cards_update_not_removed on public.friend_cards as restrictive for update to authenticated
  using (not public.friend_is_removed((select auth.uid())))
  with check (not public.friend_is_removed((select auth.uid())));
create policy challenges_insert_not_removed on public.friend_challenges as restrictive for insert to authenticated
  with check (not public.friend_is_removed((select auth.uid())));
create policy cheers_insert_not_removed on public.friend_cheers as restrictive for insert to authenticated
  with check (not public.friend_is_removed((select auth.uid())));

-- Prova pas nisjes (vetëm lexim; zëvendëso <ID> me id-në e një përdoruesi): shih docs/TICKETS.md, "Vala 0.35".
-- select tablename, policyname, cmd from pg_policies
--   where tablename in ('friend_removed', 'friend_cards', 'friend_challenges', 'friend_cheers') order by 1, 2;
-- select routine_name from information_schema.routines where routine_schema = 'public' and routine_name = 'friend_is_removed';
-- select relrowsecurity from pg_class where oid = 'public.friend_removed'::regclass;  -- pritet true
-- select count(*) from public.friend_removed;  -- në SQL Editor (rol postgres) pritet 0 para se të heqësh dikë
