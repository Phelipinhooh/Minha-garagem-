-- 0007: RPCs transacionais (seções 10.6, 11.4, 14.2 + D1 + D5).
--
-- Todas: SECURITY DEFINER, search_path vazio, usuário vindo do JWT
-- (auth.uid()), posse validada, veículo bloqueado com FOR UPDATE para
-- serializar gravações concorrentes. Qualquer falha desfaz tudo.
--
-- Erros de regra: SQLSTATE P0001, mensagem em português e código no HINT.

-- Limites aceitos para uma leitura na data informada, ignorando uma leitura
-- (usada na edição/correção). lower: maior km em data <= d; upper: menor km em data > d.
create or replace function public.odometer_bounds(
  p_vehicle_id uuid, p_date date, p_exclude_reading_id uuid default null,
  out lower_value integer, out upper_value integer
)
language sql
stable
set search_path = ''
as $$
  select
    (select max(r.odometer_value) from public.odometer_readings r
      where r.vehicle_id = p_vehicle_id and r.reading_date <= p_date
        and r.id is distinct from p_exclude_reading_id),
    (select min(r.odometer_value) from public.odometer_readings r
      where r.vehicle_id = p_vehicle_id and r.reading_date > p_date
        and r.id is distinct from p_exclude_reading_id);
$$;
revoke all on function public.odometer_bounds(uuid, date, uuid) from public, anon, authenticated;

-- Valida km contra os limites e lança a mensagem adequada ao caso.
create or replace function public.assert_odometer_in_bounds(
  p_value integer, p_lower integer, p_upper integer, p_is_retroactive boolean
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_value is null or p_value < 0 then
    perform public.raise_business_error('invalid_odometer', 'Informe a quilometragem do hodômetro (número inteiro, não negativo).');
  end if;

  if p_is_retroactive then
    if (p_upper is not null and p_value >= p_upper) or (p_lower is not null and p_value <= p_lower) then
      perform public.raise_business_error(
        'odometer_retroactive_out_of_range',
        case when p_lower is null then
          format('Quilometragem inválida para uma manutenção anterior ao cadastro do veículo. Informe um valor menor que %s km.',
            public.format_km(p_upper))
        else
          format('Quilometragem inválida para uma manutenção anterior ao cadastro do veículo. Informe um valor maior que %s km e menor que %s km.',
            public.format_km(p_lower), public.format_km(p_upper))
        end
      );
    end if;
    return;
  end if;

  if p_upper is null then
    if p_lower is not null and p_value <= p_lower then
      perform public.raise_business_error(
        'odometer_not_increasing',
        format('Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: %s km.',
          public.format_km(p_lower))
      );
    end if;
  elsif (p_lower is not null and p_value <= p_lower) or p_value >= p_upper then
    perform public.raise_business_error(
      'odometer_out_of_sequence',
      case when p_lower is null then
        format('Quilometragem inválida para a data informada. Informe um valor menor que %s km.', public.format_km(p_upper))
      else
        format('Quilometragem inválida para a data informada. Informe um valor maior que %s km e menor que %s km.',
          public.format_km(p_lower), public.format_km(p_upper))
      end
    );
  end if;
end;
$$;
revoke all on function public.assert_odometer_in_bounds(integer, integer, integer, boolean) from public, anon, authenticated;

create or replace function public.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    perform public.raise_business_error('not_authenticated', 'Sessão expirada. Entre novamente.');
  end if;
  return uid;
end;
$$;
revoke all on function public.require_user() from public, anon, authenticated;

-- Bloqueia o veículo do usuário (FOR UPDATE) ou falha.
create or replace function public.lock_user_vehicle(p_vehicle_id uuid, p_user_id uuid)
returns public.vehicles
language plpgsql
set search_path = ''
as $$
declare
  v public.vehicles;
begin
  select * into v from public.vehicles
  where id = p_vehicle_id and user_id = p_user_id
  for update;
  if not found then
    perform public.raise_business_error('vehicle_not_found', 'Veículo não encontrado.');
  end if;
  return v;
end;
$$;
revoke all on function public.lock_user_vehicle(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_vehicle: veículo + leitura de cadastro, na mesma transação.
-- ---------------------------------------------------------------------------
create or replace function public.create_vehicle(
  p_vehicle_type_id uuid,
  p_manufacture_year integer,
  p_current_odometer integer,
  p_brand_id uuid default null,
  p_model_id uuid default null,
  p_custom_brand text default null,
  p_custom_model text default null,
  p_other_type_description text default null,
  p_model_year integer default null,
  p_engine_description text default null,
  p_license_plate text default null,
  p_usage_type text default null,
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  existing uuid;
  new_id uuid;
begin
  if p_client_request_id is not null then
    select id into existing from public.vehicles
    where user_id = uid and client_request_id = p_client_request_id;
    if found then
      return existing; -- repetição da mesma requisição
    end if;
  end if;

  if p_current_odometer is null or p_current_odometer < 0 then
    perform public.raise_business_error('invalid_odometer', 'Informe a quilometragem atual (número inteiro, não negativo).');
  end if;

  insert into public.vehicles (
    user_id, vehicle_type_id, other_type_description, brand_id, model_id, custom_brand, custom_model,
    manufacture_year, model_year, engine_description, license_plate, current_odometer, usage_type,
    client_request_id
  ) values (
    uid, p_vehicle_type_id, nullif(btrim(p_other_type_description), ''), p_brand_id, p_model_id,
    nullif(btrim(p_custom_brand), ''), nullif(btrim(p_custom_model), ''),
    p_manufacture_year, p_model_year, nullif(btrim(p_engine_description), ''),
    nullif(btrim(p_license_plate), ''), p_current_odometer, p_usage_type, p_client_request_id
  )
  returning id into new_id;

  insert into public.odometer_readings (user_id, vehicle_id, odometer_value, reading_date, source_type)
  values (uid, new_id, p_current_odometer, public.app_today(), 'vehicle_registration');

  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- create_maintenance: manutenção + leitura + hodômetro, atômico e idempotente.
-- ---------------------------------------------------------------------------
create or replace function public.create_maintenance(
  p_vehicle_id uuid,
  p_client_request_id uuid,
  p_maintenance_category_id uuid,
  p_item_name text,
  p_maintenance_date date,
  p_odometer integer,
  p_custom_type text default null,
  p_item_brand text default null,
  p_item_model text default null,
  p_amount numeric default null,
  p_workshop_name text default null,
  p_warranty_type text default null,
  p_warranty_days integer default null,
  p_warranty_months integer default null,
  p_warranty_odometer integer default null,
  p_warranty_expiration_date date default null,
  p_notes text default null,
  p_ocr_processed boolean default false,
  p_ocr_reviewed boolean default false,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  v public.vehicles;
  existing public.maintenance_records;
  registration_date date;
  retro boolean;
  bounds record;
  new_id uuid;
  new_current integer;
begin
  if p_client_request_id is null then
    perform public.raise_business_error('missing_request_id', 'Requisição sem identificador.');
  end if;

  -- 1. Bloqueia o veículo (serializa manutenções concorrentes).
  v := public.lock_user_vehicle(p_vehicle_id, uid);

  -- 2. Idempotência: mesma requisição devolve o mesmo resultado.
  select * into existing from public.maintenance_records
  where user_id = uid and client_request_id = p_client_request_id;
  if found then
    if existing.vehicle_id <> p_vehicle_id then
      perform public.raise_business_error('request_conflict', 'Identificador de requisição já usado em outro veículo.');
    end if;
    return jsonb_build_object(
      'maintenance_id', existing.id,
      'is_retroactive', existing.is_retroactive,
      'current_odometer', v.current_odometer,
      'replayed', true
    );
  end if;

  -- 3. Data: obrigatória e não futura.
  if p_maintenance_date is null then
    perform public.raise_business_error('invalid_date', 'Informe a data da manutenção.');
  end if;
  if p_maintenance_date > public.app_today() then
    perform public.raise_business_error('future_date', 'A data da manutenção não pode ser no futuro.');
  end if;

  -- 4. Normal x retroativa (D1) e validação do km para a data.
  select reading_date into registration_date from public.odometer_readings
  where vehicle_id = v.id and source_type = 'vehicle_registration';
  retro := registration_date is not null and p_maintenance_date < registration_date;
  bounds := public.odometer_bounds(v.id, p_maintenance_date);
  perform public.assert_odometer_in_bounds(p_odometer, bounds.lower_value, bounds.upper_value, retro);

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 30 then
    perform public.raise_business_error('invalid_items', 'Lista de itens inválida.');
  end if;

  -- 5. Grava manutenção, itens e leitura.
  insert into public.maintenance_records (
    user_id, vehicle_id, maintenance_category_id, custom_type, item_name, item_brand, item_model,
    maintenance_date, odometer, amount, workshop_name, warranty_type, warranty_days, warranty_months,
    warranty_odometer, warranty_expiration_date, notes, ocr_processed, ocr_reviewed, is_retroactive,
    client_request_id
  ) values (
    uid, v.id, p_maintenance_category_id, nullif(btrim(p_custom_type), ''), btrim(p_item_name),
    nullif(btrim(p_item_brand), ''), nullif(btrim(p_item_model), ''), p_maintenance_date, p_odometer,
    p_amount, nullif(btrim(p_workshop_name), ''), p_warranty_type, p_warranty_days, p_warranty_months,
    p_warranty_odometer, p_warranty_expiration_date, nullif(btrim(p_notes), ''),
    coalesce(p_ocr_processed, false), coalesce(p_ocr_reviewed, false), retro, p_client_request_id
  )
  returning id into new_id;

  insert into public.maintenance_items (
    user_id, maintenance_id, item_name, item_brand, item_model, quantity, unit_amount, total_amount
  )
  select uid, new_id, btrim(i ->> 'item_name'), nullif(btrim(i ->> 'item_brand'), ''),
    nullif(btrim(i ->> 'item_model'), ''), (i ->> 'quantity')::numeric,
    (i ->> 'unit_amount')::numeric, (i ->> 'total_amount')::numeric
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as i;

  insert into public.odometer_readings (user_id, vehicle_id, maintenance_id, odometer_value, reading_date, source_type)
  values (uid, v.id, new_id, p_odometer, p_maintenance_date,
    case when retro then 'retroactive_maintenance' else 'maintenance' end);

  -- 6. Hodômetro atual: só cresce (retroativa nunca o altera).
  new_current := greatest(v.current_odometer, p_odometer);
  if new_current <> v.current_odometer then
    update public.vehicles set current_odometer = new_current where id = v.id;
  end if;

  return jsonb_build_object(
    'maintenance_id', new_id,
    'is_retroactive', retro,
    'current_odometer', new_current,
    'replayed', false
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- update_odometer: atualização manual (ou sugerida por OCR do hodômetro), hoje.
-- ---------------------------------------------------------------------------
create or replace function public.update_odometer(
  p_vehicle_id uuid,
  p_odometer integer,
  p_source_type text default 'manual_update'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  v public.vehicles;
  latest integer;
begin
  if p_source_type not in ('manual_update', 'odometer_ocr') then
    perform public.raise_business_error('invalid_source', 'Origem de leitura inválida.');
  end if;
  v := public.lock_user_vehicle(p_vehicle_id, uid);

  select max(odometer_value) into latest from public.odometer_readings where vehicle_id = v.id;
  perform public.assert_odometer_in_bounds(p_odometer, latest, null, false);

  insert into public.odometer_readings (user_id, vehicle_id, odometer_value, reading_date, source_type)
  values (uid, v.id, p_odometer, public.app_today(), p_source_type);
  update public.vehicles set current_odometer = p_odometer where id = v.id;
  return p_odometer;
end;
$$;

-- ---------------------------------------------------------------------------
-- update_maintenance: altera data e/ou km de uma manutenção (seção 11.4).
-- O novo km precisa caber entre as leituras vizinhas e nunca reduz o
-- hodômetro atual. Os demais campos são editados direto na tabela (RLS).
-- ---------------------------------------------------------------------------
create or replace function public.update_maintenance(
  p_maintenance_id uuid,
  p_maintenance_date date,
  p_odometer integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  m public.maintenance_records;
  v public.vehicles;
  reading public.odometer_readings;
  registration_date date;
  retro boolean;
  bounds record;
  new_current integer;
begin
  select * into m from public.maintenance_records where id = p_maintenance_id and user_id = uid;
  if not found then
    perform public.raise_business_error('maintenance_not_found', 'Manutenção não encontrada.');
  end if;
  v := public.lock_user_vehicle(m.vehicle_id, uid);

  if p_maintenance_date is null or p_maintenance_date > public.app_today() then
    perform public.raise_business_error('future_date', 'A data da manutenção não pode ser no futuro.');
  end if;

  select * into reading from public.odometer_readings where maintenance_id = m.id;
  select reading_date into registration_date from public.odometer_readings
  where vehicle_id = v.id and source_type = 'vehicle_registration';
  retro := registration_date is not null and p_maintenance_date < registration_date;

  bounds := public.odometer_bounds(v.id, p_maintenance_date, reading.id);
  perform public.assert_odometer_in_bounds(p_odometer, bounds.lower_value, bounds.upper_value, retro);

  -- Edição comum não pode reduzir o hodômetro atual (use a correção auditada).
  if reading.odometer_value = v.current_odometer and p_odometer < v.current_odometer then
    perform public.raise_business_error(
      'odometer_would_decrease',
      format('Esta alteração reduziria o hodômetro atual do veículo (%s km). Para corrigir um erro de digitação, use a correção de leitura.',
        public.format_km(v.current_odometer))
    );
  end if;

  update public.maintenance_records
  set maintenance_date = p_maintenance_date, odometer = p_odometer, is_retroactive = retro
  where id = m.id;

  if reading.id is null then
    insert into public.odometer_readings (user_id, vehicle_id, maintenance_id, odometer_value, reading_date, source_type)
    values (uid, v.id, m.id, p_odometer, p_maintenance_date,
      case when retro then 'retroactive_maintenance' else 'maintenance' end);
  else
    update public.odometer_readings
    set odometer_value = p_odometer, reading_date = p_maintenance_date,
        source_type = case when retro then 'retroactive_maintenance' else 'maintenance' end
    where id = reading.id;
  end if;

  new_current := greatest(v.current_odometer, p_odometer);
  if new_current <> v.current_odometer then
    update public.vehicles set current_odometer = new_current where id = v.id;
  end if;

  return jsonb_build_object('maintenance_id', m.id, 'is_retroactive', retro, 'current_odometer', new_current);
end;
$$;

-- ---------------------------------------------------------------------------
-- correct_odometer_reading (D5): única via que pode reduzir o hodômetro.
-- Exige motivo, respeita a ordem das leituras vizinhas e grava auditoria.
-- ---------------------------------------------------------------------------
create or replace function public.correct_odometer_reading(
  p_reading_id uuid,
  p_new_value integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  reading public.odometer_readings;
  v public.vehicles;
  bounds record;
  new_current integer;
begin
  select * into reading from public.odometer_readings where id = p_reading_id and user_id = uid;
  if not found then
    perform public.raise_business_error('reading_not_found', 'Leitura do hodômetro não encontrada.');
  end if;
  v := public.lock_user_vehicle(reading.vehicle_id, uid);

  if p_reason is null or length(btrim(p_reason)) < 5 then
    perform public.raise_business_error('reason_required', 'Informe o motivo da correção (mínimo de 5 caracteres).');
  end if;
  if p_new_value is null or p_new_value < 0 then
    perform public.raise_business_error('invalid_odometer', 'Informe a quilometragem correta (número inteiro, não negativo).');
  end if;
  if p_new_value = reading.odometer_value then
    perform public.raise_business_error('no_change', 'O valor informado é igual ao atual.');
  end if;

  bounds := public.odometer_bounds(v.id, reading.reading_date, reading.id);
  if (bounds.lower_value is not null and p_new_value <= bounds.lower_value)
     or (bounds.upper_value is not null and p_new_value >= bounds.upper_value) then
    perform public.raise_business_error(
      'correction_out_of_sequence',
      format('A correção precisa manter a ordem das leituras: informe um valor%s%s.',
        case when bounds.lower_value is not null then ' maior que ' || public.format_km(bounds.lower_value) || ' km' else '' end,
        case when bounds.upper_value is not null then
          case when bounds.lower_value is not null then ' e' else '' end || ' menor que ' || public.format_km(bounds.upper_value) || ' km'
        else '' end)
    );
  end if;

  insert into public.odometer_corrections (user_id, vehicle_id, reading_id, old_value, new_value, reading_date, reason)
  values (uid, v.id, reading.id, reading.odometer_value, p_new_value, reading.reading_date, btrim(p_reason));

  update public.odometer_readings set odometer_value = p_new_value where id = reading.id;
  if reading.maintenance_id is not null then
    update public.maintenance_records set odometer = p_new_value where id = reading.maintenance_id;
  end if;

  select max(odometer_value) into new_current from public.odometer_readings where vehicle_id = v.id;
  update public.vehicles set current_odometer = new_current where id = v.id;

  return jsonb_build_object('reading_id', reading.id, 'current_odometer', new_current);
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_usage_stats: tamanho do banco e do Storage para o alerta de 70%.
-- Só service_role (script npm run usage:check). Nunca exposto ao app.
-- ---------------------------------------------------------------------------
create or replace function public.admin_usage_stats()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0),
    'storage_objects', (select count(*) from storage.objects)
  );
$$;

revoke all on function
  public.create_vehicle(uuid, integer, integer, uuid, uuid, text, text, text, integer, text, text, text, uuid),
  public.create_maintenance(uuid, uuid, uuid, text, date, integer, text, text, text, numeric, text, text, integer, integer, integer, date, text, boolean, boolean, jsonb),
  public.update_odometer(uuid, integer, text),
  public.update_maintenance(uuid, date, integer),
  public.correct_odometer_reading(uuid, integer, text),
  public.admin_usage_stats()
from public, anon, authenticated;

grant execute on function
  public.create_vehicle(uuid, integer, integer, uuid, uuid, text, text, text, integer, text, text, text, uuid),
  public.create_maintenance(uuid, uuid, uuid, text, date, integer, text, text, text, numeric, text, text, integer, integer, integer, date, text, boolean, boolean, jsonb),
  public.update_odometer(uuid, integer, text),
  public.update_maintenance(uuid, date, integer),
  public.correct_odometer_reading(uuid, integer, text)
to authenticated;

grant execute on function public.admin_usage_stats() to service_role;

-- Utilitários puros que o app pode chamar (sem dados).
grant execute on function public.normalize_plate(text), public.is_valid_plate(text) to anon, authenticated;
