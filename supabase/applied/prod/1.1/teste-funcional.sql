-- Teste funcional da 1.1 em produção, numa transação que termina em erro DE PROPÓSITO (nada fica gravado).
-- Contas sintéticas (e-mail .invalid), um lugar e uma noite sintéticos; os resultados voltam na mensagem do erro.
do $$
declare
  V uuid := gen_random_uuid(); F uuid := gen_random_uuid(); N uuid := gen_random_uuid(); S uuid := gen_random_uuid();
  sfx text := substr(md5(random()::text), 1, 6);
  terms text := private.current_terms_version();
  cat uuid; vid uuid; ev uuid; real_v uuid; j jsonb; k int; err text; r jsonb := '{}';
begin
  insert into auth.users (id, email) values (V, 't11v-'||sfx||'@fomo.invalid'), (F, 't11f-'||sfx||'@fomo.invalid'),
    (N, 't11n-'||sfx||'@fomo.invalid'), (S, 't11s-'||sfx||'@fomo.invalid');
  select id into cat from public.event_categories order by slug limit 1;
  insert into public.venues (name, kind, neighborhood, address, latitude, longitude, is_active)
    values ('Teste 1.1 '||sfx, 'bar', 'Teste', 'Teste', -10.5, -10.5, true) returning id into vid;
  insert into public.events (title, category_id, starts_at, ends_at, latitude, longitude, status, venue_id)
    values ('Noite teste', cat, now() - interval '1 hour', now() + interval '4 hours', -10.5, -10.5, 'approved', vid) returning id into ev;
  select id into real_v from public.venues where is_active and name not like 'Teste 1.1%' order by name limit 1;

  -- perfis e Termos (S fica sem aceite)
  perform set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', V::text, true); execute 'set local role authenticated';
  perform public.claim_profile('t11v_'||sfx, 'Teste V'); perform public.accept_terms(terms); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', F, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', F::text, true); execute 'set local role authenticated';
  perform public.claim_profile('t11f_'||sfx, 'Teste F'); perform public.accept_terms(terms); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', N, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', N::text, true); execute 'set local role authenticated';
  perform public.claim_profile('t11n_'||sfx, 'Teste N'); perform public.accept_terms(terms); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', S, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', S::text, true); execute 'set local role authenticated';
  perform public.claim_profile('t11s_'||sfx, 'Teste S'); execute 'reset role';
  insert into public.follows (follower_id, followee_id, status) values (V, F, 'accepted'), (F, V, 'accepted')
    on conflict (follower_id, followee_id) do update set status = 'accepted';

  -- check-ins: F amigo (amigos), N não amigo (público); S sem aceite tenta
  perform set_config('request.jwt.claims', json_build_object('sub', F, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', F::text, true); execute 'set local role authenticated';
  perform public.check_in(ev, 'friends', 0); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', N, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', N::text, true); execute 'set local role authenticated';
  perform public.check_in(ev, 'public', 0); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', S, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', S::text, true); execute 'set local role authenticated';
  err := null; begin perform public.check_in(ev, 'friends', 0); exception when others then err := sqlerrm; end;
  execute 'reset role';
  r := r || jsonb_build_object('01 sem aceite dos Termos não registra presença', coalesce(err ~ 'terms_required', false));

  -- V olha a ficha
  perform set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', V::text, true); execute 'set local role authenticated';
  j := public.venue_friends_now(vid);
  r := r || jsonb_build_object('02 amigo mútuo com check-in aparece', exists (select 1 from jsonb_array_elements(j->'friends') fr where (fr->>'id')::uuid = F));
  r := r || jsonb_build_object('03 quem não é amigo não aparece pelo nome', not exists (select 1 from jsonb_array_elements(j->'friends') fr where (fr->>'id')::uuid = N));
  r := r || jsonb_build_object('04 contagem dos demais some abaixo de 3', j->'othersCount' = 'null'::jsonb);
  r := r || jsonb_build_object('05 só campos públicos, sem localização', (select bool_and((select string_agg(x, ',' order by x) from jsonb_object_keys(fr) x) = 'avatarUrl,displayName,id,sinceMin,username') from jsonb_array_elements(j->'friends') fr)
     and j::text !~* '(latitude|longitude|discreet|email)');
  j := public.venue_live(vid);
  r := r || jsonb_build_object('06 venue_live responde com validade e relógio', (j ? 'serverTime') and (j->>'freshMin')::int = 30 and not ((j->'live') ? 'ttlMin'));
  r := r || jsonb_build_object('07 venue_live: check-ins só a partir de 3', j->'checkinsNow' = 'null'::jsonb);
  r := r || jsonb_build_object('08 venue_live: nenhuma identidade', j::text !~* '(username|avatar)' and position(F::text in j::text) = 0);
  r := r || jsonb_build_object('09 venue_live num lugar real responde', public.venue_live(real_v) is not null);
  err := null; begin perform * from private.venue_presence(vid); exception when others then err := sqlstate; end;
  r := r || jsonb_build_object('10 regra interna de presença não é chamável', err is not null);
  err := null; begin perform public.night_ranking(); exception when others then err := sqlstate; end;
  r := r || jsonb_build_object('11 conta continua usando função antiga (night_ranking)', err is null);
  execute 'reset role';

  -- F toca "Saí"; depois volta
  perform set_config('request.jwt.claims', json_build_object('sub', F, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', F::text, true); execute 'set local role authenticated';
  r := r || jsonb_build_object('12 "eu" aparece separado para quem está lá', public.venue_friends_now(vid)->'me'->>'visibility' = 'friends');
  k := public.leave_venue(vid); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', V::text, true); execute 'set local role authenticated';
  r := r || jsonb_build_object('13 "Saí" esconde', k = 1 and not exists (select 1 from jsonb_array_elements(public.venue_friends_now(vid)->'friends') fr where (fr->>'id')::uuid = F));
  r := r || jsonb_build_object('14 "Saí" só encerra a própria presença', public.leave_venue(vid) = 0);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', F, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', F::text, true); execute 'set local role authenticated';
  perform public.check_in(ev, 'friends', 0); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', V::text, true); execute 'set local role authenticated';
  r := r || jsonb_build_object('15 novo check-in depois de sair volta a valer', exists (select 1 from jsonb_array_elements(public.venue_friends_now(vid)->'friends') fr where (fr->>'id')::uuid = F));
  execute 'reset role';

  -- anônimo
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
  err := null; begin perform public.venue_friends_now(vid); exception when others then err := sqlstate; end;
  r := r || jsonb_build_object('16 anônimo não lê amigos lá agora', err is not null);
  err := null; begin perform public.leave_venue(vid); exception when others then err := sqlstate; end;
  r := r || jsonb_build_object('17 anônimo não chama "Saí"', err is not null);
  err := null; begin perform public.venue_live(vid); exception when others then err := sqlstate; end;
  r := r || jsonb_build_object('18 anônimo não lê venue_live', err is not null);
  err := null; begin perform public.night_ranking(); exception when others then err := sqlstate; end;
  r := r || jsonb_build_object('19 anônimo fora das funções antigas (night_ranking)', err is not null);
  err := null; begin perform public.hall_showcase(); exception when others then err := sqlstate; end;
  r := r || jsonb_build_object('20 anônimo fora das funções antigas (hall_showcase)', err is not null);
  execute 'reset role';

  raise exception 'TESTE_1_1_DESFEITO %', r::text;
end $$;
