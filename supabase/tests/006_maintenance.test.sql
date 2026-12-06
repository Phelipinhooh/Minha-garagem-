-- Etapa 5: manutenções (Outros exige descrição, anexo atômico, exclusão
-- sem reduzir o hodômetro, isolamento entre usuários).
-- Somente dados sintéticos (placas fictícias com prefixo "ZZ").
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-0000000000a5', 'usuario-m@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-0000000000b5', 'usuario-n@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.cat(n text) returns uuid language sql as $$
  select id from public.maintenance_categories where name = n and vehicle_type_id is null and is_system;
$$;

create temp table t (key text primary key, val uuid) on commit drop;
grant all on t to authenticated, anon;

select pg_temp.login('00000000-0000-4000-a000-0000000000a5');
insert into t select 'v', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'motorcycle'),
  p_manufacture_year => 2020, p_current_odometer => 25000,
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício', p_license_plate => 'ZZM-0001');

-- "Outros" sem descrição é recusado; com descrição, aceito.
select throws_ok(format($q$select public.create_maintenance(
    p_vehicle_id => %L, p_client_request_id => gen_random_uuid(), p_maintenance_category_id => %L,
    p_item_name => 'Serviço fictício', p_maintenance_date => public.app_today(), p_odometer => 26000)$q$,
  (select val from t where key = 'v'), pg_temp.cat('Outros')),
  'P0001', 'Descreva o tipo de manutenção ao escolher "Outros".', '"Outros" sem descrição é recusado');
select is((select current_odometer from public.vehicles where id = (select val from t where key = 'v')), 25000,
  'recusa não altera o hodômetro');

insert into t select 'm', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'v'), p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => pg_temp.cat('Outros'), p_custom_type => 'Lavagem técnica fictícia',
  p_item_name => 'Serviço fictício', p_maintenance_date => public.app_today(), p_odometer => 26000,
  p_amount => 85.90,
  p_items => '[{"item_name":"Item A fictício","total_amount":50},{"item_name":"Item B fictício","total_amount":35.90}]'::jsonb
) ->> 'maintenance_id')::uuid;
select is((select current_odometer from public.vehicles where id = (select val from t where key = 'v')), 26000,
  'hodômetro atualizado automaticamente');
select is((select count(*)::int from public.maintenance_items where maintenance_id = (select val from t where key = 'm')), 2,
  'itens múltiplos gravados');
select is((select amount from public.maintenance_records where id = (select val from t where key = 'm')), 85.90::numeric,
  'total pago separado dos itens');

-- Troca de categoria para "Outros" sem descrição também é recusada.
select throws_ok(format('update public.maintenance_records set custom_type = null where id = %L',
  (select val from t where key = 'm')), 'P0001', null, 'remover a descrição de "Outros" é recusado');

-- Anexo: registrar e trocar devolve o caminho anterior; um por tipo.
create temp table a1 on commit drop as select public.replace_maintenance_attachment(
  (select val from t where key = 'm'), 'invoice', 'nota-1.jpg', 1000) as res;
grant all on a1 to authenticated;
select is((select res ->> 'previous_path' from a1), null, 'primeiro anexo não tem anterior');
select is((select res ->> 'file_path' from a1),
  '00000000-0000-4000-a000-0000000000a5/' || (select val from t where key = 'm') || '/nota-1.jpg', 'caminho na pasta da manutenção');
insert into public.maintenance_ocr_results (user_id, maintenance_id, attachment_id, provider, extracted_data, reviewed_by_user)
select '00000000-0000-4000-a000-0000000000a5', (select val from t where key = 'm'), (res ->> 'attachment_id')::uuid,
  'tesseractjs-on-device', '{"issuerName":"OFICINA FICTICIA","totalAmount":85.9}'::jsonb, true from a1;

create temp table a2 on commit drop as select public.replace_maintenance_attachment(
  (select val from t where key = 'm'), 'invoice', 'nota-2.jpg', 2000) as res;
grant all on a2 to authenticated;
select is((select res ->> 'previous_path' from a2),
  '00000000-0000-4000-a000-0000000000a5/' || (select val from t where key = 'm') || '/nota-1.jpg', 'troca devolve o caminho anterior');
select is((select count(*)::int from public.maintenance_attachments where maintenance_id = (select val from t where key = 'm')), 1,
  'continua um anexo de nota por manutenção');
select is((select count(*)::int from public.maintenance_ocr_results where maintenance_id = (select val from t where key = 'm')), 1,
  'resultado do OCR permanece após a troca da foto');
select throws_ok(format($q$select public.replace_maintenance_attachment(%L, 'invoice', '../fora.jpg', 10)$q$,
  (select val from t where key = 'm')), '23514', null, 'nome de arquivo inválido é recusado');
select throws_ok(format($q$select public.replace_maintenance_attachment(%L, 'invoice', 'nota.png', 10)$q$,
  (select val from t where key = 'm')), '23514', null, 'anexo que não é JPEG é recusado');

-- Outro usuário: não lê, não anexa, não exclui.
reset role;
select pg_temp.login('00000000-0000-4000-a000-0000000000b5');
select is((select count(*)::int from public.maintenance_records), 0, 'outro usuário não vê a manutenção');
select is((select count(*)::int from public.maintenance_attachments), 0, 'outro usuário não vê o anexo');
select is((select count(*)::int from public.maintenance_ocr_results), 0, 'outro usuário não vê o OCR');
select throws_ok(format($q$select public.replace_maintenance_attachment(%L, 'invoice', 'x.jpg', 10)$q$,
  (select val from t where key = 'm')), 'P0001', 'Manutenção não encontrada.', 'outro usuário não anexa');
select throws_ok(format('select public.delete_maintenance(%L)', (select val from t where key = 'm')),
  'P0001', 'Manutenção não encontrada.', 'outro usuário não exclui');
select throws_ok(format($q$select public.create_maintenance(
    p_vehicle_id => %L, p_client_request_id => gen_random_uuid(), p_maintenance_category_id => %L,
    p_item_name => 'Invasão fictícia', p_maintenance_date => public.app_today(), p_odometer => 99999)$q$,
  (select val from t where key = 'v'), pg_temp.cat('Freios')),
  'P0001', 'Veículo não encontrado.', 'outro usuário não registra manutenção no veículo alheio');
reset role;

set local role anon;
select throws_ok(format('select public.delete_maintenance(%L)', (select val from t where key = 'm')),
  '42501', null, 'anônimo não executa delete_maintenance');
reset role;

-- O dono exclui: caminhos devolvidos, cascata e hodômetro preservado.
select pg_temp.login('00000000-0000-4000-a000-0000000000a5');
create temp table d on commit drop as select public.delete_maintenance((select val from t where key = 'm')) as res;
grant all on d to authenticated;
select is((select res -> 'maintenance_attachments' from d),
  jsonb_build_array('00000000-0000-4000-a000-0000000000a5/' || (select val from t where key = 'm') || '/nota-2.jpg'),
  'exclusão devolve os caminhos dos anexos');
reset role;
select is((select count(*)::int from public.maintenance_records where id = (select val from t where key = 'm')), 0, 'manutenção excluída');
select is((select count(*)::int from public.maintenance_items where maintenance_id = (select val from t where key = 'm')), 0, 'itens em cascata');
select is((select count(*)::int from public.maintenance_attachments where maintenance_id = (select val from t where key = 'm')), 0, 'anexos em cascata');
select is((select count(*)::int from public.maintenance_ocr_results where maintenance_id = (select val from t where key = 'm')), 0, 'OCR em cascata');
select is((select current_odometer from public.vehicles where id = (select val from t where key = 'v')), 26000,
  'exclusão não reduz o hodômetro');
select is((select count(*)::int from public.odometer_readings
  where vehicle_id = (select val from t where key = 'v') and odometer_value = 26000 and maintenance_id is null), 1,
  'a leitura fica, sem vínculo com a manutenção');

-- Depois da exclusão, km igual à leitura que ficou continua recusado.
select pg_temp.login('00000000-0000-4000-a000-0000000000a5');
select throws_ok(format($q$select public.create_maintenance(
    p_vehicle_id => %L, p_client_request_id => gen_random_uuid(), p_maintenance_category_id => %L,
    p_item_name => 'Pastilha fictícia', p_maintenance_date => public.app_today(), p_odometer => 26000)$q$,
  (select val from t where key = 'v'), pg_temp.cat('Freios')),
  'P0001', 'Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 26.000 km.',
  'km igual ao último continua recusado após a exclusão');

-- Tipo personalizado (seção 9.3): visível e utilizável só pelo dono.
insert into public.maintenance_categories (name, description) values ('Polimento fictício', 'Categoria de teste');
insert into t select 'cat', id from public.maintenance_categories where name = 'Polimento fictício';
select lives_ok(format($q$select public.create_maintenance(
    p_vehicle_id => %L, p_client_request_id => gen_random_uuid(), p_maintenance_category_id => %L,
    p_item_name => 'Polimento fictício', p_maintenance_date => public.app_today(), p_odometer => 27000)$q$,
  (select val from t where key = 'v'), (select val from t where key = 'cat')), 'tipo personalizado próprio é aceito');
reset role;
select is((select user_id from public.maintenance_categories where id = (select val from t where key = 'cat')),
  '00000000-0000-4000-a000-0000000000a5'::uuid, 'categoria personalizada pertence ao usuário');
select pg_temp.login('00000000-0000-4000-a000-0000000000b5');
select is((select count(*)::int from public.maintenance_categories where id = (select val from t where key = 'cat')), 0,
  'outro usuário não vê o tipo personalizado');
insert into t select 'v2', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'motorcycle'),
  p_manufacture_year => 2020, p_current_odometer => 100,
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício');
select throws_ok(format($q$select public.create_maintenance(
    p_vehicle_id => %L, p_client_request_id => gen_random_uuid(), p_maintenance_category_id => %L,
    p_item_name => 'Uso indevido', p_maintenance_date => public.app_today(), p_odometer => 200)$q$,
  (select val from t where key = 'v2'), (select val from t where key = 'cat')),
  'P0001', 'Tipo de manutenção inválido para este veículo.', 'outro usuário não usa o tipo personalizado alheio');
reset role;

-- Duas manutenções no mesmo dia: a mais antiga pode ter o km corrigido
-- (sem cruzar dias nem repetir km); a mais recente não reduz o hodômetro.
select pg_temp.login('00000000-0000-4000-a000-0000000000a5');
insert into t select 'v3', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
  p_manufacture_year => 2020, p_current_odometer => 1000,
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício');
insert into t select 'd1', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'v3'), p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => pg_temp.cat('Freios'), p_item_name => 'Pastilha fictícia',
  p_maintenance_date => public.app_today(), p_odometer => 2000) ->> 'maintenance_id')::uuid;
insert into t select 'd2', (public.create_maintenance(
  p_vehicle_id => (select val from t where key = 'v3'), p_client_request_id => gen_random_uuid(),
  p_maintenance_category_id => pg_temp.cat('Pneus'), p_item_name => 'Pneu fictício',
  p_maintenance_date => public.app_today(), p_odometer => 3000) ->> 'maintenance_id')::uuid;
select lives_ok(format('select public.update_maintenance(%L, public.app_today(), 2100)', (select val from t where key = 'd1')),
  'editar o km da manutenção mais antiga do mesmo dia é aceito');
select throws_ok(format('select public.update_maintenance(%L, public.app_today(), 3000)', (select val from t where key = 'd1')),
  'P0001', null, 'km repetido no mesmo dia é recusado');
select throws_ok(format('select public.update_maintenance(%L, public.app_today(), 2500)', (select val from t where key = 'd2')),
  'P0001', null, 'a mais recente não reduz o hodômetro atual');
select is((select current_odometer from public.vehicles where id = (select val from t where key = 'v3')), 3000, 'hodômetro preservado');
reset role;

select * from finish();
rollback;
