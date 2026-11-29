-- Prova e lejeve të Miqve (valët 4a dhe 4b, V84–V93), pas migrimeve 20261129020000_friends.sql dhe
-- 20261129030000_friend_challenges.sql.
-- A është pronari (vrull_admin), B është mik. Pritet: të dy lexojnë kartat e grupit; secili shkruan vetëm të vetën;
-- vetëm pronari krijon ftesë dhe vetëm ai e sheh; anon nuk lexon asgjë; B nuk lexon dot setet e A-së.
-- Gjithçka ndodh në një transaksion që kthehet mbrapsht: projekti nuk ndryshon.
-- Ekzekutimi: SQL Editor. Rezultati: një rresht me passed, failed = 0 dhe failures bosh.

begin;

create temporary table test_results (check_name text, ok boolean, detail text) on commit drop;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  n bigint;
  results text[] := '{}';
begin
  insert into auth.users (id, aud, role, email, created_at, updated_at)
  values (user_a, 'authenticated', 'authenticated', 'a-miq@test.invalid', now(), now()),
         (user_b, 'authenticated', 'authenticated', 'b-miq@test.invalid', now(), now());

  -- A, pronari: karta e vet dhe një ftesë.
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated', 'app_metadata', json_build_object('vrull_admin', true))::text, true);
  set local role authenticated;
  insert into public.friend_cards (user_id, name, payload) values (user_a, 'A', '{"program":"prove"}'::jsonb);
  insert into public.friend_invites (code) values ('ABCDEFGH');
  select count(*) into n from public.friend_invites;
  results := results || format('pronari sheh ftesën e vet|%s|%s', n = 1, n);
  begin
    insert into public.friend_invites (code, expires_at) values ('ABCDEFGJ', now() + interval '30 days');
    results := results || 'ftesa nuk zgjat mbi 7 ditë|false|u pranua'::text;
  exception when others then
    results := results || 'ftesa nuk zgjat mbi 7 ditë|true|refuzohet'::text;
  end;
  begin
    insert into public.friend_cards (user_id, name) values (user_b, 'I rremë');
    results := results || 'A nuk shkruan kartën e B-së|false|u pranua'::text;
  exception when others then
    results := results || 'A nuk shkruan kartën e B-së|true|refuzohet'::text;
  end;
  begin
    update public.friend_invites set used_at = now() where code = 'ABCDEFGH';
    get diagnostics n = row_count;
    results := results || format('pronari nuk e shënon vetë ftesën si të përdorur|%s|%s', n = 0, n);
  exception when insufficient_privilege then
    results := results || 'pronari nuk e shënon vetë ftesën si të përdorur|true|refuzohet'::text;
  end;

  -- B, miku.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friend_cards where user_id = user_a;
  results := results || format('B lexon kartën e A-së|%s|%s', n = 1, n);
  insert into public.friend_cards (user_id, name) values (user_b, 'B');
  select count(*) into n from public.friend_cards where user_id in (user_a, user_b);
  results := results || format('B sheh të dy kartat|%s|%s', n = 2, n);
  update public.friend_cards set name = 'I prishur' where user_id = user_a;
  get diagnostics n = row_count;
  results := results || format('B nuk ndryshon kartën e A-së|%s|%s', n = 0, n);
  select count(*) into n from public.friend_invites;
  results := results || format('B nuk sheh ftesat e A-së|%s|%s', n = 0, n);
  begin
    insert into public.friend_invites (code) values ('ABCDEFGK');
    results := results || 'B (jo admin) nuk krijon ftesë|false|u pranua'::text;
  exception when others then
    results := results || 'B (jo admin) nuk krijon ftesë|true|refuzohet'::text;
  end;
  begin
    insert into public.friend_cards (user_id, name) values (gen_random_uuid(), 'Dikush');
    results := results || 'B nuk shkruan kartë për dikë tjetër|false|u pranua'::text;
  exception when others then
    results := results || 'B nuk shkruan kartë për dikë tjetër|true|refuzohet'::text;
  end;
  -- Të dhënat e vërteta mbeten private: B nuk sheh asnjë set, peshë apo regjistrim ushqimi të askujt tjetër.
  select count(*) into n from public.set_logs where user_id <> user_b;
  results := results || format('B nuk sheh setet e të tjerëve|%s|%s', n = 0, n);
  select count(*) into n from public.body_measurements where user_id <> user_b;
  results := results || format('B nuk sheh matjet e të tjerëve|%s|%s', n = 0, n);
  select count(*) into n from public.diary_entries where user_id <> user_b;
  results := results || format('B nuk sheh ushqimin e të tjerëve|%s|%s', n = 0, n);

  -- 4b (pas 20261129030000_friend_challenges.sql): sfida e javës dhe "Bravo". B është ende i hyrë.
  insert into public.friend_challenges (monday, kind, target) values (date_trunc('week', current_date)::date, 'protein', 5);
  begin
    insert into public.friend_challenges (monday, kind, target) values (date_trunc('week', current_date)::date, 'water', 7);
    results := results || 'java ka vetëm një sfidë|false|u pranua e dyta'::text;
  exception when unique_violation then
    results := results || 'java ka vetëm një sfidë|true|refuzohet'::text;
  end;
  begin
    update public.friend_challenges set target = 1;
    get diagnostics n = row_count;
    results := results || format('sfida nuk ndryshohet|%s|%s', n = 0, n);
  exception when insufficient_privilege then
    results := results || 'sfida nuk ndryshohet|true|refuzohet'::text;
  end;
  begin
    insert into public.friend_challenges (monday, kind, target) values ((date_trunc('week', current_date) + interval '70 days')::date, 'food', 5);
    results := results || 'sfida vetëm për këtë javë ose tjetrën|false|u pranua'::text;
  exception when others then
    results := results || 'sfida vetëm për këtë javë ose tjetrën|true|refuzohet'::text;
  end;
  insert into public.friend_cheers (to_user, subject) values (user_a, 's|2026-12-07|Gjoks');
  select count(*) into n from public.friend_cheers where to_user = user_a;
  results := results || format('B jep Bravo për A-në|%s|%s', n = 1, n);
  begin
    insert into public.friend_cheers (from_user, to_user, subject) values (user_a, user_b, 's|2026-12-07|Gjoks');
    results := results || 'B nuk jep Bravo në emër të A-së|false|u pranua'::text;
  exception when others then
    results := results || 'B nuk jep Bravo në emër të A-së|true|refuzohet'::text;
  end;
  begin
    insert into public.friend_cheers (to_user, subject) values (user_b, 's|2026-12-07|Gjoks');
    results := results || 'askush nuk i jep Bravo vetes|false|u pranua'::text;
  exception when others then
    results := results || 'askush nuk i jep Bravo vetes|true|refuzohet'::text;
  end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friend_challenges;
  results := results || format('A lexon sfidën e vendosur nga B|%s|%s', n >= 1, n);
  delete from public.friend_cheers where to_user = user_a;
  get diagnostics n = row_count;
  results := results || format('A nuk heq Bravo-n e B-së|%s|%s', n = 0, n);

  -- anon.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  begin
    select count(*) into n from public.friend_cards;
    results := results || format('anon pa qasje te friend_cards|false|lexoi %s', n);
  exception when insufficient_privilege then
    results := results || 'anon pa qasje te friend_cards|true|refuzohet'::text;
  end;
  begin
    select count(*) into n from public.friend_invites;
    results := results || format('anon pa qasje te friend_invites|false|lexoi %s', n);
  exception when insufficient_privilege then
    results := results || 'anon pa qasje te friend_invites|true|refuzohet'::text;
  end;
  begin
    select count(*) into n from public.friend_challenges;
    results := results || format('anon pa qasje te friend_challenges|false|lexoi %s', n);
  exception when insufficient_privilege then
    results := results || 'anon pa qasje te friend_challenges|true|refuzohet'::text;
  end;
  begin
    select count(*) into n from public.friend_cheers;
    results := results || format('anon pa qasje te friend_cheers|false|lexoi %s', n);
  exception when insufficient_privilege then
    results := results || 'anon pa qasje te friend_cheers|true|refuzohet'::text;
  end;

  reset role;
  insert into test_results
  select split_part(r, '|', 1), split_part(r, '|', 2)::boolean, split_part(r, '|', 3) from unnest(results) as r;
end;
$$;

select
  count(*) filter (where ok) as passed,
  count(*) filter (where not ok) as failed,
  coalesce(string_agg(check_name || ' (' || detail || ')', '; ') filter (where not ok), '') as failures
from test_results;

rollback;
