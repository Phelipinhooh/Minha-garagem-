-- Placas, coerência do catálogo, anexos, OCR, lembretes e consentimentos.
-- Somente dados sintéticos (placas fictícias com prefixo "ZZ").
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-0000000000d1', 'usuario-d@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-0000000000d2', 'usuario-e@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.car(plate text, request uuid default null) returns uuid language sql as $$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
    p_manufacture_year => 2021, p_current_odometer => 1000,
    p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício', p_license_plate => plate,
    p_client_request_id => request);
$$;

-- Funções puras de placa.
select is(public.normalize_plate(' zzz-1234 '), 'ZZZ1234', 'normaliza removendo hífen/espaços e em maiúsculas');
select is(public.normalize_plate('   '), null, 'placa vazia vira NULL');
select ok(public.is_valid_plate('ZZZ1234'), 'formato antigo é válido');
select ok(public.is_valid_plate('ZZZ1Z23'), 'formato Mercosul é válido');
select ok(not public.is_valid_plate('ZZ12345'), 'formato inválido é rejeitado');
select ok(not public.is_valid_plate('ZZZ12Z3'), 'Mercosul com letra fora de posição é rejeitado');

create temp table t (key text primary key, val uuid) on commit drop;
grant all on t to authenticated;

select pg_temp.login('00000000-0000-4000-a000-0000000000d1');
select throws_ok($$ select pg_temp.car('ZZ-12345') $$, 'P0001',
  'Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).', 'placa inválida é rejeitada no banco');
insert into t values ('v1', pg_temp.car('zzd-0001'));
select is((select license_plate_normalized from public.vehicles where id = (select val from t where key = 'v1')), 'ZZD0001', 'placa salva normalizada');
select throws_ok($$ select pg_temp.car('ZZD0001') $$, 'P0001',
  'Você já tem um veículo ativo com esta placa.', 'mesma placa em dois veículos ativos do usuário é rejeitada');
select lives_ok($$ select pg_temp.car(null) $$, 'placa é opcional');
select lives_ok($$ select pg_temp.car('') $$, 'placa vazia é aceita como sem placa');
update public.vehicles set is_active = false where id = (select val from t where key = 'v1');
select lives_ok($$ select pg_temp.car('ZZD-0001') $$, 'placa liberada quando o outro veículo está inativo');
select throws_ok(
  format('update public.vehicles set is_active = true where id = %L', (select val from t where key = 'v1')),
  'P0001', 'Você já tem um veículo ativo com esta placa.', 'reativar com placa repetida é rejeitado');

reset role;
select pg_temp.login('00000000-0000-4000-a000-0000000000d2');
select lives_ok($$ select pg_temp.car('ZZD0001') $$, 'unicidade da placa é por usuário, não global');

-- Coerência com o catálogo.
select throws_ok($$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'motorcycle'),
    p_manufacture_year => 2021, p_current_odometer => 0,
    p_brand_id => (select b.id from public.vehicle_brands b join public.vehicle_types t on t.id = b.vehicle_type_id where t.code = 'car' and b.name = 'Fiat'),
    p_custom_model => 'Modelo Fictício')
$$, 'P0001', 'Marca inválida para este tipo de veículo.', 'marca de outro tipo de veículo é rejeitada');
select throws_ok($$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
    p_manufacture_year => 2021, p_current_odometer => 0,
    p_brand_id => (select b.id from public.vehicle_brands b join public.vehicle_types t on t.id = b.vehicle_type_id where t.code = 'car' and b.name = 'Fiat'),
    p_model_id => (select m.id from public.vehicle_models m join public.vehicle_brands b on b.id = m.brand_id where b.name = 'Toyota' and m.name = 'Hilux'))
$$, 'P0001', 'Modelo inválido para esta marca.', 'modelo de outra marca é rejeitado');
select throws_ok($$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
    p_manufacture_year => 2021, p_current_odometer => 0)
$$, '23514', null, 'marca e modelo são obrigatórios (catálogo ou manual)');
select throws_ok($$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
    p_manufacture_year => extract(year from now())::int + 2, p_current_odometer => 0,
    p_custom_brand => 'x', p_custom_model => 'y')
$$, 'P0001', 'Ano de fabricação inválido.', 'ano de fabricação no futuro é rejeitado');
select throws_ok($$
  select public.create_vehicle(
    p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
    p_manufacture_year => 2020, p_current_odometer => -1, p_custom_brand => 'x', p_custom_model => 'y')
$$, 'P0001', 'Informe a quilometragem atual (número inteiro, não negativo).', 'quilometragem inicial negativa é rejeitada');

-- Categoria específica de outro tipo de veículo não vale para este.
reset role;
select pg_temp.login('00000000-0000-4000-a000-0000000000d1');
insert into t select 'car', id from public.vehicles where license_plate_normalized = 'ZZD0001' and is_active;
select throws_ok(
  format($$select public.create_maintenance(p_vehicle_id => %L, p_client_request_id => gen_random_uuid(),
    p_maintenance_category_id => (select c.id from public.maintenance_categories c join public.vehicle_types vt on vt.id = c.vehicle_type_id where vt.code = 'motorcycle' and c.name = 'Coroa e pinhão'),
    p_item_name => 'Kit fictício', p_maintenance_date => public.app_today(), p_odometer => 2000)$$, (select val from t where key = 'car')),
  'P0001', 'Tipo de manutenção inválido para este veículo.', 'categoria de moto não vale para carro');

insert into t select 'm', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'car'), p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => (select c.id from public.maintenance_categories c join public.vehicle_types vt on vt.id = c.vehicle_type_id where vt.code = 'car' and c.name = 'Correia dentada'),
  p_item_name => 'Kit correia fictício', p_maintenance_date => public.app_today(), p_odometer => 2000,
  p_amount => 85.90,
  p_items => '[{"item_name":"Correia fictícia","quantity":1,"unit_amount":60,"total_amount":60},{"item_name":"Tensor fictício","quantity":1,"unit_amount":25.9,"total_amount":25.9}]'
) ->> 'maintenance_id')::uuid;
select is((select count(*)::int from public.maintenance_items where maintenance_id = (select val from t where key = 'm')), 2, 'itens múltiplos gravados na mesma transação');
select is((select amount from public.maintenance_records where id = (select val from t where key = 'm')), 85.90::numeric, 'total pago separado dos itens');

-- Anexos: caminho do próprio usuário, só JPEG, até 400 KB, 1 por tipo.
select lives_ok(
  format($$insert into public.maintenance_attachments (user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type)
    values (auth.uid(), %1$L, auth.uid() || '/' || %1$L || '/nota.jpg', 'nota.jpg', 'image/jpeg', 280000, 'invoice')$$, (select val from t where key = 'm')),
  'anexo de nota válido é aceito');
select throws_ok(
  format($$insert into public.maintenance_attachments (user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type)
    values (auth.uid(), %1$L, auth.uid() || '/' || %1$L || '/nota2.jpg', 'nota2.jpg', 'image/jpeg', 1000, 'invoice')$$, (select val from t where key = 'm')),
  '23505', null, 'só uma foto de nota por manutenção');
select throws_ok(
  format($$insert into public.maintenance_attachments (user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type)
    values (auth.uid(), %1$L, auth.uid() || '/' || %1$L || '/km.jpg', 'km.jpg', 'image/jpeg', 500000, 'odometer')$$, (select val from t where key = 'm')),
  '23514', null, 'anexo acima de 400 KB é rejeitado');
select throws_ok(
  format($$insert into public.maintenance_attachments (user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type)
    values (auth.uid(), %1$L, auth.uid() || '/' || %1$L || '/km.png', 'km.png', 'image/png', 1000, 'odometer')$$, (select val from t where key = 'm')),
  '23514', null, 'formato diferente de JPEG é rejeitado');
select throws_ok(
  format($$insert into public.maintenance_attachments (user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type)
    values (auth.uid(), %1$L, '00000000-0000-4000-a000-0000000000d2/' || %1$L || '/km.jpg', 'km.jpg', 'image/jpeg', 1000, 'odometer')$$, (select val from t where key = 'm')),
  '23514', null, 'caminho do arquivo precisa ser da pasta do próprio usuário');

-- OCR: sem texto bruto da nota.
select throws_ok(
  format($$insert into public.maintenance_ocr_results (user_id, maintenance_id, provider, extracted_data)
    values (auth.uid(), %L, 'tesseractjs-on-device', '{"rawText":"texto inteiro da nota"}')$$, (select val from t where key = 'm')),
  '23514', null, 'resultado de OCR com texto bruto é rejeitado');
select throws_ok(
  format($$insert into public.maintenance_ocr_results (user_id, maintenance_id, provider, extracted_data)
    values (auth.uid(), %L, 'google-cloud-vision', '{}')$$, (select val from t where key = 'm')),
  '23514', null, 'provedor de OCR em nuvem é rejeitado');
select lives_ok(
  format($$insert into public.maintenance_ocr_results (user_id, maintenance_id, provider, extracted_data, reviewed_by_user)
    values (auth.uid(), %L, 'mlkit-on-device', '{"date":"2026-01-10","totalAmount":85.9}', true)$$, (select val from t where key = 'm')),
  'resultado de OCR no aparelho com campos sugeridos é aceito');

-- Lembretes.
select throws_ok(
  format($$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description)
    values (auth.uid(), %L, (select id from public.maintenance_categories where name = 'Pneus' and vehicle_type_id is null), 'Sem critério')$$, (select val from t where key = 'car')),
  '23514', null, 'lembrete exige data ou quilometragem');
select lives_ok(
  format($$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_date, target_odometer)
    values (auth.uid(), %L, (select id from public.maintenance_categories where name = 'Pneus' and vehicle_type_id is null), 'Data e km', public.app_today() + 30, 12000)$$, (select val from t where key = 'car')),
  'lembrete por data e quilometragem é aceito');
select throws_ok($$ update public.maintenance_reminders set status = 'completed' $$, '23514', null,
  'concluir lembrete exige completed_at');
select lives_ok($$ update public.maintenance_reminders set status = 'completed', completed_at = now() $$, 'lembrete concluído');

-- Consentimentos: só inserção (histórico preservado).
insert into public.user_consents (user_id, consent_type, document_version, accepted, accepted_at)
values (auth.uid(), 'marketing', 'v1', true, now());
insert into public.user_consents (user_id, consent_type, document_version, accepted, revoked_at)
values (auth.uid(), 'marketing', 'v1', false, now());
select is((select accepted from public.current_user_consents where consent_type = 'marketing'), false, 'revogação vira o estado atual');
select is((select count(*)::int from public.user_consents where consent_type = 'marketing'), 2, 'histórico de consentimento preservado');
select throws_ok($$ update public.user_consents set accepted = true $$, '42501', null, 'consentimento não pode ser alterado');
select throws_ok($$ delete from public.user_consents $$, '42501', null, 'consentimento não pode ser apagado pelo app');

-- Perfil: só o nome é editável.
select lives_ok($$ update public.profiles set full_name = 'Nome Fictício Novo' where id = auth.uid() $$, 'usuário edita o próprio nome');
select throws_ok($$ update public.profiles set email = 'outro@example.test' $$, '42501', null, 'e-mail do perfil só muda pelo Auth');

-- Catálogo: app não escreve no catálogo do sistema.
select throws_ok($$ insert into public.vehicle_brands (vehicle_type_id, name) values ((select id from public.vehicle_types where code = 'car'), 'Marca Pirata') $$,
  '42501', null, 'app não grava no catálogo do sistema');
update public.maintenance_categories set name = 'Renomeada' where is_system;
select is((select count(*)::int from public.maintenance_categories where name = 'Renomeada'), 0,
  'app não altera categoria do sistema (RLS filtra)');

reset role;
select * from finish();
rollback;
