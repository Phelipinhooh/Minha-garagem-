-- Regras do hodômetro (seção 10.6, D1 retroativas, D5 correção auditada,
-- idempotência). Somente dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-0000000000c1', 'usuario-c@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

-- Cria manutenção com o mínimo de campos (categoria comum "Revisão geral").
create function pg_temp.maint(vehicle uuid, d date, km integer, request uuid default gen_random_uuid())
returns jsonb language sql as $$
  select public.create_maintenance(
    p_vehicle_id => vehicle, p_client_request_id => request,
    p_maintenance_category_id => (select id from public.maintenance_categories where name = 'Revisão geral' and vehicle_type_id is null),
    p_item_name => 'Serviço fictício', p_maintenance_date => d, p_odometer => km);
$$;

create temp table t (key text primary key, val uuid) on commit drop;
grant all on t to authenticated;

select pg_temp.login('00000000-0000-4000-a000-0000000000c1');
insert into t values ('vehicle', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'motorcycle'),
  p_manufacture_year => 2019, p_current_odometer => 25000,
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício', p_license_plate => 'zzc1d23'));

select is((select current_odometer from public.vehicles), 25000, 'cadastro define o hodômetro atual');
select is((select count(*)::int from public.odometer_readings where source_type = 'vehicle_registration'), 1, 'cadastro cria a leitura inicial');
select is((select license_plate_normalized from public.vehicles), 'ZZC1D23', 'placa armazenada normalizada');

-- Leitura de cadastro há 30 dias, para testar datas intermediárias.
reset role;
update public.odometer_readings set reading_date = public.app_today() - 30 where source_type = 'vehicle_registration';
select pg_temp.login('00000000-0000-4000-a000-0000000000c1');

-- Exemplos da seção 10.6: igual e menor rejeitados, maior permitido.
select throws_ok(
  format('select pg_temp.maint(%L, public.app_today(), 25000)', (select val from t where key = 'vehicle')),
  'P0001', 'Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 25.000 km.',
  'km igual ao último é rejeitado com a mensagem padrão');
select throws_ok(
  format('select pg_temp.maint(%L, public.app_today(), 24900)', (select val from t where key = 'vehicle')),
  'P0001', 'Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 25.000 km.',
  'km menor que o último é rejeitado');
select is(
  (pg_temp.maint((select val from t where key = 'vehicle'), public.app_today(), 26000) ->> 'current_odometer')::int,
  26000, 'km maior é aceito e atualiza o hodômetro');
select is((select current_odometer from public.vehicles), 26000, 'current_odometer atualizado na mesma transação');
select is((select source_type from public.odometer_readings where odometer_value = 26000), 'maintenance', 'leitura da manutenção criada');
select is((select count(*)::int from public.maintenance_records where is_retroactive), 0, 'manutenção atual não é retroativa');

-- Data intermediária (entre o cadastro e a última leitura): precisa caber entre vizinhas.
select lives_ok(
  format('select pg_temp.maint(%L, public.app_today() - 10, 25500)', (select val from t where key = 'vehicle')),
  'data intermediária com km entre as vizinhas é aceita');
select is((select current_odometer from public.vehicles), 26000, 'data intermediária não altera o hodômetro atual');
select throws_like(
  format('select pg_temp.maint(%L, public.app_today() - 10, 26500)', (select val from t where key = 'vehicle')),
  '%maior que 25.500 km e menor que 26.000 km%', 'data intermediária fora da sequência é rejeitada');

-- Retroativas (D1): antes do cadastro, km abaixo do cadastro e coerente entre si.
select is(
  (pg_temp.maint((select val from t where key = 'vehicle'), public.app_today() - 60, 20000) ->> 'is_retroactive')::boolean,
  true, 'manutenção anterior ao cadastro é marcada como retroativa');
select is((select current_odometer from public.vehicles), 26000, 'retroativa não altera o hodômetro atual');
select is((select source_type from public.odometer_readings where odometer_value = 20000), 'retroactive_maintenance', 'leitura retroativa registrada');
select throws_like(
  format('select pg_temp.maint(%L, public.app_today() - 60, 25000)', (select val from t where key = 'vehicle')),
  '%anterior ao cadastro%menor que 25.000 km%', 'retroativa com km >= cadastro é rejeitada');
select throws_like(
  format('select pg_temp.maint(%L, public.app_today() - 90, 21000)', (select val from t where key = 'vehicle')),
  '%anterior ao cadastro do veículo. Informe um valor menor que 20.000 km.', 'retroativa mais antiga precisa ter km menor que a seguinte');
select lives_ok(
  format('select pg_temp.maint(%L, public.app_today() - 90, 15000)', (select val from t where key = 'vehicle')),
  'retroativa mais antiga com km menor é aceita');
select lives_ok(
  format('select pg_temp.maint(%L, public.app_today() - 45, 22000)', (select val from t where key = 'vehicle')),
  'retroativa entre outra retroativa e o cadastro é aceita');
select throws_like(
  format('select pg_temp.maint(%L, public.app_today() - 45, 19000)', (select val from t where key = 'vehicle')),
  '%maior que 22.000 km e menor que 25.000 km%', 'retroativa fora da ordem das vizinhas é rejeitada');
select throws_ok(
  format('select pg_temp.maint(%L, public.app_today() + 1, 99000)', (select val from t where key = 'vehicle')),
  'P0001', 'A data da manutenção não pode ser no futuro.', 'data futura é rejeitada');
select throws_ok(
  format('select pg_temp.maint(%L, public.app_today(), -5)', (select val from t where key = 'vehicle')),
  'P0001', 'Informe a quilometragem do hodômetro (número inteiro, não negativo).', 'km negativo é rejeitado');

-- Idempotência.
insert into t values ('request', gen_random_uuid());
select is(
  (pg_temp.maint((select val from t where key = 'vehicle'), public.app_today(), 26200, (select val from t where key = 'request')) ->> 'replayed')::boolean,
  false, 'primeira requisição grava');
select is(
  (pg_temp.maint((select val from t where key = 'vehicle'), public.app_today(), 26200, (select val from t where key = 'request')) ->> 'replayed')::boolean,
  true, 'repetição da mesma requisição não duplica');
select is((select count(*)::int from public.maintenance_records where odometer = 26200), 1, 'só um registro para a requisição repetida');
insert into t values ('vehicle2', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'other'),
  p_manufacture_year => 2015, p_current_odometer => 0, p_other_type_description => 'Quadriciclo',
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício', p_client_request_id => '00000000-0000-4000-b000-000000000001'));
select is(
  public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'other'),
    p_manufacture_year => 2015, p_current_odometer => 0,
    p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício', p_client_request_id => '00000000-0000-4000-b000-000000000001'),
  (select val from t where key = 'vehicle2'), 'create_vehicle também é idempotente');
select throws_ok(
  format('select pg_temp.maint(%L, public.app_today(), 50, %L)', (select val from t where key = 'vehicle2'), (select val from t where key = 'request')),
  'P0001', 'Identificador de requisição já usado em outro veículo.', 'identificador reaproveitado em outro veículo é rejeitado');

-- Atualização manual do hodômetro.
select throws_ok(
  format('select public.update_odometer(%L, 26200)', (select val from t where key = 'vehicle')),
  'P0001', 'Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 26.200 km.',
  'atualização manual igual é rejeitada');
select is(public.update_odometer((select val from t where key = 'vehicle'), 27000), 27000, 'atualização manual maior é aceita');
select is((select current_odometer from public.vehicles where id = (select val from t where key = 'vehicle')), 27000, 'hodômetro atual após atualização manual');

-- Edição de km/data da manutenção (seção 11.4).
insert into t select 'm25500', id from public.maintenance_records where odometer = 25500;
select lives_ok(
  format('select public.update_maintenance(%L, public.app_today() - 10, 25800)', (select val from t where key = 'm25500')),
  'edição com km entre as vizinhas é aceita');
select is((select odometer_value from public.odometer_readings where maintenance_id = (select val from t where key = 'm25500')), 25800, 'edição atualiza a leitura vinculada');
select throws_like(
  format('select public.update_maintenance(%L, public.app_today() - 10, 26100)', (select val from t where key = 'm25500')),
  '%menor que 26.000 km%', 'edição que quebra a sequência é rejeitada');
select lives_ok(
  format('select public.update_maintenance(%L, public.app_today() - 70, 18000)', (select val from t where key = 'm25500')),
  'edição pode mover a manutenção para antes do cadastro');
select is((select is_retroactive from public.maintenance_records where id = (select val from t where key = 'm25500')), true, 'edição recalcula a marcação de retroativa');

insert into t select 'm28000', (pg_temp.maint((select val from t where key = 'vehicle'), public.app_today(), 28000) ->> 'maintenance_id')::uuid;
select throws_like(
  format('select public.update_maintenance(%L, public.app_today(), 27500)', (select val from t where key = 'm28000')),
  'Esta alteração reduziria o hodômetro atual do veículo (28.000 km)%', 'edição comum não reduz o hodômetro atual');

-- Correção auditada (D5): única via que reduz.
insert into t select 'r28000', id from public.odometer_readings where odometer_value = 28000;
select throws_ok(
  format('select public.correct_odometer_reading(%L, 27500, %L)', (select val from t where key = 'r28000'), 'abc'),
  'P0001', 'Informe o motivo da correção (mínimo de 5 caracteres).', 'correção exige motivo');
select is(
  (public.correct_odometer_reading((select val from t where key = 'r28000'), 27500, 'Erro de digitação na nota fictícia') ->> 'current_odometer')::int,
  27500, 'correção reduz o hodômetro atual');
select is((select odometer from public.maintenance_records where id = (select val from t where key = 'm28000')), 27500, 'correção atualiza o km da manutenção vinculada');
select results_eq(
  format('select old_value, new_value, reason from public.odometer_corrections where reading_id = %L', (select val from t where key = 'r28000')),
  $$ values (28000, 27500, 'Erro de digitação na nota fictícia'::text) $$,
  'correção fica registrada na auditoria');
select throws_like(
  format('select public.correct_odometer_reading(%L, 26500, %L)', (select val from t where key = 'r28000'), 'Motivo fictício'),
  'A correção precisa manter a ordem das leituras: informe um valor maior que 27.000 km.', 'correção também respeita a ordem das leituras');

-- Excluir manutenção não reduz o hodômetro e preserva a leitura.
delete from public.maintenance_records where id = (select val from t where key = 'm28000');
select is((select current_odometer from public.vehicles where id = (select val from t where key = 'vehicle')), 27500, 'exclusão não reduz o hodômetro');
select is((select maintenance_id from public.odometer_readings where id = (select val from t where key = 'r28000')), null, 'leitura fica sem vínculo após a exclusão');

-- Defesa em profundidade: gatilho barra gravação fora de ordem mesmo sem RPC.
reset role;
select throws_like(
  format($$insert into public.odometer_readings (user_id, vehicle_id, odometer_value, reading_date, source_type)
           values ('00000000-0000-4000-a000-0000000000c1', %L, 100, public.app_today(), 'manual_update')$$,
         (select val from t where key = 'vehicle')),
  'Quilometragem inválida: 100 km em %', 'gatilho rejeita leitura fora de ordem');
select throws_like(
  format($$insert into public.odometer_readings (user_id, vehicle_id, odometer_value, reading_date, source_type)
           values ('00000000-0000-4000-a000-0000000000c1', %L, 27000, public.app_today() - 100, 'manual_update')$$,
         (select val from t where key = 'vehicle')),
  'Quilometragem inválida: 27.000 km em %', 'km repetido em outra data é rejeitado');

-- Exclusão do veículo remove manutenções, leituras e lembretes (cascata).
select pg_temp.login('00000000-0000-4000-a000-0000000000c1');
delete from public.vehicles where id = (select val from t where key = 'vehicle');
reset role;
select is((select count(*)::int from public.odometer_readings where vehicle_id = (select val from t where key = 'vehicle')), 0, 'exclusão do veículo remove as leituras');
select is((select count(*)::int from public.maintenance_records where vehicle_id = (select val from t where key = 'vehicle')), 0, 'exclusão do veículo remove as manutenções');

select * from finish();
rollback;
