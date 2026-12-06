-- 0009: Etapa 4 (Garagem).
-- 1) A foto do veículo só pode apontar para a pasta do próprio veículo.
-- 2) delete_vehicle: exclui o veículo (cascata no banco) e devolve os
--    caminhos dos arquivos para o app apagar no Storage (o Supabase não
--    permite apagar storage.objects por SQL).

alter table public.vehicles
  add constraint vehicles_photo_path_chk check (
    photo_path is null
    or (photo_path like user_id::text || '/' || id::text || '/%' and lower(photo_path) like '%.jpg')
  );

create or replace function public.delete_vehicle(p_vehicle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.require_user();
  v_vehicle public.vehicles;
  v_attachments text[];
begin
  v_vehicle := public.lock_user_vehicle(p_vehicle_id, v_user);

  select coalesce(array_agg(a.file_path order by a.file_path), '{}')
    into v_attachments
    from public.maintenance_attachments a
    join public.maintenance_records m on m.id = a.maintenance_id and m.user_id = a.user_id
   where m.vehicle_id = v_vehicle.id and m.user_id = v_user;

  -- Manutenções, leituras, correções, itens, anexos, OCR e lembretes saem em cascata.
  delete from public.vehicles where id = v_vehicle.id and user_id = v_user;

  return jsonb_build_object(
    'vehicle_photos', case when v_vehicle.photo_path is null then '[]'::jsonb else jsonb_build_array(v_vehicle.photo_path) end,
    'maintenance_attachments', to_jsonb(v_attachments)
  );
end;
$$;

revoke all on function public.delete_vehicle(uuid) from public, anon, authenticated;
grant execute on function public.delete_vehicle(uuid) to authenticated;
