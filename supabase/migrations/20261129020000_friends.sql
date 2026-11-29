-- Miqtë, vala 4a (V84–V88; SPEC §0.5 "§3 (Supabase)"). Vetëm shtesë: asnjë tabelë ekzistuese nuk ndryshon.
--
-- 1. friend_invites: kodet e ftesës. I krijon vetëm pronari (app_metadata.vrull_admin); i përdor funksioni Edge
--    `invite-redeem`, me çelësin sekret, për të krijuar llogarinë e mikut. Kodi vlen 7 ditë dhe një herë.
-- 2. friend_cards: një kartë për person, e shkruar nga telefoni i tij: emri dhe një kopje e ngushtë e asaj që V5 e
--    bën të dukshme (programi, stërvitjet e mbyllura, rekordet, vargu). Të gjitha llogaritë e këtij projekti janë
--    një grup (V85), ndaj çdo i hyrë i lexon kartat. Tabelat e tjera mbeten `user_id = auth.uid()`: miku nuk merr
--    asnjë leje leximi te setet, pesha, matjet, fotot apo ushqimi.
--
-- Asnjëra nuk sinkronizohet me bazën lokale të telefonit: lexohen dhe shkruhen drejt, vetëm me internet.

create table public.friend_invites (
  id uuid primary key default gen_random_uuid(),
  -- 8 shenja pa 0, O, 1, I dhe L (src/friends/card.ts).
  code text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{8}$'),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null
);
create index friend_invites_owner_idx on public.friend_invites (created_by, created_at desc);
alter table public.friend_invites enable row level security;
revoke all on public.friend_invites from anon, authenticated;
grant select, insert, delete on public.friend_invites to authenticated;
grant select, insert, update, delete on public.friend_invites to service_role;

-- Pronari sheh ftesat e veta.
create policy invites_select on public.friend_invites for select to authenticated
  using ((select auth.uid()) = created_by);
-- Vetëm admini krijon, vetëm për vete, të hapura dhe jo më gjatë se 7 ditë.
create policy invites_insert on public.friend_invites for insert to authenticated
  with check (
    (select auth.uid()) = created_by
    and coalesce((select auth.jwt()) -> 'app_metadata' ->> 'vrull_admin', 'false') = 'true'
    and used_at is null
    and used_by is null
    and expires_at <= now() + interval '7 days 1 minute'
  );
-- Një ftesë e papërdorur mund të hiqet nga ai që e krijoi.
create policy invites_delete on public.friend_invites for delete to authenticated
  using ((select auth.uid()) = created_by and used_at is null);

create table public.friend_cards (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 24),
  -- { program, streakWeeks, recordsTotal, sessions: [...], records: [...] }; app-i e pastron kur e lexon (parseCard).
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) < 20000),
  updated_at timestamptz not null default now()
);
alter table public.friend_cards enable row level security;
revoke all on public.friend_cards from anon, authenticated;
grant select, insert, update on public.friend_cards to authenticated;
grant select, insert, update, delete on public.friend_cards to service_role;

-- Një grup: çdo i hyrë lexon kartat (V85). anon nuk lexon asgjë.
create policy cards_select on public.friend_cards for select to authenticated using (true);
-- Secili shkruan vetëm kartën e vet.
create policy cards_insert on public.friend_cards for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy cards_update on public.friend_cards for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Prova pas nisjes (vetëm lexim): shih docs/TICKETS.md, "Vala 4a · Miqtë".
