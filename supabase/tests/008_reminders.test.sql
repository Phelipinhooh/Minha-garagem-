-- Etapa 7: lembretes. Critério obrigatório, conclusão coerente, posse e RLS,
-- categoria acessível e cascata ao excluir o veículo. Somente dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-0000000000a7', 'usuario-j@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-0000000000b7', 'usuario-k@example.test', 'authenticated', 'authenticated');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.cat(n text) returns uuid language sql as $$
  select id from public.maintenance_categories where name = n and vehicle_type_id is null and is_system;
$$;

create temp table t (key text primary key, val uuid) on commit drop;
grant all on t to authenticated, anon;

select pg_temp.login('00000000-0000-4000-a000-0000000000a7');
insert into t select 'va', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
  p_manufacture_year => 2019, p_current_odometer => 10000,
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício');
reset role;
select pg_temp.login('00000000-0000-4000-a000-0000000000b7');
insert into t select 'vb', public.create_vehicle(
  p_vehicle_type_id => (select id from public.vehicle_types where code = 'car'),
  p_manufacture_year => 2020, p_current_odometer => 20000,
  p_custom_brand => 'Marca Fictícia', p_custom_model => 'Modelo Fictício');
reset role;

select pg_temp.login('00000000-0000-4000-a000-0000000000a7');
-- Critérios: data, km ou os dois; nenhum é recusado.
select lives_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_date)
  values (%L, %L, %L, 'Por data', current_date + 30)$q$, '00000000-0000-4000-a000-0000000000a7', (select val from t where key = 'va'), pg_temp.cat('Troca de óleo')),
  'lembrete só com data');
select lives_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_odometer)
  values (%L, %L, %L, 'Por km', 15000)$q$, '00000000-0000-4000-a000-0000000000a7', (select val from t where key = 'va'), pg_temp.cat('Freios')),
  'lembrete só com km');
select lives_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_date, target_odometer)
  values (%L, %L, %L, 'Por ambos', current_date + 10, 12000)$q$, '00000000-0000-4000-a000-0000000000a7', (select val from t where key = 'va'), pg_temp.cat('Pneus')),
  'lembrete com data e km');
select throws_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description)
  values (%L, %L, %L, 'Sem critério')$q$, '00000000-0000-4000-a000-0000000000a7', (select val from t where key = 'va'), pg_temp.cat('Pneus')),
  '23514', null, 'sem critério de vencimento é recusado');
select throws_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_odometer)
  values (%L, %L, %L, '   ', 15000)$q$, '00000000-0000-4000-a000-0000000000a7', (select val from t where key = 'va'), pg_temp.cat('Pneus')),
  '23514', null, 'descrição vazia é recusada');

-- Conclusão: status e completed_at andam juntos.
select throws_ok($q$update public.maintenance_reminders set status = 'completed' where description = 'Por km'$q$,
  '23514', null, 'concluir sem completed_at é recusado');
select lives_ok($q$update public.maintenance_reminders set status = 'completed', completed_at = now() where description = 'Por km'$q$,
  'concluir com completed_at');
select lives_ok($q$update public.maintenance_reminders set status = 'active', completed_at = null where description = 'Por km'$q$,
  'reabrir');
select lives_ok($q$update public.maintenance_reminders set description = 'Por data (editado)', target_date = current_date + 45 where description = 'Por data'$q$,
  'edição de descrição e data');

-- Posse: veículo de outro usuário e user_id alheio.
select throws_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_date)
  values (%L, %L, %L, 'Veículo alheio', current_date + 5)$q$, '00000000-0000-4000-a000-0000000000a7', (select val from t where key = 'vb'), pg_temp.cat('Pneus')),
  null, null, 'não cria lembrete para veículo de outro usuário');
select throws_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_date)
  values (%L, %L, %L, 'Usuário alheio', current_date + 5)$q$, '00000000-0000-4000-a000-0000000000b7', (select val from t where key = 'va'), pg_temp.cat('Pneus')),
  null, null, 'não grava em nome de outro usuário');
select is((select count(*)::int from public.maintenance_reminders), 3, 'o dono vê os 3 lembretes válidos');
reset role;

-- Categoria personalizada de outro usuário não vale (criada pelo próprio dono, como no app).
select pg_temp.login('00000000-0000-4000-a000-0000000000b7');
insert into public.maintenance_categories (name) values ('Tipo do usuário K');
insert into t select 'ck', id from public.maintenance_categories where name = 'Tipo do usuário K' and not is_system;
reset role;
select pg_temp.login('00000000-0000-4000-a000-0000000000a7');
select throws_ok(format($q$insert into public.maintenance_reminders (user_id, vehicle_id, maintenance_category_id, description, target_date)
  values (%L, %L, %L, 'Categoria alheia', current_date + 5)$q$, '00000000-0000-4000-a000-0000000000a7', (select val from t where key = 'va'), (select val from t where key = 'ck')),
  null, null, 'categoria personalizada de outro usuário é recusada');
reset role;

-- Outro usuário: não lê, não altera, não exclui.
select pg_temp.login('00000000-0000-4000-a000-0000000000b7');
select is((select count(*)::int from public.maintenance_reminders), 0, 'outro usuário não lê os lembretes');
update public.maintenance_reminders set description = 'invasão';
delete from public.maintenance_reminders;
reset role;
select is((select count(*)::int from public.maintenance_reminders where user_id = '00000000-0000-4000-a000-0000000000a7' and description <> 'invasão'), 3,
  'alteração e exclusão do outro usuário não afetam nada');

-- Cascata: excluir o veículo remove os lembretes.
select pg_temp.login('00000000-0000-4000-a000-0000000000a7');
select lives_ok(format('select public.delete_vehicle(%L)', (select val from t where key = 'va')), 'exclui o veículo');
reset role;
select is((select count(*)::int from public.maintenance_reminders where user_id = '00000000-0000-4000-a000-0000000000a7'), 0, 'lembretes saem junto com o veículo');

select * from finish();
rollback;
