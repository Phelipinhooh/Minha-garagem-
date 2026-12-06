-- 0003: perfil e consentimentos (LGPD).
-- Senha e tokens ficam só no Supabase Auth; nada disso é guardado aqui.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or length(btrim(full_name)) between 1 and 120),
  email text,
  -- Sem avatar na Fase 1 (D7). Coluna mantida do modelo de dados para evolução.
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil quando o usuário se cadastra no Auth.
-- O nome vem dos metadados do cadastro (options.data.full_name).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    nullif(btrim(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120)), ''),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mantém o e-mail do perfil igual ao do Auth.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;
revoke all on function public.handle_user_email_change() from public, anon, authenticated;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Consentimentos: só inserção. Atualização ou revogação = novo registro.
create table public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  consent_type text not null check (consent_type in ('terms_of_use', 'privacy_policy', 'marketing')),
  document_version text not null check (length(btrim(document_version)) between 1 and 40),
  accepted boolean not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint user_consents_state_chk check (
    (accepted and accepted_at is not null and revoked_at is null)
    or (not accepted and accepted_at is null)
  )
);
create index user_consents_user_idx on public.user_consents (user_id, consent_type, created_at desc);

-- Estado atual de cada consentimento (último registro por tipo).
create view public.current_user_consents
with (security_invoker = true)
as
select distinct on (user_id, consent_type)
  user_id, consent_type, document_version, accepted, accepted_at, revoked_at, created_at
from public.user_consents
order by user_id, consent_type, created_at desc, id desc;

-- RLS
alter table public.profiles enable row level security;
alter table public.user_consents enable row level security;

revoke all on public.profiles, public.user_consents, public.current_user_consents from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert on public.user_consents to authenticated;
grant select on public.current_user_consents to authenticated;

create policy "lê o próprio perfil" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "edita o próprio perfil" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "lê os próprios consentimentos" on public.user_consents
  for select to authenticated using (user_id = (select auth.uid()));
create policy "registra os próprios consentimentos" on public.user_consents
  for insert to authenticated with check (user_id = (select auth.uid()));
