-- Dados fictícios para ver o app "com gente": membros, motos, rolês passados,
-- um rolê acontecendo agora, próximos rolês, fotos, curtidas, comentários e km.
--
-- Usa o primeiro clube do banco e põe quem é presidente dele (você) no meio:
-- você aparece no ranking e já está no rolê de hoje, para testar o "Cheguei".
--
-- Os membros fictícios têm e-mail @ficticio.invalid e não conseguem entrar.
-- Para tirar tudo: rode supabase/dev/apagar_ficticios.sql.
-- Rode no SQL Editor do Supabase, o arquivo inteiro.

drop table if exists f_people, f_ids, f_ctx;

create temp table f_ctx (club uuid, me uuid);
create temp table f_people (
  slug text primary key, name text, avatar text, moto text,
  role public.member_role, status public.member_status, note text, joined date,
  ord int, id uuid not null default gen_random_uuid()
);
create temp table f_ids (slug text primary key, id uuid not null, ord int);

insert into f_people (slug, name, avatar, moto, role, status, note, joined, ord) values
  ('marcos',  'Marcos Lima',     '/demo/marcos.jpg',  'BMW R 1250 GS',           'diretor', 'ativo',    null, '2016-03-01', 1),
  ('rafael',  'Rafael Moreira',  '/demo/rafael.jpg',  'Triumph Tiger 900 GT',    'diretor', 'ativo',    null, '2017-06-01', 2),
  ('juliana', 'Juliana Alves',   '/demo/juliana.jpg', 'Honda CB 500X',           'membro',  'ativo',    null, '2019-02-01', 3),
  ('tiago',   'Tiago Prado',     '/demo/tiago.jpg',   'Royal Enfield Himalayan', 'membro',  'ativo',    null, '2020-09-01', 4),
  ('carla',   'Carla Souza',     '/demo/carla.jpg',   'Yamaha Ténéré 700',       'membro',  'ativo',    null, '2021-04-01', 5),
  ('pedro',   'Pedro Nunes',     '/demo/pedro.jpg',   'Harley-Davidson Fat Boy', 'membro',  'ativo',    null, '2022-01-01', 6),
  ('renata',  'Renata Dias',     null,                'Kawasaki Versys 650',     'membro',  'ativo',    null, '2023-05-01', 7),
  ('gustavo', 'Gustavo Ramos',   null,                'BMW F 850 GS',            'membro',  'ativo',    null, '2024-03-01', 8),
  ('aline',   'Aline Barros',    null,                'Royal Enfield Interceptor','membro', 'ativo',    null, '2025-08-01', 9),
  ('andre',   'André Castro',    null,                'Honda NC 750X',           'membro',  'pendente', 'Pediu pelo link · Honda NC 750X', null, 10),
  ('bia',     'Beatriz Rocha',   null,                'Yamaha MT-07',            'membro',  'pendente', 'Indicada pela Juliana · Yamaha MT-07', null, 11);

-- Horário de Brasília: dia relativo a hoje + "HH:MM".
create function pg_temp.quando(p_day int, p_hhmm text) returns timestamptz language sql as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + p_day) + p_hhmm::time) at time zone 'America/Sao_Paulo'
$$;

create function pg_temp.uid(p_slug text) returns uuid language sql as $$
  select id from f_ids where slug = p_slug
$$;

create function pg_temp.hhmm(p_start text, p_minutes int) returns text language sql as $$
  select to_char(p_start::time + make_interval(mins => p_minutes), 'FMHH24:MI')
$$;

-- Cria um rolê com paradas: [tipo, nome, km, "HH:MM", minutos parado].
create function pg_temp.ride(p_title text, p_creator text, p_day int, p_days int, p_cover text, p_note text, p_stops jsonb)
returns uuid language plpgsql as $$
declare
  v_id uuid;
  v_last int := jsonb_array_length(p_stops) - 1;
  s jsonb;
  i int := 0;
begin
  insert into public.rides (club_id, title, starts_at, ends_at, cover_url, created_by, note)
  values (
    (select club from f_ctx), p_title,
    pg_temp.quando(p_day, p_stops -> 0 ->> 3),
    pg_temp.quando(p_day + p_days - 1, p_stops -> v_last ->> 3),
    p_cover, pg_temp.uid(p_creator), p_note
  ) returning id into v_id;
  for s in select * from jsonb_array_elements(p_stops) loop
    insert into public.ride_stops (ride_id, position, kind, name, km, time, stay_min)
    values (v_id, i, (s ->> 0)::public.stop_kind, s ->> 1, (s ->> 2)::int, s ->> 3, (s ->> 4)::int);
    i := i + 1;
  end loop;
  return v_id;
end $$;

create function pg_temp.rsvp(p_ride uuid, p_slugs text[], p_status text) returns void language sql as $$
  insert into public.rsvps (ride_id, user_id, status)
  select p_ride, id, p_status::public.rsvp_status from f_ids where slug = any (p_slugs)
$$;

create function pg_temp.stop(p_ride uuid, p_pos int) returns uuid language sql as $$
  select id from public.ride_stops where ride_id = p_ride and position = p_pos
$$;

-- Check-in de alguém numa parada, com o post que o app também criaria.
create function pg_temp.checkin(p_ride uuid, p_pos int, p_slug text, p_at timestamptz) returns void language sql as $$
  insert into public.checkins (ride_id, stop_id, user_id, at)
  values (p_ride, pg_temp.stop(p_ride, p_pos), pg_temp.uid(p_slug), p_at);
  insert into public.posts (club_id, author_id, kind, ride_id, stop_id, place, created_at)
  select (select club from f_ctx), pg_temp.uid(p_slug), 'checkin', p_ride, s.id, s.name, p_at
  from public.ride_stops s where s.id = pg_temp.stop(p_ride, p_pos);
$$;

create function pg_temp.post(p_slug text, p_kind text, p_ride uuid, p_title text, p_text text, p_place text, p_photos text[], p_at timestamptz)
returns uuid language sql as $$
  insert into public.posts (club_id, author_id, kind, ride_id, title, text, place, photos, created_at)
  values ((select club from f_ctx), pg_temp.uid(p_slug), p_kind::public.post_kind, p_ride, p_title, p_text, p_place, p_photos, p_at)
  returning id
$$;

create function pg_temp.likes(p_post uuid, p_slugs text[]) returns void language sql as $$
  insert into public.post_likes (post_id, user_id) select p_post, id from f_ids where slug = any (p_slugs)
$$;

create function pg_temp.comment(p_post uuid, p_slug text, p_text text, p_at timestamptz) returns void language sql as $$
  insert into public.comments (post_id, author_id, text, created_at) values (p_post, pg_temp.uid(p_slug), p_text, p_at)
$$;

do $$
declare
  v_club uuid;
  v_me uuid;
  v_sat int;
  v_hour int;
  r uuid;
  p uuid;
  v_n int;
  v_span int;
  v_km int;
  v_place text;
  v_places text[] := array['Itaipava', 'Teresópolis', 'Vassouras', 'Miguel Pereira', 'Conservatória', 'Lumiar',
    'Nova Friburgo', 'Penedo', 'Valença', 'Sana', 'Búzios', 'Arraial do Cabo', 'Saquarema', 'Mangaratiba', 'Petrópolis'];
  v_going text[];
  i int;
begin
  select m.club_id, m.user_id into v_club, v_me
  from public.memberships m join public.clubs c on c.id = m.club_id
  where m.role = 'presidente' and m.status = 'ativo'
  order by c.created_at limit 1;
  if v_club is null then raise exception 'Crie um clube no app antes de rodar este script.'; end if;
  if exists (select 1 from auth.users where email like '%@ficticio.invalid') then
    raise exception 'Os dados fictícios já estão no banco. Rode apagar_ficticios.sql antes de rodar de novo.';
  end if;

  insert into f_ctx values (v_club, v_me);

  -- Contas fictícias. O gatilho on_auth_user_created cria o perfil de cada uma.
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', slug || '@ficticio.invalid', '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', name, 'avatar_url', avatar, 'ficticio', true), now(), now(), '', '', '', ''
  from f_people;

  update public.profiles p set city = 'Rio de Janeiro, RJ' from f_people f where p.id = f.id;

  insert into public.motos (user_id, model, year, odometer_km, photo_url, is_primary)
  select id, moto, 2016 + ord % 8, 8000 + ord * 3100, case when slug = 'rafael' then '/demo/adv.jpg' end, true from f_people;

  insert into public.memberships (club_id, user_id, role, status, joined_at, note)
  select v_club, id, role, status, coalesce(joined::timestamptz, now() - interval '1 day'), note from f_people;

  insert into f_ids select slug, id, ord from f_people where status = 'ativo';
  insert into f_ids values ('eu', v_me, 0);

  update public.clubs set
    cover_url = coalesce(cover_url, '/demo/group.jpg'),
    description = coalesce(description, 'Rolês de fim de semana pela serra e pela costa do Rio. Café cedo, estrada boa e todo mundo junto.')
  where id = v_club;

  -- Próximos rolês ---------------------------------------------------------
  v_sat := (6 - extract(dow from (now() at time zone 'America/Sao_Paulo'))::int + 7) % 7;
  if v_sat < 3 then v_sat := v_sat + 7; end if;

  r := pg_temp.ride('Estrada Real até Tiradentes', 'marcos', v_sat, 1, '/demo/curve.jpg',
    'Saída pontual às 7h. Tanque cheio, capa de chuva na bolsa e documento em dia. Quem quiser café antes, 6h30 no posto.',
    '[["saida","Posto na BR-040, Duque de Caxias",0,"7:00",null],["parada","Café em Petrópolis",65,"8:15",20],
      ["parada","Almoço em Juiz de Fora",185,"11:30",60],["parada","Abastecer em São João del-Rei",330,"15:00",15],
      ["chegada","Tiradentes",345,"15:40",null]]');
  perform pg_temp.rsvp(r, array['marcos','juliana','tiago','carla','pedro','renata','gustavo'], 'vou');
  perform pg_temp.rsvp(r, array['aline','rafael'], 'talvez');

  r := pg_temp.ride('Café em Itaipava', 'juliana', v_sat + 14, 1, '/demo/lone.jpg', null,
    '[["saida","Posto na Av. Brasil, Penha",0,"7:30",null],["parada","Mirante da Serra de Petrópolis",55,"8:30",10],
      ["chegada","Café em Itaipava",80,"9:15",null]]');
  perform pg_temp.rsvp(r, array['juliana','marcos','tiago','renata','aline'], 'vou');

  r := pg_temp.ride('Costa Verde até Paraty', 'rafael', v_sat + 28, 2, '/demo/misty.jpg',
    'Pousada reservada para 10. Confirme até quarta.',
    '[["saida","Posto na Av. das Américas, Barra",0,"6:30",null],["parada","Café em Mangaratiba",90,"8:15",30],
      ["parada","Mirante de Angra dos Reis",150,"10:00",15],["chegada","Paraty",230,"11:30",null]]');
  perform pg_temp.rsvp(r, array['rafael','marcos','carla','pedro','gustavo'], 'vou');
  perform pg_temp.rsvp(r, array['juliana'], 'nao');

  -- Rolê acontecendo agora (só se for de dia) ---------------------------------
  v_hour := extract(hour from (now() at time zone 'America/Sao_Paulo'))::int;
  if v_hour between 6 and 18 then
    r := pg_temp.ride('Volta da Vista Chinesa', 'rafael', 0, 1, '/demo/lone.jpg',
      'Rolê curto no meio da semana. Subida pela Estrada da Gávea e café no Alto.',
      jsonb_build_array(
        jsonb_build_array('saida', 'Praça Santos Dumont, Gávea', 0, pg_temp.hhmm('0:00', (v_hour - 1) * 60), null),
        jsonb_build_array('parada', 'Vista Chinesa', 9, pg_temp.hhmm('0:00', (v_hour - 1) * 60 + 40), 20),
        jsonb_build_array('parada', 'Mesa do Imperador', 12, pg_temp.hhmm('0:00', v_hour * 60 + 30), 15),
        jsonb_build_array('chegada', 'Café no Alto da Boa Vista', 20, pg_temp.hhmm('0:00', (v_hour + 2) * 60), null)));
    perform pg_temp.rsvp(r, array['eu','rafael','juliana','tiago','aline'], 'vou');
    perform pg_temp.checkin(r, 0, 'rafael', pg_temp.quando(0, pg_temp.hhmm('0:00', (v_hour - 1) * 60 + 3)));
    perform pg_temp.checkin(r, 0, 'juliana', pg_temp.quando(0, pg_temp.hhmm('0:00', (v_hour - 1) * 60 + 5)));
    perform pg_temp.checkin(r, 0, 'tiago', pg_temp.quando(0, pg_temp.hhmm('0:00', (v_hour - 1) * 60 + 8)));
    perform pg_temp.checkin(r, 1, 'juliana', pg_temp.quando(0, pg_temp.hhmm('0:00', (v_hour - 1) * 60 + 42)));
    perform pg_temp.checkin(r, 1, 'rafael', pg_temp.quando(0, pg_temp.hhmm('0:00', (v_hour - 1) * 60 + 45)));
  end if;

  -- Rolês que já aconteceram, com fotos ------------------------------------------
  r := pg_temp.ride('Volta pela Serra dos Órgãos', 'marcos', -6, 1, '/demo/lone.jpg', null,
    '[["saida","Posto na BR-116, Magé",0,"7:00",null],["parada","Café em Teresópolis",60,"8:15",20],
      ["parada","Mirante do Soberbo",75,"9:00",15],["parada","Almoço em Itaipava",140,"12:30",60],
      ["chegada","Rio de Janeiro",230,"15:00",null]]');
  perform pg_temp.rsvp(r, array['eu','marcos','rafael','juliana','tiago','carla','renata','gustavo'], 'vou');
  perform pg_temp.checkin(r, 0, 'juliana', pg_temp.quando(-6, '7:12'));
  perform pg_temp.checkin(r, 1, 'tiago', pg_temp.quando(-6, '8:14'));
  p := pg_temp.post('marcos', 'role', r, 'Volta pela Serra dos Órgãos',
    'Saída com neblina e chegada com sol. Melhor trecho depois de Teresópolis.', null,
    array['/demo/lone.jpg','/demo/group.jpg','/demo/adv.jpg','/demo/curve.jpg','/demo/misty.jpg'], pg_temp.quando(-6, '18:20'));
  perform pg_temp.likes(p, array['juliana','tiago','carla','pedro','renata','gustavo','aline']);
  perform pg_temp.comment(p, 'juliana', 'Que dia! Aquele trecho depois de Teresópolis valeu tudo.', pg_temp.quando(-6, '19:02'));
  perform pg_temp.comment(p, 'tiago', 'Bora repetir em março.', pg_temp.quando(-6, '20:40'));

  r := pg_temp.ride('Mirante do Soberbo', 'rafael', -13, 1, '/demo/curve.jpg', null,
    '[["saida","Praça Saens Peña, Tijuca",0,"8:00",null],["parada","Mirante do Soberbo",95,"9:40",30],
      ["chegada","Rio de Janeiro",190,"12:30",null]]');
  perform pg_temp.rsvp(r, array['marcos','rafael','juliana','tiago','carla','pedro','aline'], 'vou');
  p := pg_temp.post('carla', 'foto', r, null, 'Parada no mirante antes da neblina fechar tudo.', 'Mirante do Soberbo',
    array['/demo/misty.jpg'], pg_temp.quando(-13, '9:55'));
  perform pg_temp.likes(p, array['eu','marcos','juliana','tiago','pedro','renata','gustavo','aline']);
  perform pg_temp.comment(p, 'marcos', 'Neblina perfeita. Foto de capa do clube.', pg_temp.quando(-13, '10:30'));

  r := pg_temp.ride('Penedo e Visconde de Mauá', 'marcos', -27, 1, '/demo/misty.jpg', null,
    '[["saida","Posto na Av. Brasil, Penha",0,"7:00",null],["parada","Penedo",170,"9:45",60],
      ["parada","Visconde de Mauá",205,"11:30",60],["chegada","Rio de Janeiro",380,"17:00",null]]');
  perform pg_temp.rsvp(r, array['marcos','rafael','tiago','gustavo','renata'], 'vou');
  p := pg_temp.post('pedro', 'foto', r, null, 'A Fat Boy aguentou a terra até a cachoeira.', 'Visconde de Mauá',
    array['/demo/adv.jpg'], pg_temp.quando(-27, '12:10'));
  perform pg_temp.likes(p, array['marcos','rafael','carla']);

  r := pg_temp.ride('Café em Araras', 'juliana', -34, 1, '/demo/group.jpg', null,
    '[["saida","Praça Saens Peña, Tijuca",0,"8:00",null],["chegada","Café em Araras",75,"9:20",null]]');
  perform pg_temp.rsvp(r, array['eu','marcos','rafael','juliana','tiago','carla','pedro','renata','gustavo','aline'], 'vou');
  p := pg_temp.post('juliana', 'foto', r, null, 'Clube quase inteiro no café. Faltou só o Pedro chegar no horário.', 'Araras',
    array['/demo/group.jpg'], pg_temp.quando(-34, '10:05'));
  perform pg_temp.likes(p, array['eu','marcos','rafael','tiago','carla','pedro','renata']);
  perform pg_temp.comment(p, 'pedro', 'Cheguei a tempo do pão de queijo, isso que importa.', pg_temp.quando(-34, '10:40'));

  -- Histórico do ano, para o km e o ranking terem cara de ano inteiro ---------------
  perform setseed(0.42);
  v_span := ((now() at time zone 'America/Sao_Paulo')::date - 40)
    - date_trunc('year', now() at time zone 'America/Sao_Paulo')::date;
  v_n := greatest(0, least(18, v_span / 14));
  for i in 0 .. v_n - 1 loop
    v_place := v_places[1 + i % array_length(v_places, 1)];
    v_km := 60 + floor(random() * 34)::int * 10;
    r := pg_temp.ride('Rolê até ' || v_place, case when i % 3 = 0 then 'rafael' else 'marcos' end,
      -40 - (i * v_span) / greatest(1, v_n), 1, null, null,
      jsonb_build_array(
        jsonb_build_array('saida', 'Posto na Av. Brasil, Penha', 0, '7:30', null),
        jsonb_build_array('parada', v_place, v_km / 2, pg_temp.hhmm('7:30', round(v_km * 0.7)::int), 45),
        jsonb_build_array('chegada', 'Rio de Janeiro', v_km, pg_temp.hhmm('7:30', round(v_km * 1.5)::int + 45), null)));
    select array_agg(slug) into v_going from f_ids
    where random() < case slug when 'eu' then 0.5 when 'rafael' then 0.7 else 0.85 - ord * 0.05 end;
    perform pg_temp.rsvp(r, coalesce(v_going, array['marcos']), 'vou');
  end loop;
end $$;

select
  (select count(*) from public.memberships m join auth.users u on u.id = m.user_id where u.email like '%@ficticio.invalid') as membros_ficticios,
  (select count(*) from public.rides) as roles,
  (select count(*) from public.posts) as posts;
