-- 0006: RLS das tabelas de manutenção/hodômetro e Storage privado.
-- Gravação de manutenção e de leituras só pelas RPCs (0007).

alter table public.maintenance_records enable row level security;
alter table public.odometer_readings enable row level security;
alter table public.odometer_corrections enable row level security;
alter table public.maintenance_items enable row level security;
alter table public.maintenance_attachments enable row level security;
alter table public.maintenance_ocr_results enable row level security;
alter table public.maintenance_reminders enable row level security;

revoke all on public.maintenance_records, public.odometer_readings, public.odometer_corrections,
  public.maintenance_items, public.maintenance_attachments, public.maintenance_ocr_results,
  public.maintenance_reminders from anon, authenticated;

-- Manutenções: leitura, exclusão e edição dos campos descritivos.
-- Data e km só pela RPC update_maintenance; criação só por create_maintenance.
grant select, delete on public.maintenance_records to authenticated;
grant update (
  maintenance_category_id, custom_type, item_name, item_brand, item_model, amount, workshop_name,
  warranty_type, warranty_days, warranty_months, warranty_odometer, warranty_expiration_date,
  notes, ocr_processed, ocr_reviewed
) on public.maintenance_records to authenticated;

create policy "lê as próprias manutenções" on public.maintenance_records
  for select to authenticated using (user_id = (select auth.uid()));
create policy "edita as próprias manutenções" on public.maintenance_records
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "exclui as próprias manutenções" on public.maintenance_records
  for delete to authenticated using (user_id = (select auth.uid()));

-- Leituras e correções: somente leitura pelo app.
grant select on public.odometer_readings, public.odometer_corrections to authenticated;
create policy "lê as próprias leituras" on public.odometer_readings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "lê as próprias correções" on public.odometer_corrections
  for select to authenticated using (user_id = (select auth.uid()));

-- Itens, anexos, OCR e lembretes: CRUD do próprio dono. As FKs compostas
-- (id, user_id) impedem ligar registros de usuários diferentes.
grant select, insert, update, delete on public.maintenance_items to authenticated;
create policy "itens próprios" on public.maintenance_items
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, delete on public.maintenance_attachments to authenticated;
create policy "lê os próprios anexos" on public.maintenance_attachments
  for select to authenticated using (user_id = (select auth.uid()));
create policy "registra os próprios anexos" on public.maintenance_attachments
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "exclui os próprios anexos" on public.maintenance_attachments
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, delete on public.maintenance_ocr_results to authenticated;
grant update (reviewed_by_user) on public.maintenance_ocr_results to authenticated;
create policy "OCR próprio" on public.maintenance_ocr_results
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, delete on public.maintenance_reminders to authenticated;
grant update (
  maintenance_category_id, description, target_date, target_odometer, status, notes,
  completed_at, notification_enabled
) on public.maintenance_reminders to authenticated;
create policy "lembretes próprios" on public.maintenance_reminders
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Storage privado. Caminho obrigatório: {user_id}/...
-- Limite de 400 KB e só JPEG (o app comprime antes de enviar).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('vehicle-photos', 'vehicle-photos', false, 409600, array['image/jpeg']),
  ('maintenance-attachments', 'maintenance-attachments', false, 409600, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "arquivos próprios: leitura" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('vehicle-photos', 'maintenance-attachments')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "arquivos próprios: envio" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('vehicle-photos', 'maintenance-attachments')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and lower(storage.extension(name)) in ('jpg', 'jpeg')
  );
create policy "arquivos próprios: substituição" on storage.objects
  for update to authenticated
  using (
    bucket_id in ('vehicle-photos', 'maintenance-attachments')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('vehicle-photos', 'maintenance-attachments')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "arquivos próprios: exclusão" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('vehicle-photos', 'maintenance-attachments')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
