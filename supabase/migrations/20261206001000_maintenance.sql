-- 0010: Etapa 5 (Manutenções).
-- 1) Categoria "Outros" (do sistema) exige a descrição do tipo (seção 9.3).
-- 2) replace_maintenance_attachment: registra (ou troca) a foto da nota de
--    forma atômica e devolve o caminho anterior para o app apagar no Storage.
-- 3) delete_maintenance: exclui a manutenção (itens, anexos e OCR em cascata),
--    sem reduzir o hodômetro (a leitura fica, sem vínculo), e devolve os
--    caminhos dos arquivos para o app apagar no Storage.

-- ---------------------------------------------------------------------------
-- 1) "Outros" exige descrição.
-- ---------------------------------------------------------------------------
create or replace function public.check_custom_type()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.maintenance_categories c
    where c.id = new.maintenance_category_id and c.is_system and c.name = 'Outros'
  ) and (new.custom_type is null or length(btrim(new.custom_type)) = 0) then
    perform public.raise_business_error('custom_type_required', 'Descreva o tipo de manutenção ao escolher "Outros".');
  end if;
  return new;
end;
$$;

create trigger maintenance_records_custom_type
  before insert or update of maintenance_category_id, custom_type on public.maintenance_records
  for each row execute function public.check_custom_type();

-- ---------------------------------------------------------------------------
-- 2) Anexo da manutenção (nota fiscal ou hodômetro), um de cada por registro.
--    O arquivo já foi enviado pelo app para {uid}/{maintenance_id}/{file_name}.
-- ---------------------------------------------------------------------------
create or replace function public.replace_maintenance_attachment(
  p_maintenance_id uuid,
  p_document_type text,
  p_file_name text,
  p_file_size bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  m public.maintenance_records;
  previous public.maintenance_attachments;
  new_id uuid;
begin
  select * into m from public.maintenance_records where id = p_maintenance_id and user_id = uid;
  if not found then
    perform public.raise_business_error('maintenance_not_found', 'Manutenção não encontrada.');
  end if;
  perform public.lock_user_vehicle(m.vehicle_id, uid);

  select * into previous from public.maintenance_attachments
  where maintenance_id = m.id and document_type = p_document_type;
  if found then
    delete from public.maintenance_attachments where id = previous.id;
  end if;

  insert into public.maintenance_attachments (
    user_id, maintenance_id, file_path, file_name, mime_type, file_size, document_type
  ) values (
    uid, m.id, uid::text || '/' || m.id::text || '/' || p_file_name, p_file_name, 'image/jpeg',
    p_file_size, p_document_type
  )
  returning id into new_id;

  return jsonb_build_object(
    'attachment_id', new_id,
    'file_path', uid::text || '/' || m.id::text || '/' || p_file_name,
    'previous_path', previous.file_path
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Exclusão de manutenção (seção 11.5): o hodômetro nunca é reduzido.
-- ---------------------------------------------------------------------------
create or replace function public.delete_maintenance(p_maintenance_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  m public.maintenance_records;
  v public.vehicles;
  paths text[];
begin
  select * into m from public.maintenance_records where id = p_maintenance_id and user_id = uid;
  if not found then
    perform public.raise_business_error('maintenance_not_found', 'Manutenção não encontrada.');
  end if;
  v := public.lock_user_vehicle(m.vehicle_id, uid);

  select coalesce(array_agg(a.file_path order by a.file_path), '{}') into paths
  from public.maintenance_attachments a
  where a.maintenance_id = m.id and a.user_id = uid;

  -- Itens, anexos e OCR saem em cascata; a leitura do hodômetro fica
  -- (maintenance_id vira NULL) e current_odometer não muda.
  delete from public.maintenance_records where id = m.id and user_id = uid;

  return jsonb_build_object(
    'maintenance_attachments', to_jsonb(paths),
    'current_odometer', v.current_odometer
  );
end;
$$;

revoke all on function
  public.replace_maintenance_attachment(uuid, text, text, bigint),
  public.delete_maintenance(uuid)
from public, anon, authenticated;

grant execute on function
  public.replace_maintenance_attachment(uuid, text, text, bigint),
  public.delete_maintenance(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Limites na edição/correção de uma leitura existente.
--    No cadastro (sem leitura excluída), vale "maior que tudo até a data".
--    Na edição/correção, as leituras do MESMO dia limitam conforme a ordem em
--    que foram registradas (created_at; empate pelo km original): só as
--    anteriores dão o limite inferior e só as posteriores, o superior.
--    Antes, todas as do dia contavam como anteriores, e editar o km de uma
--    manutenção feita no mesmo dia de outra mais recente era recusado.
-- ---------------------------------------------------------------------------
create or replace function public.odometer_bounds(
  p_vehicle_id uuid, p_date date, p_exclude_reading_id uuid default null,
  out lower_value integer, out upper_value integer
)
language sql
stable
set search_path = ''
as $$
  with x as (
    select r.created_at, r.odometer_value from public.odometer_readings r where r.id = p_exclude_reading_id
  ),
  others as (
    select r.*,
      -- A leitura r veio antes da que está sendo editada (no mesmo dia)?
      (select (r.created_at, r.odometer_value) < (x.created_at, x.odometer_value) from x) as before_excluded
    from public.odometer_readings r
    where r.vehicle_id = p_vehicle_id and r.id is distinct from p_exclude_reading_id
  )
  select
    (select max(o.odometer_value) from others o
      where o.reading_date < p_date
         or (o.reading_date = p_date and coalesce(o.before_excluded, true))),
    (select min(o.odometer_value) from others o
      where o.reading_date > p_date
         or (o.reading_date = p_date and not coalesce(o.before_excluded, true)));
$$;
revoke all on function public.odometer_bounds(uuid, date, uuid) from public, anon, authenticated;
