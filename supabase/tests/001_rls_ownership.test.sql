-- RLS e posse entre usuários. Somente dados sintéticos:
-- e-mails @example.test e placas fictícias no padrão do gerador de testes
-- (tests/utils/fakePlate.ts, prefixo "ZZ").
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Usuários sintéticos (o gatilho cria os perfis).
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'usuario-a@example.test', '{"full_name":"Usuária Teste A"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'usuario-b@example.test', '{"full_name":"Usuário Teste B"}', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

select is((select count(*)::int from public.profiles where email like '%@example.test'), 2, 'gatilho cria perfil para cada usuário do Auth');
select is((select full_name from public.profiles where id = '00000000-0000-4000-a000-00000000000a'), 'Usuária Teste A', 'perfil recebe o nome do cadastro');

-- Toda tabela de public tem RLS ligada.
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'RLS ativa em todas as tabelas de public'
);

-- Dados de B.
select pg_temp.login('00000000-0000-4000-a000-00000000000b');
select lives_ok($$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
    p_manufacture_year => 2020, p_current_odometer => 10000,
    p_brand_id => (select b.id from public.vehicle_brands b join public.vehicle_types t on t.id = b.vehicle_type_id where t.code = 'car' and b.name = 'Fiat'),
    p_model_id => (select m.id from public.vehicle_models m join public.vehicle_brands b on b.id = m.brand_id join public.vehicle_types t on t.id = b.vehicle_type_id where t.code = 'car' and b.name = 'Fiat' and m.name = 'Argo'),
    p_license_plate => 'ZZB-0001')
$$, 'B cadastra veículo pela RPC');
create temp table b_vehicle on commit drop as select id from public.vehicles;
grant select on b_vehicle to authenticated;
select lives_ok($$
  select public.create_maintenance(
    p_vehicle_id => (select id from b_vehicle), p_client_request_id => gen_random_uuid(),
    p_maintenance_category_id => (select id from public.maintenance_categories where name = 'Troca de óleo' and vehicle_type_id is null),
    p_item_name => 'Óleo sintético fictício', p_maintenance_date => public.app_today(), p_odometer => 10500)
$$, 'B registra manutenção');
select lives_ok($$
  insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_odometer)
  values (auth.uid(), (select id from b_vehicle), (select id from public.maintenance_categories where name = 'Pneus' and vehicle_type_id is null), 'Trocar pneus', 20000)
$$, 'B cria lembrete');
select lives_ok($$
  insert into public.user_consents (user_id, consent_type, document_version, accepted, accepted_at)
  values (auth.uid(), 'terms_of_use', 'v1', true, now())
$$, 'B registra consentimento');
insert into public.maintenance_categories (name) values ('Categoria pessoal de B');
select is((select user_id from public.maintenance_categories where name = 'Categoria pessoal de B'),
  '00000000-0000-4000-a000-00000000000b'::uuid, 'categoria personalizada recebe o dono automaticamente');

-- A não enxerga nada de B.
reset role;
select pg_temp.login('00000000-0000-4000-a000-00000000000a');
select is((select count(*)::int from public.vehicles), 0, 'A não vê veículos de B');
select is((select count(*)::int from public.maintenance_records), 0, 'A não vê manutenções de B');
select is((select count(*)::int from public.odometer_readings), 0, 'A não vê leituras de B');
select is((select count(*)::int from public.maintenance_reminders), 0, 'A não vê lembretes de B');
select is((select count(*)::int from public.user_consents), 0, 'A não vê consentimentos de B');
select is((select count(*)::int from public.profiles), 1, 'A vê só o próprio perfil');
select is((select count(*)::int from public.maintenance_categories where not is_system), 0, 'A não vê categorias personalizadas de B');
select ok((select count(*) from public.maintenance_categories where is_system) > 0, 'A vê as categorias do sistema');

-- A não altera nem apaga dados de B (RLS filtra: 0 linhas afetadas).
reset role;
create temp table ids on commit drop as
  select (select id from public.vehicles where user_id = '00000000-0000-4000-a000-00000000000b') as vehicle_id,
         (select id from public.maintenance_records where user_id = '00000000-0000-4000-a000-00000000000b') as maintenance_id;
grant select on ids to authenticated;
select pg_temp.login('00000000-0000-4000-a000-00000000000a');
update public.vehicles set custom_brand = 'invasão' where id = (select vehicle_id from ids);
delete from public.maintenance_records where id = (select maintenance_id from ids);
delete from public.vehicles where id = (select vehicle_id from ids);
reset role;
select is((select custom_brand from public.vehicles where id = (select vehicle_id from ids)), null, 'A não edita veículo de B');
select is((select count(*)::int from public.maintenance_records where id = (select maintenance_id from ids)), 1, 'A não apaga manutenção de B');
select is((select count(*)::int from public.vehicles where id = (select vehicle_id from ids)), 1, 'A não apaga veículo de B');

-- A não usa as RPCs nem as FKs para mexer em dados de B.
select pg_temp.login('00000000-0000-4000-a000-00000000000a');
select throws_ok($$
  select public.create_maintenance(
    p_vehicle_id => (select vehicle_id from ids), p_client_request_id => gen_random_uuid(),
    p_maintenance_category_id => (select id from public.maintenance_categories where name = 'Freios' and vehicle_type_id is null),
    p_item_name => 'Tentativa', p_maintenance_date => public.app_today(), p_odometer => 99999)
$$, 'P0001', 'Veículo não encontrado.', 'A não registra manutenção no veículo de B');
select throws_ok($$ select public.update_odometer((select vehicle_id from ids), 99999) $$,
  'P0001', 'Veículo não encontrado.', 'A não atualiza o hodômetro de B');
select throws_ok($$
  insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_odometer)
  values (auth.uid(), (select vehicle_id from ids), (select id from public.maintenance_categories where name = 'Pneus' and vehicle_type_id is null), 'x', 1)
$$, 'P0001', 'Veículo não encontrado.', 'A não cria lembrete no veículo de B');
select throws_ok($$
  insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_odometer)
  values ('00000000-0000-4000-a000-00000000000b', (select vehicle_id from ids), (select id from public.maintenance_categories where name = 'Pneus' and vehicle_type_id is null), 'x', 1)
$$, 'P0001', 'Veículo não encontrado.', 'A não cria lembrete em nome de B');
select throws_ok($$
  insert into public.user_consents (user_id, consent_type, document_version, accepted, accepted_at)
  values ('00000000-0000-4000-a000-00000000000b', 'marketing', 'v1', true, now())
$$, '42501', null, 'RLS impede registrar consentimento em nome de B');
select throws_ok($$
  insert into public.maintenance_attachments (user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type)
  values (auth.uid(), (select maintenance_id from ids), auth.uid() || '/' || (select maintenance_id from ids) || '/nota.jpg', 'nota.jpg', 'image/jpeg', 1000, 'invoice')
$$, '23503', null, 'FK composta impede anexo de A na manutenção de B');

-- Escritas que só as RPCs podem fazer.
select throws_ok($$
  insert into public.odometer_readings (user_id, vehicle_id, odometer_value, reading_date, source_type)
  values (auth.uid(), gen_random_uuid(), 1, current_date, 'manual_update')
$$, '42501', null, 'app não grava leitura direto na tabela');
select throws_ok($$
  insert into public.vehicles (user_id, vehicle_type_id, manufacture_year, current_odometer, custom_brand, custom_model)
  values (auth.uid(), (select id from public.vehicle_types where code = 'car'), 2020, 0, 'x', 'y')
$$, '42501', null, 'app não cria veículo sem a RPC');
select throws_ok($$ update public.vehicles set current_odometer = 0 $$,
  '42501', null, 'app não altera current_odometer direto');
select throws_ok($$ update public.maintenance_records set odometer = 1 $$,
  '42501', null, 'app não altera km da manutenção direto');
select throws_ok($$ select public.admin_usage_stats() $$,
  '42501', null, 'app não acessa estatísticas administrativas');

-- Anônimo: só o catálogo.
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select ok((select count(*) from public.vehicle_types) = 5, 'anônimo lê o catálogo (keepalive)');
select throws_ok($$ select count(*) from public.vehicles $$, '42501', null, 'anônimo não acessa veículos');
reset role;

select * from finish();
rollback;
