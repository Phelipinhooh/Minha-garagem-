-- Minha Garagem — Etapa 2
-- 0001: utilitários compartilhados.
-- Nenhum dado de usuário aqui. Compatível com Supabase local e Supabase Free.

-- Atualiza updated_at em toda alteração.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Data de "hoje" no fuso de apresentação do app (America/Sao_Paulo).
-- Usada para rejeitar datas futuras e para a leitura de cadastro.
create or replace function public.app_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Formata quilometragem no padrão brasileiro: 25000 -> '25.000'.
create or replace function public.format_km(value integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(to_char(value, 'FM999,999,999,990'), ',', '.');
$$;

-- Normalização de placa: remove hífen/espaços, maiúsculas, vazio -> NULL.
-- Mesma regra de src/domain/plate.ts.
create or replace function public.normalize_plate(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select nullif(upper(regexp_replace(coalesce(value, ''), '[\s-]', '', 'g')), '');
$$;

-- Formato antigo (AAA9999) ou Mercosul (AAA9A99), já normalizado.
create or replace function public.is_valid_plate(normalized text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select normalized ~ '^[A-Z]{3}[0-9]{4}$' or normalized ~ '^[A-Z]{3}[0-9][A-Z][0-9]{2}$';
$$;

-- Erro de regra de negócio padronizado: mensagem em português para o
-- usuário e código estável no HINT para o app tratar.
create or replace function public.raise_business_error(p_code text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_message, hint = p_code;
end;
$$;

-- Executável pelo app: gatilhos de validação rodam com o papel de quem grava.
-- Não lê nem grava dados; só lança o erro.
revoke all on function public.raise_business_error(text, text) from public, anon;
grant execute on function public.raise_business_error(text, text) to authenticated;
