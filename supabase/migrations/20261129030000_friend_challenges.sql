-- Miqtë, vala 4b (V89–V93): sfida e javës dhe "Bravo". Vetëm shtesë; kërkon 20261129020000_friends.sql.
--
-- 1. friend_challenges: një sfidë për javë (çelësi është e hëna) për gjithë grupin. Çdo i hyrë e lexon dhe mund ta
--    vendosë; zgjedhja e parë e javës mbetet (pa UPDATE dhe pa DELETE), e dyta shkon te java tjetër.
-- 2. friend_cheers: "Bravo" për një stërvitje ose rekord të një miku. Çdo i hyrë i lexon (numërohen te "Së fundi");
--    secili jep dhe heq vetëm të vetat, dhe jo vetes.
--
-- Asnjëra nuk mban të dhëna stërvitjeje ose ushqimi: vetëm llojin e sfidës dhe çelësin e ngjarjes.

create table public.friend_challenges (
  monday date primary key check (extract(isodow from monday) = 1),
  kind text not null check (kind in ('training', 'food', 'protein', 'water', 'record')),
  target smallint not null check (target between 1 and 7),
  title text check (title is null or char_length(btrim(title)) between 1 and 40),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.friend_challenges enable row level security;
revoke all on public.friend_challenges from anon, authenticated;
grant select, insert on public.friend_challenges to authenticated;
grant select, insert, update, delete on public.friend_challenges to service_role;

create policy challenges_select on public.friend_challenges for select to authenticated using (true);
-- Vetëm për vete, dhe vetëm për këtë javë ose javën tjetër (jo javë të shkuara ose të largëta).
create policy challenges_insert on public.friend_challenges for insert to authenticated
  with check (
    (select auth.uid()) = created_by
    and monday >= (current_date - 7)
    and monday <= (current_date + 14)
  );

create table public.friend_cheers (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  -- "s|<data>|<emri i ditës>" ose "r|<data>|<ushtrimi>" (src/friends/challenge.ts).
  subject text not null check (char_length(subject) between 5 and 120 and subject ~ '^[sr]\|\d{4}-\d{2}-\d{2}\|'),
  created_at timestamptz not null default now(),
  unique (from_user, to_user, subject),
  check (from_user <> to_user)
);
create index friend_cheers_recent_idx on public.friend_cheers (created_at desc);
alter table public.friend_cheers enable row level security;
revoke all on public.friend_cheers from anon, authenticated;
grant select, insert, delete on public.friend_cheers to authenticated;
grant select, insert, update, delete on public.friend_cheers to service_role;

create policy cheers_select on public.friend_cheers for select to authenticated using (true);
create policy cheers_insert on public.friend_cheers for insert to authenticated
  with check ((select auth.uid()) = from_user);
create policy cheers_delete on public.friend_cheers for delete to authenticated
  using ((select auth.uid()) = from_user);

-- Prova pas nisjes: supabase/tests/friends_rls.sql (pjesa "4b").
