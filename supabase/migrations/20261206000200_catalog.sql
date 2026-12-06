-- 0002: catálogo do sistema (tipos, marcas, modelos e categorias de manutenção).
-- Escrita só pelo sistema (seed). Leitura liberada: são dados públicos e
-- não pessoais. Categorias personalizadas do usuário ficam visíveis só para ele.

create table public.vehicle_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null check (length(btrim(name)) between 1 and 60),
  sort_order integer not null default 0,
  is_system boolean not null default true,
  user_id uuid references auth.users (id) on delete cascade,
  is_active boolean not null default true,
  catalog_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicle_types_owner_chk check (is_system = (user_id is null))
);

create table public.vehicle_brands (
  id uuid primary key default gen_random_uuid(),
  vehicle_type_id uuid not null references public.vehicle_types (id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 80),
  is_system boolean not null default true,
  user_id uuid references auth.users (id) on delete cascade,
  is_active boolean not null default true,
  catalog_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicle_brands_owner_chk check (is_system = (user_id is null))
);
-- Sem duplicidade por tipo + marca no catálogo do sistema (alvo do upsert do seed).
create unique index vehicle_brands_system_uq on public.vehicle_brands (vehicle_type_id, name) where is_system;
create index vehicle_brands_type_idx on public.vehicle_brands (vehicle_type_id);

create table public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.vehicle_brands (id) on delete restrict,
  vehicle_type_id uuid not null references public.vehicle_types (id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 80),
  is_system boolean not null default true,
  user_id uuid references auth.users (id) on delete cascade,
  is_active boolean not null default true,
  catalog_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicle_models_owner_chk check (is_system = (user_id is null))
);
create unique index vehicle_models_system_uq on public.vehicle_models (brand_id, name) where is_system;
create index vehicle_models_brand_idx on public.vehicle_models (brand_id);

-- Modelo e marca precisam ser do mesmo tipo de veículo.
create or replace function public.check_model_brand_type()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.vehicle_brands b
    where b.id = new.brand_id and b.vehicle_type_id = new.vehicle_type_id
  ) then
    raise exception 'Modelo e marca de tipos de veículo diferentes.';
  end if;
  return new;
end;
$$;
create trigger vehicle_models_brand_type
  before insert or update of brand_id, vehicle_type_id on public.vehicle_models
  for each row execute function public.check_model_brand_type();

create table public.maintenance_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  description text check (description is null or length(description) <= 300),
  -- NULL = categoria comum a todos os tipos de veículo.
  vehicle_type_id uuid references public.vehicle_types (id) on delete restrict,
  sort_order integer not null default 0,
  is_system boolean not null default true,
  user_id uuid references auth.users (id) on delete cascade,
  is_active boolean not null default true,
  catalog_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint maintenance_categories_owner_chk check (is_system = (user_id is null))
);
create unique index maintenance_categories_system_uq
  on public.maintenance_categories (vehicle_type_id, name) nulls not distinct where is_system;
create unique index maintenance_categories_user_uq
  on public.maintenance_categories (user_id, lower(name)) where not is_system;

create trigger vehicle_types_updated_at before update on public.vehicle_types
  for each row execute function public.set_updated_at();
create trigger vehicle_brands_updated_at before update on public.vehicle_brands
  for each row execute function public.set_updated_at();
create trigger vehicle_models_updated_at before update on public.vehicle_models
  for each row execute function public.set_updated_at();
create trigger maintenance_categories_updated_at before update on public.maintenance_categories
  for each row execute function public.set_updated_at();

-- RLS
alter table public.vehicle_types enable row level security;
alter table public.vehicle_brands enable row level security;
alter table public.vehicle_models enable row level security;
alter table public.maintenance_categories enable row level security;

revoke all on public.vehicle_types, public.vehicle_brands, public.vehicle_models,
  public.maintenance_categories from anon, authenticated;
grant select on public.vehicle_types, public.vehicle_brands, public.vehicle_models,
  public.maintenance_categories to anon, authenticated;
-- Categorias personalizadas (seção 9.3): o usuário cria e edita as suas.
grant insert (name, description, vehicle_type_id), update (name, description, is_active), delete
  on public.maintenance_categories to authenticated;

create policy "catálogo do sistema e itens próprios" on public.vehicle_types
  for select to anon, authenticated
  using (is_system or user_id = (select auth.uid()));
create policy "catálogo do sistema e itens próprios" on public.vehicle_brands
  for select to anon, authenticated
  using (is_system or user_id = (select auth.uid()));
create policy "catálogo do sistema e itens próprios" on public.vehicle_models
  for select to anon, authenticated
  using (is_system or user_id = (select auth.uid()));
create policy "categorias do sistema e próprias" on public.maintenance_categories
  for select to anon, authenticated
  using (is_system or user_id = (select auth.uid()));

-- Inserção de categoria personalizada: o banco preenche dono e is_system.
create or replace function public.prepare_custom_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Escrita do sistema (seed/migrations) não passa por esta regra.
  if (select auth.role()) is distinct from 'authenticated' then
    return new;
  end if;
  new.is_system := false;
  new.user_id := (select auth.uid());
  return new;
end;
$$;
create trigger maintenance_categories_custom
  before insert on public.maintenance_categories
  for each row execute function public.prepare_custom_category();

create policy "cria categoria própria" on public.maintenance_categories
  for insert to authenticated
  with check (not is_system and user_id = (select auth.uid()));
create policy "edita categoria própria" on public.maintenance_categories
  for update to authenticated
  using (not is_system and user_id = (select auth.uid()))
  with check (not is_system and user_id = (select auth.uid()));
create policy "exclui categoria própria" on public.maintenance_categories
  for delete to authenticated
  using (not is_system and user_id = (select auth.uid()));
