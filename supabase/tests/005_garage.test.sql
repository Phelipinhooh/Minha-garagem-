-- Etapa 4: exclusão de veículo (delete_vehicle) e regra do caminho da foto.
-- Somente dados sintéticos (placas fictícias com prefixo "ZZ").
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-0000000000f1', 'usuario-f@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-0000000000f2', 'usuario-g@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.car(plate text) returns uuid language sql as $$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
    p_manufacture_year => 2021, p_current_odometer => 1000,
    p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício', p_license_plate => plate);
$$;

create temp table t (key text primary key, val uuid) on commit drop;
grant all on t to authenticated, anon;

-- Usuário F: veículo com manutenção, anexo, lembrete e foto.
select pg_temp.login('00000000-0000-4000-a000-0000000000f1');
insert into t values ('v', pg_temp.car('ZZF-0001'));
insert into t values ('other', pg_temp.car('ZZF-0002'));
insert into t select 'm', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'v'),
  p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => (select id from public.maintenance_categories where name = 'Troca de óleo' and vehicle_type_id is null),
  p_item_name => 'Óleo fictício',
  p_maintenance_date => public.app_today(),
  p_odometer => 1500) ->> 'maintenance_id')::uuid;
insert into public.maintenance_attachments (user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type)
select '00000000-0000-4000-a000-0000000000f1', val,
       '00000000-0000-4000-a000-0000000000f1/' || val || '/nota.jpg', 'nota.jpg', 'image/jpeg', 1000, 'invoice'
  from t where key = 'm';
insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_odometer)
select '00000000-0000-4000-a000-0000000000f1', val,
       (select id from public.maintenance_categories where name = 'Troca de óleo' and vehicle_type_id is null),
       'Lembrete fictício', 10000
  from t where key = 'v';

-- Caminho da foto: só a pasta do próprio veículo.
select lives_ok(format(
  'update public.vehicles set photo_path = %L where id = %L',
  '00000000-0000-4000-a000-0000000000f1/' || (select val from t where key = 'v') || '/foto-1.jpg',
  (select val from t where key = 'v')), 'foto na pasta do próprio veículo é aceita');
select throws_ok(format(
  'update public.vehicles set photo_path = %L where id = %L',
  '00000000-0000-4000-a000-0000000000f1/' || (select val from t where key = 'other') || '/foto.jpg',
  (select val from t where key = 'v')), '23514', null, 'foto na pasta de outro veículo é recusada');
select throws_ok(format(
  'update public.vehicles set photo_path = %L where id = %L',
  '00000000-0000-4000-a000-0000000000f2/' || (select val from t where key = 'v') || '/foto.jpg',
  (select val from t where key = 'v')), '23514', null, 'foto na pasta de outro usuário é recusada');
select throws_ok(format(
  'update public.vehicles set photo_path = %L where id = %L',
  '00000000-0000-4000-a000-0000000000f1/' || (select val from t where key = 'v') || '/foto.png',
  (select val from t where key = 'v')), '23514', null, 'foto que não é JPEG é recusada');

-- Outro usuário não exclui o veículo de F.
reset role;
select pg_temp.login('00000000-0000-4000-a000-0000000000f2');
select throws_ok(format('select public.delete_vehicle(%L)', (select val from t where key = 'v')),
  'P0001', 'Veículo não encontrado.', 'outro usuário não exclui o veículo');
reset role;
select is((select count(*)::int from public.vehicles where id = (select val from t where key = 'v')), 1, 'veículo continua lá');

-- Anônimo não executa.
set local role anon;
select throws_ok(format('select public.delete_vehicle(%L)', (select val from t where key = 'v')),
  '42501', null, 'anônimo não executa delete_vehicle');
reset role;

-- O dono exclui: caminhos devolvidos e cascata completa.
select pg_temp.login('00000000-0000-4000-a000-0000000000f1');
create temp table r on commit drop as select public.delete_vehicle((select val from t where key = 'v')) as res;
reset role;
select is((select res -> 'vehicle_photos' from r),
  jsonb_build_array('00000000-0000-4000-a000-0000000000f1/' || (select val from t where key = 'v') || '/foto-1.jpg'),
  'devolve o caminho da foto do veículo');
select is((select res -> 'maintenance_attachments' from r),
  jsonb_build_array('00000000-0000-4000-a000-0000000000f1/' || (select val from t where key = 'm') || '/nota.jpg'),
  'devolve os caminhos dos anexos das manutenções');
select is((select count(*)::int from public.vehicles where id = (select val from t where key = 'v')), 0, 'veículo excluído');
select is((select count(*)::int from public.maintenance_records where vehicle_id = (select val from t where key = 'v')), 0, 'manutenções excluídas');
select is((select count(*)::int from public.maintenance_attachments where maintenance_id = (select val from t where key = 'm')), 0, 'anexos excluídos');
select is((select count(*)::int from public.odometer_readings where vehicle_id = (select val from t where key = 'v')), 0, 'leituras excluídas');
select is((select count(*)::int from public.maintenance_reminders where vehicle_id = (select val from t where key = 'v')), 0, 'lembretes excluídos');
select is((select count(*)::int from public.vehicles where id = (select val from t where key = 'other')), 1, 'outro veículo do usuário intacto');

-- Veículo sem foto nem anexos: listas vazias.
select pg_temp.login('00000000-0000-4000-a000-0000000000f1');
select is(public.delete_vehicle((select val from t where key = 'other')),
  '{"vehicle_photos": [], "maintenance_attachments": []}'::jsonb, 'sem arquivos: listas vazias');
reset role;

select * from finish();
rollback;
