-- 0004: garagem (veículos).
-- Escrita de veículo novo só pela RPC create_vehicle (cria a leitura de
-- cadastro na mesma transação). current_odometer só muda pelas RPCs.

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  vehicle_type_id uuid not null references public.vehicle_types (id) on delete restrict,
  other_type_description text check (other_type_description is null or length(btrim(other_type_description)) between 1 and 60),
  brand_id uuid references public.vehicle_brands (id) on delete restrict,
  model_id uuid references public.vehicle_models (id) on delete restrict,
  -- Marca/modelo digitados quando não estão no catálogo (D6).
  custom_brand text check (custom_brand is null or length(btrim(custom_brand)) between 1 and 80),
  custom_model text check (custom_model is null or length(btrim(custom_model)) between 1 and 80),
  manufacture_year integer not null check (manufacture_year between 1900 and 2100),
  model_year integer check (model_year is null or model_year between 1900 and 2101),
  engine_description text check (engine_description is null or length(engine_description) <= 60),
  license_plate text check (license_plate is null or length(license_plate) <= 10),
  license_plate_normalized text generated always as (public.normalize_plate(license_plate)) stored,
  current_odometer integer not null check (current_odometer >= 0),
  usage_type text check (usage_type is null or usage_type in ('personal', 'work', 'app_driver', 'delivery', 'other')),
  photo_path text check (photo_path is null or length(photo_path) <= 300),
  is_active boolean not null default true,
  client_request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Alvo das FKs compostas de posse (id, user_id).
  constraint vehicles_id_user_uq unique (id, user_id),
  constraint vehicles_plate_format_chk check (
    license_plate_normalized is null or public.is_valid_plate(license_plate_normalized)
  ),
  constraint vehicles_brand_chk check (brand_id is not null or custom_brand is not null),
  constraint vehicles_model_chk check (model_id is not null or custom_model is not null),
  constraint vehicles_model_year_chk check (
    model_year is null or model_year between manufacture_year and manufacture_year + 1
  ),
  constraint vehicles_request_uq unique (user_id, client_request_id)
);

create index vehicles_user_idx on public.vehicles (user_id);
create index vehicles_plate_idx on public.vehicles (license_plate_normalized);
-- Mesma placa não pode estar em dois veículos ativos do mesmo usuário.
create unique index vehicles_user_plate_active_uq
  on public.vehicles (user_id, license_plate_normalized)
  where is_active and license_plate_normalized is not null;

create trigger vehicles_updated_at before update on public.vehicles
  for each row execute function public.set_updated_at();

-- Coerência com o catálogo: modelo pertence à marca, marca/modelo do tipo
-- escolhido, e itens personalizados só do próprio dono.
create or replace function public.check_vehicle_catalog()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.vehicle_types t
    where t.id = new.vehicle_type_id and (t.is_system or t.user_id = new.user_id)
  ) then
    perform public.raise_business_error('invalid_vehicle_type', 'Tipo de veículo inválido.');
  end if;

  if new.brand_id is not null and not exists (
    select 1 from public.vehicle_brands b
    where b.id = new.brand_id and b.vehicle_type_id = new.vehicle_type_id
      and (b.is_system or b.user_id = new.user_id)
  ) then
    perform public.raise_business_error('invalid_brand', 'Marca inválida para este tipo de veículo.');
  end if;

  if new.model_id is not null and not exists (
    select 1 from public.vehicle_models m
    where m.id = new.model_id and m.brand_id is not distinct from new.brand_id
      and (m.is_system or m.user_id = new.user_id)
  ) then
    perform public.raise_business_error('invalid_model', 'Modelo inválido para esta marca.');
  end if;

  if new.manufacture_year > extract(year from public.app_today())::int + 1 then
    perform public.raise_business_error('invalid_year', 'Ano de fabricação inválido.');
  end if;

  return new;
end;
$$;

create trigger vehicles_catalog
  before insert or update of vehicle_type_id, brand_id, model_id, manufacture_year, user_id
  on public.vehicles
  for each row execute function public.check_vehicle_catalog();

-- Erro amigável para placa duplicada (em vez da violação de índice crua).
create or replace function public.check_vehicle_plate_unique()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- Colunas geradas ainda não estão calculadas em gatilhos BEFORE.
  normalized text := public.normalize_plate(new.license_plate);
begin
  if normalized is null then
    new.license_plate := null; -- placa vazia
    return new;
  end if;
  if not public.is_valid_plate(normalized) then
    perform public.raise_business_error('invalid_plate', 'Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).');
  end if;
  if new.is_active and exists (
    select 1 from public.vehicles v
    where v.user_id = new.user_id and v.id <> new.id and v.is_active
      and v.license_plate_normalized = normalized
  ) then
    perform public.raise_business_error('duplicate_plate', 'Você já tem um veículo ativo com esta placa.');
  end if;
  return new;
end;
$$;

create trigger vehicles_plate_unique
  before insert or update of license_plate, is_active on public.vehicles
  for each row execute function public.check_vehicle_plate_unique();

-- RLS
alter table public.vehicles enable row level security;

revoke all on public.vehicles from anon, authenticated;
grant select, delete on public.vehicles to authenticated;
-- Edição comum: tudo menos dono, hodômetro e chaves técnicas.
grant update (
  vehicle_type_id, other_type_description, brand_id, model_id, custom_brand, custom_model,
  manufacture_year, model_year, engine_description, license_plate, usage_type, photo_path, is_active
) on public.vehicles to authenticated;

create policy "lê os próprios veículos" on public.vehicles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "edita os próprios veículos" on public.vehicles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "exclui os próprios veículos" on public.vehicles
  for delete to authenticated using (user_id = (select auth.uid()));
