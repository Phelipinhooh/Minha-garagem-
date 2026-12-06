-- 0005: manutenções, hodômetro, itens, anexos, resultados de OCR e lembretes.
--
-- Regra central do hodômetro (seção 10.6 + D1 + D5):
--   Todas as leituras de um veículo, ordenadas por data, têm quilometragem
--   ESTRITAMENTE crescente: se data_a < data_b então km_a < km_b, e não há
--   duas leituras com o mesmo km. Garantido pelo gatilho
--   odometer_readings_order (defesa em profundidade) e pelas RPCs (0007).

create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  vehicle_id uuid not null,
  maintenance_category_id uuid not null references public.maintenance_categories (id) on delete restrict,
  custom_type text check (custom_type is null or length(btrim(custom_type)) between 1 and 80),
  item_name text not null check (length(btrim(item_name)) between 1 and 120),
  item_brand text check (item_brand is null or length(item_brand) <= 80),
  item_model text check (item_model is null or length(item_model) <= 80),
  maintenance_date date not null,
  odometer integer not null check (odometer >= 0),
  amount numeric(10, 2) check (amount is null or amount >= 0),
  workshop_name text check (workshop_name is null or length(workshop_name) <= 120),
  warranty_type text check (warranty_type is null or warranty_type in ('none', 'days', 'months', 'odometer', 'date')),
  warranty_days integer check (warranty_days is null or warranty_days between 1 and 3650),
  warranty_months integer check (warranty_months is null or warranty_months between 1 and 120),
  warranty_odometer integer check (warranty_odometer is null or warranty_odometer > 0),
  warranty_expiration_date date,
  notes text check (notes is null or length(notes) <= 2000),
  ocr_processed boolean not null default false,
  ocr_reviewed boolean not null default false,
  -- D1: manutenção com data anterior à leitura de cadastro do veículo.
  is_retroactive boolean not null default false,
  -- Idempotência: repetir a mesma requisição não duplica o registro.
  client_request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint maintenance_records_id_user_uq unique (id, user_id),
  constraint maintenance_records_request_uq unique (user_id, client_request_id),
  constraint maintenance_records_vehicle_fk foreign key (vehicle_id, user_id)
    references public.vehicles (id, user_id) on delete cascade,
  constraint maintenance_records_warranty_chk check (
    warranty_expiration_date is null or warranty_expiration_date >= maintenance_date
  )
);
create index maintenance_records_vehicle_idx on public.maintenance_records (vehicle_id, maintenance_date desc);
create index maintenance_records_user_idx on public.maintenance_records (user_id);
create index maintenance_records_category_idx on public.maintenance_records (maintenance_category_id);

create trigger maintenance_records_updated_at before update on public.maintenance_records
  for each row execute function public.set_updated_at();

-- Categoria precisa ser do sistema ou do próprio usuário, e aplicável ao tipo do veículo.
create or replace function public.check_category_access()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Veículo de outro usuário (invisível pela RLS) ou inexistente.
  if not exists (select 1 from public.vehicles v where v.id = new.vehicle_id and v.user_id = new.user_id) then
    perform public.raise_business_error('vehicle_not_found', 'Veículo não encontrado.');
  end if;
  if not exists (
    select 1
    from public.maintenance_categories c
    join public.vehicles v on v.id = new.vehicle_id
    where c.id = new.maintenance_category_id
      and c.is_active
      and (c.is_system or c.user_id = new.user_id)
      and (c.vehicle_type_id is null or c.vehicle_type_id = v.vehicle_type_id)
  ) then
    perform public.raise_business_error('invalid_category', 'Tipo de manutenção inválido para este veículo.');
  end if;
  return new;
end;
$$;

create trigger maintenance_records_category
  before insert or update of maintenance_category_id, vehicle_id on public.maintenance_records
  for each row execute function public.check_category_access();

-- Leituras do hodômetro (histórico completo).
create table public.odometer_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  vehicle_id uuid not null,
  maintenance_id uuid,
  odometer_value integer not null check (odometer_value >= 0),
  -- DATE (não TIMESTAMPTZ): a manutenção é registrada por dia; a ordem
  -- dentro do mesmo dia é dada pelo próprio km (ver docs/DATABASE.md).
  reading_date date not null,
  source_type text not null check (source_type in (
    'vehicle_registration', 'maintenance', 'retroactive_maintenance', 'manual_update', 'odometer_ocr'
  )),
  created_at timestamptz not null default now(),
  constraint odometer_readings_vehicle_fk foreign key (vehicle_id, user_id)
    references public.vehicles (id, user_id) on delete cascade,
  -- Excluir a manutenção NÃO apaga a leitura nem reduz o hodômetro.
  constraint odometer_readings_maintenance_fk foreign key (maintenance_id, user_id)
    references public.maintenance_records (id, user_id) on delete set null (maintenance_id),
  constraint odometer_readings_value_uq unique (vehicle_id, odometer_value)
);
create index odometer_readings_vehicle_date_idx on public.odometer_readings (vehicle_id, reading_date, odometer_value);
create unique index odometer_readings_maintenance_uq on public.odometer_readings (maintenance_id)
  where maintenance_id is not null;
create unique index odometer_readings_registration_uq on public.odometer_readings (vehicle_id)
  where source_type = 'vehicle_registration';

-- Defesa em profundidade: nenhuma gravação pode quebrar a ordem estrita.
create or replace function public.check_odometer_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  conflict record;
begin
  -- Serializa gravações concorrentes no mesmo veículo.
  perform 1 from public.vehicles where id = new.vehicle_id for update;

  select r.odometer_value, r.reading_date into conflict
  from public.odometer_readings r
  where r.vehicle_id = new.vehicle_id
    and r.id <> new.id
    and (
      r.odometer_value = new.odometer_value
      or (r.reading_date < new.reading_date and r.odometer_value > new.odometer_value)
      or (r.reading_date > new.reading_date and r.odometer_value < new.odometer_value)
    )
  limit 1;

  if found then
    perform public.raise_business_error(
      'odometer_out_of_order',
      format(
        'Quilometragem inválida: %s km em %s conflita com a leitura de %s km em %s.',
        public.format_km(new.odometer_value), to_char(new.reading_date, 'DD/MM/YYYY'),
        public.format_km(conflict.odometer_value), to_char(conflict.reading_date, 'DD/MM/YYYY')
      )
    );
  end if;
  return new;
end;
$$;

create trigger odometer_readings_order
  before insert or update of odometer_value, reading_date, vehicle_id on public.odometer_readings
  for each row execute function public.check_odometer_order();

-- D5: auditoria das correções de leitura (única via de redução).
create table public.odometer_corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  vehicle_id uuid not null,
  reading_id uuid not null references public.odometer_readings (id) on delete cascade,
  old_value integer not null,
  new_value integer not null check (new_value >= 0),
  reading_date date not null,
  reason text not null check (length(btrim(reason)) between 5 and 500),
  created_at timestamptz not null default now(),
  constraint odometer_corrections_vehicle_fk foreign key (vehicle_id, user_id)
    references public.vehicles (id, user_id) on delete cascade
);
create index odometer_corrections_vehicle_idx on public.odometer_corrections (vehicle_id, created_at desc);

-- Itens de uma mesma nota (só quando há mais de um).
create table public.maintenance_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  maintenance_id uuid not null,
  item_name text not null check (length(btrim(item_name)) between 1 and 120),
  item_brand text check (item_brand is null or length(item_brand) <= 80),
  item_model text check (item_model is null or length(item_model) <= 80),
  quantity numeric(10, 3) check (quantity is null or quantity > 0),
  unit_amount numeric(10, 2) check (unit_amount is null or unit_amount >= 0),
  total_amount numeric(10, 2) check (total_amount is null or total_amount >= 0),
  created_at timestamptz not null default now(),
  constraint maintenance_items_maintenance_fk foreign key (maintenance_id, user_id)
    references public.maintenance_records (id, user_id) on delete cascade
);
create index maintenance_items_maintenance_idx on public.maintenance_items (maintenance_id);

-- Anexos: no máximo 1 foto de nota e 1 do hodômetro por manutenção.
create table public.maintenance_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  maintenance_id uuid not null,
  file_path text not null,
  file_name text not null check (length(file_name) between 1 and 120),
  mime_type text not null check (mime_type = 'image/jpeg'),
  -- Fotos comprimidas no aparelho (~300 KB); teto de 400 KB igual ao do bucket.
  file_size bigint not null check (file_size between 1 and 409600),
  document_type text not null check (document_type in ('invoice', 'odometer')),
  created_at timestamptz not null default now(),
  constraint maintenance_attachments_id_user_uq unique (id, user_id),
  constraint maintenance_attachments_type_uq unique (maintenance_id, document_type),
  constraint maintenance_attachments_path_uq unique (file_path),
  constraint maintenance_attachments_maintenance_fk foreign key (maintenance_id, user_id)
    references public.maintenance_records (id, user_id) on delete cascade,
  -- Caminho no bucket: {user_id}/{maintenance_id}/{arquivo}.jpg
  constraint maintenance_attachments_path_chk check (
    file_path = user_id::text || '/' || maintenance_id::text || '/' || file_name
    and file_name ~ '^[A-Za-z0-9_-]{1,100}\.jpe?g$'
  )
);

-- Resultado do OCR no aparelho: só os campos sugeridos, sem texto bruto da nota.
create table public.maintenance_ocr_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  maintenance_id uuid not null,
  attachment_id uuid,
  provider text not null check (provider in ('mlkit-on-device', 'tesseractjs-on-device')),
  extracted_data jsonb not null check (
    jsonb_typeof(extracted_data) = 'object'
    and not (extracted_data ?| array['rawText', 'raw_text', 'text', 'lines'])
    and octet_length(extracted_data::text) <= 8192
  ),
  confidence_data jsonb check (confidence_data is null or jsonb_typeof(confidence_data) = 'object'),
  reviewed_by_user boolean not null default false,
  processed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint maintenance_ocr_results_maintenance_fk foreign key (maintenance_id, user_id)
    references public.maintenance_records (id, user_id) on delete cascade,
  constraint maintenance_ocr_results_attachment_fk foreign key (attachment_id, user_id)
    references public.maintenance_attachments (id, user_id) on delete set null (attachment_id)
);
create index maintenance_ocr_results_maintenance_idx on public.maintenance_ocr_results (maintenance_id);

-- Lembretes simples definidos pelo usuário.
create table public.maintenance_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  vehicle_id uuid not null,
  maintenance_category_id uuid not null references public.maintenance_categories (id) on delete restrict,
  description text not null check (length(btrim(description)) between 1 and 120),
  target_date date,
  target_odometer integer check (target_odometer is null or target_odometer > 0),
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  notes text check (notes is null or length(notes) <= 1000),
  completed_at timestamptz,
  notification_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint maintenance_reminders_vehicle_fk foreign key (vehicle_id, user_id)
    references public.vehicles (id, user_id) on delete cascade,
  constraint maintenance_reminders_target_chk check (target_date is not null or target_odometer is not null),
  constraint maintenance_reminders_completed_chk check ((status = 'completed') = (completed_at is not null))
);
create index maintenance_reminders_vehicle_idx on public.maintenance_reminders (vehicle_id, status);
create index maintenance_reminders_user_idx on public.maintenance_reminders (user_id, status);

create trigger maintenance_reminders_updated_at before update on public.maintenance_reminders
  for each row execute function public.set_updated_at();
create trigger maintenance_reminders_category
  before insert or update of maintenance_category_id, vehicle_id on public.maintenance_reminders
  for each row execute function public.check_category_access();
