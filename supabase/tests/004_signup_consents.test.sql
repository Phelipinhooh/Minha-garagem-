-- Etapa 3: consentimentos gravados no cadastro (LGPD) e preferência de
-- notificação. Somente dados sintéticos (@example.test).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Cadastro pelo app com aceite dos documentos e marketing recusado.
insert into auth.users (id, email, aud, role, raw_user_meta_data) values (
  '00000000-0000-4000-a000-0000000000e1', 'cadastro-1@example.test', 'authenticated', 'authenticated',
  '{"full_name":"Pessoa Fictícia 1","consents":{"terms_of_use":"v1","privacy_policy":"v1","marketing":false}}');

select results_eq(
  $$ select consent_type, document_version, accepted, accepted_at is not null
     from public.user_consents where user_id = '00000000-0000-4000-a000-0000000000e1' order by consent_type $$,
  $$ values ('marketing'::text, 'v1'::text, false, false), ('privacy_policy', 'v1', true, true), ('terms_of_use', 'v1', true, true) $$,
  'cadastro grava Termos e Privacidade aceitos e a recusa de marketing');
select ok(
  (select bool_and(accepted_at between now() - interval '1 minute' and now() + interval '1 second')
   from public.user_consents where user_id = '00000000-0000-4000-a000-0000000000e1' and accepted),
  'data e hora do aceite vêm do servidor');

-- Marketing aceito.
insert into auth.users (id, email, aud, role, raw_user_meta_data) values (
  '00000000-0000-4000-a000-0000000000e2', 'cadastro-2@example.test', 'authenticated', 'authenticated',
  '{"full_name":"Pessoa Fictícia 2","consents":{"terms_of_use":"v1","privacy_policy":"v1","marketing":true,"marketing_version":"v1"}}');
select is(
  (select accepted from public.current_user_consents where user_id = '00000000-0000-4000-a000-0000000000e2' and consent_type = 'marketing'),
  true, 'marketing aceito fica registrado');

-- Sem aceite obrigatório: cadastro recusado.
select throws_ok(
  $$ insert into auth.users (id, email, aud, role, raw_user_meta_data) values (
       '00000000-0000-4000-a000-0000000000e3', 'cadastro-3@example.test', 'authenticated', 'authenticated',
       '{"consents":{"terms_of_use":"v1","marketing":true}}') $$,
  'P0001', 'É preciso aceitar os Termos de Uso e a Política de Privacidade para criar a conta.',
  'cadastro sem aceite da Privacidade é recusado');
select throws_ok(
  $$ insert into auth.users (id, email, aud, role, raw_user_meta_data) values (
       '00000000-0000-4000-a000-0000000000e4', 'cadastro-4@example.test', 'authenticated', 'authenticated',
       '{"consents":{"terms_of_use":"","privacy_policy":"v1"}}') $$,
  'P0001', 'É preciso aceitar os Termos de Uso e a Política de Privacidade para criar a conta.',
  'versão vazia dos Termos é recusada');
select is((select count(*)::int from public.profiles where id in
  ('00000000-0000-4000-a000-0000000000e3', '00000000-0000-4000-a000-0000000000e4')), 0,
  'cadastro recusado não deixa perfil');

-- Conta criada fora do app (sem a chave consents): perfil sem consentimentos.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-0000000000e5', 'admin-criada@example.test', 'authenticated', 'authenticated');
select is((select count(*)::int from public.user_consents where user_id = '00000000-0000-4000-a000-0000000000e5'), 0,
  'conta sem consents não recebe registros (o app pede o aceite)');

-- Preferência de notificação: padrão ligada, editável só pelo dono.
select is((select notifications_enabled from public.profiles where id = '00000000-0000-4000-a000-0000000000e1'), true,
  'notificações ligadas por padrão');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}', true),
       set_config('role', 'authenticated', true);
update public.profiles set notifications_enabled = false;
reset role;
select results_eq(
  $$ select id::text, notifications_enabled from public.profiles
     where id in ('00000000-0000-4000-a000-0000000000e1', '00000000-0000-4000-a000-0000000000e2') order by id $$,
  $$ values ('00000000-0000-4000-a000-0000000000e1', false), ('00000000-0000-4000-a000-0000000000e2', true) $$,
  'usuário altera só a própria preferência');

select * from finish();
rollback;
