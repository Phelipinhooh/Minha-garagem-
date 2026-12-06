-- Etapa 6: correção auditada do hodômetro (tela "Histórico do hodômetro").
-- Única via que pode reduzir o km; respeita a ordem das leituras vizinhas
-- (inclusive as do mesmo dia, pela ordem de registro) e grava auditoria.
-- Somente dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-0000000000a6', 'usuario-h@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-0000000000b6', 'usuario-i@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.cat(n text) returns uuid language sql as $$
  select id from public.maintenance_categories where name = n and vehicle_type_id is null and is_system;
$$;

create temp table t (key text primary key, val uuid) on commit drop;
grant all on t to authenticated, anon;

select pg_temp.login('00000000-0000-4000-a000-0000000000a6');
insert into t select 'v', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
  p_manufacture_year => 2019, p_current_odometer => 10000,
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício');
insert into t select 'm1', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'v'), p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => pg_temp.cat('Freios'), p_item_name => 'Pastilha fictícia',
  p_maintenance_date => public.app_today(), p_odometer => 11000) ->> 'maintenance_id')::uuid;
insert into t select 'm2', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'v'), p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => pg_temp.cat('Pneus'), p_item_name => 'Pneu fictício',
  p_maintenance_date => public.app_today(), p_odometer => 12000) ->> 'maintenance_id')::uuid;
insert into t select 'retro', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'v'), p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => pg_temp.cat('Bateria'), p_item_name => 'Bateria fictícia',
  p_maintenance_date => public.app_today() - 30, p_odometer => 8000) ->> 'maintenance_id')::uuid;

insert into t select 'r_reg', id from public.odometer_readings
  where vehicle_id = (select val from t where key = 'v') and source_type = 'vehicle_registration';
insert into t select 'r1', id from public.odometer_readings where maintenance_id = (select val from t where key = 'm1');
insert into t select 'r2', id from public.odometer_readings where maintenance_id = (select val from t where key = 'm2');
insert into t select 'r_retro', id from public.odometer_readings where maintenance_id = (select val from t where key = 'retro');

-- Leitura do meio do dia: pode mudar entre as vizinhas do mesmo dia.
select is((public.correct_odometer_reading((select val from t where key = 'r1'), 11500, 'Erro de digitação fictício') ->> 'current_odometer')::int,
  12000, 'correção dentro dos vizinhos mantém o km atual');
select is((select odometer from public.maintenance_records where id = (select val from t where key = 'm1')), 11500,
  'a manutenção vinculada recebe o km corrigido');
select results_eq(
  format('select old_value, new_value, reason from public.odometer_corrections where reading_id = %L', (select val from t where key = 'r1')),
  $$values (11000, 11500, 'Erro de digitação fictício'::text)$$, 'auditoria com valor antigo, novo e motivo');
select throws_ok(format('select public.correct_odometer_reading(%L, 12000, %L)', (select val from t where key = 'r1'), 'Motivo fictício'),
  'P0001', null, 'igual à leitura posterior do mesmo dia é recusado');
select throws_ok(format('select public.correct_odometer_reading(%L, 10000, %L)', (select val from t where key = 'r1'), 'Motivo fictício'),
  'P0001', null, 'igual à leitura anterior do mesmo dia é recusado');

-- A maior leitura pode ser reduzida (auditado) e o km atual é recalculado.
select is((public.correct_odometer_reading((select val from t where key = 'r2'), 11800, 'Hodômetro lido errado') ->> 'current_odometer')::int,
  11800, 'corrigir a maior leitura recalcula o km atual');
select is((select current_odometer from public.vehicles where id = (select val from t where key = 'v')), 11800, 'km atual reduzido só pela correção');

-- Leitura de cadastro e retroativa: limites entre dias diferentes.
select lives_ok(format('select public.correct_odometer_reading(%L, 9000, %L)', (select val from t where key = 'r_reg'), 'Cadastro com km errado'),
  'leitura de cadastro pode ser corrigida');
select throws_ok(format('select public.correct_odometer_reading(%L, 9500, %L)', (select val from t where key = 'r_retro'), 'Motivo fictício'),
  'P0001', null, 'retroativa não passa da leitura de cadastro');
select lives_ok(format('select public.correct_odometer_reading(%L, 8500, %L)', (select val from t where key = 'r_retro'), 'Nota antiga revisada'),
  'retroativa corrigida dentro dos limites');

-- Validações.
select throws_ok(format('select public.correct_odometer_reading(%L, 11600, %L)', (select val from t where key = 'r1'), 'abc'),
  'P0001', 'Informe o motivo da correção (mínimo de 5 caracteres).', 'motivo curto é recusado');
select throws_ok(format('select public.correct_odometer_reading(%L, 11500, %L)', (select val from t where key = 'r1'), 'Motivo fictício'),
  'P0001', 'O valor informado é igual ao atual.', 'valor igual é recusado');
select is((select count(*)::int from public.odometer_corrections where vehicle_id = (select val from t where key = 'v')), 4,
  'só as correções aceitas ficam na auditoria');
reset role;

-- Outro usuário: não lê leituras nem correções e não corrige.
select pg_temp.login('00000000-0000-4000-a000-0000000000b6');
select is((select count(*)::int from public.odometer_readings where vehicle_id = (select val from t where key = 'v')), 0,
  'outro usuário não lê as leituras');
select is((select count(*)::int from public.odometer_corrections where vehicle_id = (select val from t where key = 'v')), 0,
  'outro usuário não lê a auditoria');
select throws_ok(format('select public.correct_odometer_reading(%L, 11700, %L)', (select val from t where key = 'r2'), 'Tentativa fictícia'),
  'P0001', 'Leitura do hodômetro não encontrada.', 'outro usuário não corrige');
select throws_ok(format($q$insert into public.odometer_corrections (user_id, vehicle_id, reading_id, old_value, new_value, reading_date, reason)
  values (%L, %L, %L, 1, 2, current_date, 'Inserção direta')$q$,
  '00000000-0000-4000-a000-0000000000b6', (select val from t where key = 'v'), (select val from t where key = 'r2')),
  '42501', null, 'auditoria não aceita escrita direta');
reset role;

select * from finish();
rollback;
