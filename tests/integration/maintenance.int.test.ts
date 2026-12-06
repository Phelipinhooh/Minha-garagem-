/// <reference types="node" />
/**
 * Etapa 5 — Manutenções pelos serviços do app contra o Supabase LOCAL
 * (Docker): categorias, cadastro transacional, hodômetro, idempotência,
 * concorrência, nota fiscal privada, OCR revisado, edição e exclusão.
 * Só dados sintéticos.
 */
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

import { emptyMaintenanceForm, type MaintenanceInput } from '@/schemas/maintenance';
import { createAuthService } from '@/services/auth/authService';
import { createCatalogService } from '@/services/catalog/catalogService';
import { createAttachmentService } from '@/services/maintenance/attachmentService';
import { createCategoryService } from '@/services/maintenance/categoryService';
import { createMaintenanceService } from '@/services/maintenance/maintenanceService';
import { createVehicleService } from '@/services/vehicles/vehicleService';
import type { Database } from '@/types/database';

const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const stack = JSON.parse(raw.slice(raw.indexOf('{'))) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string };
const host = new URL(stack.API_URL).hostname;
if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`Só roda no Supabase local (recebido: ${host}).`);

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient<Database>(stack.API_URL, stack.SERVICE_ROLE_KEY, opts);
const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

/** JPEG mínimo válido (1x1). */
const JPEG = new Uint8Array(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
    'base64',
  ),
);
const image = () => ({ body: JPEG.slice().buffer, size: JPEG.byteLength });
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const uuid = () => globalThis.crypto.randomUUID();

async function user(label: string) {
  const client = createClient<Database>(stack.API_URL, stack.ANON_KEY, opts);
  await createAuthService(client).signUp({
    fullName: `Pessoa Fictícia ${label}`,
    email: `maint-${label}-${runId}@example.test`,
    password: `Senha-ficticia-${runId}`,
    acceptTerms: true,
    acceptPrivacy: true,
    acceptMarketing: false,
  });
  const { data } = await client.auth.getUser();
  return {
    id: data.user!.id,
    client,
    catalog: createCatalogService(client),
    vehicles: createVehicleService(client),
    categories: createCategoryService(client),
    maintenances: createMaintenanceService(client),
    attachments: createAttachmentService(client),
  };
}

async function objectExists(path: string) {
  const folder = path.split('/').slice(0, -1).join('/');
  const { data } = await admin.storage.from('maintenance-attachments').list(folder);
  return (data ?? []).some((o) => `${folder}/${o.name}` === path);
}

let a: Awaited<ReturnType<typeof user>>;
let b: Awaited<ReturnType<typeof user>>;
let motoTypeId: string;
let carTypeId: string;
let vehicleId: string;
let oilId: string;
let otherId: string;

const input = (patch: Partial<MaintenanceInput> = {}): MaintenanceInput => ({
  categoryId: oilId,
  customType: null,
  itemName: 'Óleo 10W40 fictício',
  itemBrand: null,
  itemModel: null,
  maintenanceDate: today(),
  odometer: 26000,
  amount: null,
  workshopName: null,
  warrantyType: null,
  warrantyDays: null,
  warrantyMonths: null,
  warrantyOdometer: null,
  warrantyExpirationDate: null,
  notes: null,
  items: [],
  ...patch,
});

const currentKm = async () => (await a.vehicles.get(vehicleId))!.currentOdometer;

beforeAll(async () => {
  a = await user('a');
  b = await user('b');
  const types = await a.catalog.types();
  motoTypeId = types.find((t) => t.code === 'motorcycle')!.id;
  carTypeId = types.find((t) => t.code === 'car')!.id;
  vehicleId = await a.vehicles.create(
    {
      vehicleTypeId: motoTypeId,
      otherTypeDescription: null,
      brandId: null,
      customBrand: 'Marca Fictícia',
      modelId: null,
      customModel: 'Modelo Fictício',
      manufactureYear: 2020,
      modelYear: null,
      engineDescription: null,
      licensePlate: null,
      usageType: null,
    },
    25000,
    uuid(),
  );
  const cats = await a.categories.forVehicleType(motoTypeId);
  oilId = cats.find((c) => c.name === 'Troca de óleo')!.id;
  otherId = cats.find((c) => c.name === 'Outros' && c.isSystem)!.id;
});

describe('categorias', () => {
  it('comuns + específicas do tipo, sem repetir, com "Outros" depois das comuns', async () => {
    const moto = await a.categories.forVehicleType(motoTypeId);
    const names = moto.map((c) => c.name);
    expect(names.slice(0, 14)).toContain('Troca de óleo');
    expect(names).toContain('Relação / corrente');
    expect(names).not.toContain('Correia dentada'); // específica de carro
    expect(new Set(names).size).toBe(names.length);
    expect(names.indexOf('Outros')).toBeGreaterThan(names.indexOf('Direção'));
    const car = await a.categories.forVehicleType(carTypeId);
    expect(car.map((c) => c.name)).toContain('Correia dentada');
  });

  it('tipo personalizado: só o dono vê; nome repetido é recusado', async () => {
    const custom = await a.categories.createCustom(`Polimento fictício ${runId}`);
    expect(custom.isSystem).toBe(false);
    expect((await a.categories.forVehicleType(carTypeId)).some((c) => c.id === custom.id)).toBe(true);
    expect((await b.categories.forVehicleType(motoTypeId)).some((c) => c.id === custom.id)).toBe(false);
    await expect(a.categories.createCustom(`polimento FICTÍCIO ${runId}`)).rejects.toMatchObject({ code: 'duplicate_category' });
  });
});

describe('cadastro e hodômetro', () => {
  it('km igual ou menor que o último é recusado com a mensagem padrão; maior atualiza o hodômetro', async () => {
    const msg = 'Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 25.000 km.';
    await expect(a.maintenances.create(vehicleId, input({ odometer: 25000 }), uuid())).rejects.toThrow(msg);
    await expect(a.maintenances.create(vehicleId, input({ odometer: 24900 }), uuid())).rejects.toThrow(msg);
    expect(await a.maintenances.odometerContext(vehicleId)).toEqual({ lastOdometer: 25000, lastReadingDate: today() });

    const r = await a.maintenances.create(
      vehicleId,
      input({
        odometer: 26000,
        amount: 457.9,
        workshopName: 'OFICINA MODELO FICTICIA LTDA',
        warrantyType: 'months',
        warrantyMonths: 6,
        items: [
          { itemName: 'OLEO MOTOR FICTICIO', itemBrand: null, quantity: 4, totalAmount: 170 },
          { itemName: 'FILTRO FICTICIO', itemBrand: null, quantity: 1, totalAmount: 38.9 },
        ],
      }),
      uuid(),
      { processed: true, reviewed: true },
    );
    expect(r.currentOdometer).toBe(26000);
    expect(await currentKm()).toBe(26000);
    const m = await a.maintenances.get(r.id);
    expect(m).toMatchObject({ amount: 457.9, odometer: 26000, ocrProcessed: true, ocrReviewed: true, isRetroactive: false });
    expect(m!.items.map((i) => [i.itemName, i.totalAmount])).toEqual([
      ['OLEO MOTOR FICTICIO', 170],
      ['FILTRO FICTICIO', 38.9],
    ]);
  });

  it('o mesmo pedido repetido não duplica a manutenção', async () => {
    const id = uuid();
    const first = await a.maintenances.create(vehicleId, input({ odometer: 27000 }), id);
    const again = await a.maintenances.create(vehicleId, input({ odometer: 27000 }), id);
    expect(again).toMatchObject({ id: first.id, replayed: true });
    const list = await a.maintenances.listByVehicle(vehicleId);
    expect(list.filter((m) => m.id === first.id)).toHaveLength(1);
  });

  it('duas gravações concorrentes com o mesmo km: só uma passa', async () => {
    const results = await Promise.allSettled([
      a.maintenances.create(vehicleId, input({ odometer: 28000 }), uuid()),
      a.maintenances.create(vehicleId, input({ odometer: 28000 }), uuid()),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await currentKm()).toBe(28000);
  });

  it('"Outros" exige descrição; com descrição é aceito', async () => {
    await expect(a.maintenances.create(vehicleId, input({ categoryId: otherId, odometer: 28100 }), uuid())).rejects.toMatchObject({
      code: 'custom_type_required',
    });
    const r = await a.maintenances.create(vehicleId, input({ categoryId: otherId, customType: 'Lavagem técnica', odometer: 28100 }), uuid());
    expect((await a.maintenances.get(r.id))!.customType).toBe('Lavagem técnica');
  });

  it('data futura é recusada', async () => {
    await expect(a.maintenances.create(vehicleId, input({ maintenanceDate: '2999-01-01', odometer: 29000 }), uuid())).rejects.toMatchObject({
      code: 'future_date',
    });
  });

  it('histórico em ordem: mais recente primeiro', async () => {
    const list = await a.maintenances.listByVehicle(vehicleId);
    const kms = list.map((m) => m.odometer);
    expect(kms).toEqual([...kms].sort((x, y) => y - x));
  });
});

describe('nota fiscal e OCR', () => {
  let maintenanceId: string;

  beforeAll(async () => {
    maintenanceId = (await a.maintenances.create(vehicleId, input({ odometer: 30000 }), uuid())).id;
  });

  it('anexa a nota (privada), gera URL assinada e guarda só os campos revisados do OCR', async () => {
    const first = await a.attachments.replaceInvoice(maintenanceId, image(), 1);
    expect(first.path).toBe(`${a.id}/${maintenanceId}/nota-1.jpg`);
    expect(await objectExists(first.path)).toBe(true);
    expect(await a.attachments.signedUrl(first.path)).toMatch(/^http/);

    await a.attachments.saveOcrResult({
      maintenanceId,
      attachmentId: first.attachmentId,
      provider: 'tesseractjs-on-device',
      extractedData: { issuerName: 'OFICINA FICTICIA', totalAmount: 85.9, items: [] },
    });
    // Texto bruto é recusado pelo banco.
    await expect(
      a.attachments.saveOcrResult({
        maintenanceId,
        attachmentId: first.attachmentId,
        provider: 'tesseractjs-on-device',
        extractedData: { rawText: 'CNPJ 00.000.000/0001-00' },
      }),
    ).rejects.toBeTruthy();

    const second = await a.attachments.replaceInvoice(maintenanceId, image(), 2);
    expect(await objectExists(first.path)).toBe(false);
    expect(await objectExists(second.path)).toBe(true);
    const m = await a.maintenances.get(maintenanceId);
    expect(m!.invoice?.filePath).toBe(second.path);
    expect(m!.hasInvoice).toBe(true);

    // Outro usuário não baixa a nota nem anexa na manutenção alheia.
    const { error } = await b.client.storage.from('maintenance-attachments').download(second.path);
    expect(error).toBeTruthy();
    await expect(b.attachments.replaceInvoice(maintenanceId, image(), 3)).rejects.toMatchObject({ code: 'maintenance_not_found' });
    expect(await objectExists(`${b.id}/${maintenanceId}/nota-3.jpg`)).toBe(false);
  });

  it('remove a foto da nota', async () => {
    const m = await a.maintenances.get(maintenanceId);
    await a.attachments.removeInvoice(m!.invoice!.id, m!.invoice!.filePath);
    expect(await objectExists(m!.invoice!.filePath)).toBe(false);
    expect((await a.maintenances.get(maintenanceId))!.invoice).toBeNull();
  });
});

describe('edição e exclusão', () => {
  it('edita campos, itens e km; reduzir o hodômetro atual é recusado', async () => {
    const r = await a.maintenances.create(vehicleId, input({ odometer: 31000, items: [{ itemName: 'A', itemBrand: null, quantity: null, totalAmount: 1 }] }), uuid());
    const original = (await a.maintenances.get(r.id))!;
    await a.maintenances.update(
      r.id,
      input({ itemName: 'Óleo editado', amount: 99.9, odometer: 31500, items: [{ itemName: 'B', itemBrand: 'Marca X', quantity: 2, totalAmount: 50 }] }),
      original,
    );
    const edited = (await a.maintenances.get(r.id))!;
    expect(edited).toMatchObject({ itemName: 'Óleo editado', amount: 99.9, odometer: 31500 });
    expect(edited.items.map((i) => i.itemName)).toEqual(['B']);
    expect(await currentKm()).toBe(31500);

    await expect(a.maintenances.update(r.id, input({ odometer: 31200 }), edited)).rejects.toMatchObject({ code: 'odometer_would_decrease' });
    expect(await currentKm()).toBe(31500);
  });

  it('duas manutenções no mesmo dia: a anterior pode ter o km corrigido sem passar a seguinte', async () => {
    const older = await a.maintenances.create(vehicleId, input({ odometer: 31600 }), uuid());
    await a.maintenances.create(vehicleId, input({ odometer: 31700 }), uuid());
    const original = (await a.maintenances.get(older.id))!;
    await a.maintenances.update(older.id, input({ odometer: 31650 }), original);
    expect((await a.maintenances.get(older.id))!.odometer).toBe(31650);
    await expect(
      a.maintenances.update(older.id, input({ odometer: 31800 }), { ...original, odometer: 31650 }),
    ).rejects.toMatchObject({ code: 'odometer_out_of_sequence' });
    expect(await currentKm()).toBe(31700);
  });

  it('outro usuário não vê, não edita e não exclui; não registra em veículo alheio', async () => {
    const [m] = await a.maintenances.listByVehicle(vehicleId);
    expect(await b.maintenances.get(m!.id)).toBeNull();
    expect(await b.maintenances.listByVehicle(vehicleId)).toEqual([]);
    await expect(b.maintenances.update(m!.id, input({ odometer: m!.odometer }), m!)).rejects.toMatchObject({ code: 'maintenance_not_found' });
    await expect(b.maintenances.remove(m!.id)).rejects.toMatchObject({ code: 'maintenance_not_found' });
    await expect(b.maintenances.create(vehicleId, input({ odometer: 99999 }), uuid())).rejects.toMatchObject({ code: 'vehicle_not_found' });
  });

  it('exclusão apaga a nota do Storage e não reduz o hodômetro', async () => {
    const r = await a.maintenances.create(vehicleId, input({ odometer: 32000 }), uuid());
    const { path } = await a.attachments.replaceInvoice(r.id, image(), 10);
    expect(await currentKm()).toBe(32000);
    const out = await a.maintenances.remove(r.id);
    expect(out.leftoverFiles).toEqual([]);
    expect(await objectExists(path)).toBe(false);
    expect(await a.maintenances.get(r.id)).toBeNull();
    expect(await currentKm()).toBe(32000);
    await expect(a.maintenances.create(vehicleId, input({ odometer: 32000 }), uuid())).rejects.toMatchObject({ code: 'odometer_not_increasing' });
  });

  it('o formulário vazio começa com a data de hoje', () => {
    expect(emptyMaintenanceForm(today()).maintenanceDate).toBe(today());
  });
});
