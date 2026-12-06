-- 0008 (Etapa 3): consentimentos no cadastro e preferência de notificação.
--
-- O app envia no cadastro (options.data):
--   { "full_name": "...",
--     "consents": { "terms_of_use": "v1", "privacy_policy": "v1",
--                   "marketing": true|false, "marketing_version": "v1" } }
-- O gatilho grava os consentimentos na MESMA transação que cria a conta,
-- com data e hora do servidor (nunca do aparelho). Sem o aceite dos Termos
-- e da Privacidade, o cadastro é recusado.
-- Contas criadas sem a chave "consents" (admin, testes) não recebem
-- registros: o app mostra o portão de consentimento no primeiro acesso.

alter table public.profiles
  add column notifications_enabled boolean not null default true;

grant update (notifications_enabled) on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  consents jsonb := new.raw_user_meta_data -> 'consents';
  terms_version text;
  privacy_version text;
  marketing_version text;
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    nullif(btrim(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120)), ''),
    new.email
  )
  on conflict (id) do nothing;

  if consents is null or jsonb_typeof(consents) <> 'object' then
    return new;
  end if;

  terms_version := nullif(btrim(left(consents ->> 'terms_of_use', 40)), '');
  privacy_version := nullif(btrim(left(consents ->> 'privacy_policy', 40)), '');
  if terms_version is null or privacy_version is null then
    raise exception using
      errcode = 'P0001',
      message = 'É preciso aceitar os Termos de Uso e a Política de Privacidade para criar a conta.',
      hint = 'consent_required';
  end if;

  insert into public.user_consents (user_id, consent_type, document_version, accepted, accepted_at)
  values
    (new.id, 'terms_of_use', terms_version, true, now()),
    (new.id, 'privacy_policy', privacy_version, true, now());

  -- Marketing: separado e opcional. A recusa também fica registrada.
  marketing_version := coalesce(nullif(btrim(left(consents ->> 'marketing_version', 40)), ''), privacy_version);
  if consents -> 'marketing' = 'true'::jsonb then
    insert into public.user_consents (user_id, consent_type, document_version, accepted, accepted_at)
    values (new.id, 'marketing', marketing_version, true, now());
  else
    insert into public.user_consents (user_id, consent_type, document_version, accepted)
    values (new.id, 'marketing', marketing_version, false);
  end if;

  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
