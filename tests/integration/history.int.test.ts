/// <reference types="node" />
/**
 * Etapa 6 — Histórico pelos serviços do app contra o Supabase LOCAL (Docker):
 * filtros combinados, dados do OCR no detalhe e correção auditada do
 * hodômetro, com isolamento entre veículos e entre usuários. Só dados sintéticos.
 */
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

import { ocrExtractedData } from '@/domain/ocr/invoiceToForm';
import { parseInvoice } from '@/domain/ocr/parseInvoice';
import type { MaintenanceInput } from '@/schemas/maintenance';
import { createAuthService } from '@/services/auth/authService';
import { createCatalogService } from '@/services/catalog/catalogService';
import { createAttachmentService } from '@/services/maintenance/attachmentService';
import { createCategoryService } from '@/services/maintenance/categoryService';
import { createMaintenanceService } from '@/services/maintenance/maintenanceService';
import { createOdometerService } from '@/services/odometer/odometerService';
import { createVehicleService } from '@/services/vehicles/vehicleService';
import type { Database } from '@/types/database';

const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const stack = JSON.parse(raw.slice(raw.indexOf('{'))) as { API_URL: string; ANON_KEY: string };
const host = new URL(stack.API_URL).hostname;
if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`Só roda no Supabase local (recebido: ${host}).`);

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const uuid = () => globalThis.crypto.randomUUID();

async function user(label: string) {
  const client = createClient<Database>(stack.API_URL, stack.ANON_KEY, opts);
  await createAuthService(client).signUp({
    fullName: `Pessoa Fictícia ${label}`,
    email: `hist-${label}-${runId}@example.test`,
    password: `Senha-ficticia-${runId}`,
    acceptTerms: true,
    acceptPrivacy: true,
    acceptMarketing: false,
  });
  return {
    catalog: createCatalogService(client),
    vehicles: createVehicleService(client),
    categories: createCategoryService(client),
    maintenances: createMaintenanceService(client),
    attachments: createAttachmentService(client),
    odometer: createOdometerService(client),
  };
}

let a: Awaited<ReturnType<typeof user>>;
let b: Awaited<ReturnType<typeof user>>;
let vehicleId: string;
let otherVehicleId: string;
let oilId: string;
let brakesId: string;
const ids: Record<string, string> = {};

const input = (patch: Partial<MaintenanceInput>): MaintenanceInput => ({
  categoryId: oilId,
  customType: null,
  itemName: 'Item fictício',
  itemBrand: null,
  itemModel: null,
  maintenanceDate: today(),
  odometer: 0,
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

const newVehicle = (u: typeof a, typeId: string, km: number) =>
  u.vehicles.create(
    {
      vehicleTypeId: typeId,
      otherTypeDescription: null,
      brandId: null,
      customBrand: 'Marca Fictícia',
      modelId: null,
      customModel: 'Modelo Fictício',
      manufactureYear: 2018,
      modelYear: null,
      engineDescription: null,
      licensePlate: null,
      usageType: null,
    },
    km,
    uuid(),
  );

beforeAll(async () => {
  a = await user('a');
  b = await user('b');
  const carTypeId = (await a.catalog.types()).find((t) => t.code === 'car')!.id;
  const cats = await a.categories.forVehicleType(carTypeId);
  oilId = cats.find((c) => c.name === 'Troca de óleo')!.id;
  brakesId = cats.find((c) => c.name === 'Freios')!.id;
  vehicleId = await newVehicle(a, carTypeId, 50000);
  otherVehicleId = await newVehicle(a, carTypeId, 1000);
  // Histórico com datas e tipos diferentes (as anteriores ao cadastro são retroativas).
  const plan: [string, string, string, number][] = [
    ['jan', oilId, '2025-01-15', 30000],
    ['fev', brakesId, '2025-02-10', 32000],
    ['mar', oilId, '2025-03-20', 35000],
    ['hoje', brakesId, today(), 51000],
  ];
  for (const [key, categoryId, date, km] of plan) {
    ids[key] = (await a.maintenances.create(vehicleId, input({ categoryId, maintenanceDate: date, odometer: km, itemName: `Item ${key}` }), uuid())).id;
  }
  await a.maintenances.create(otherVehicleId, input({ categoryId: oilId, maintenanceDate: today(), odometer: 1500 }), uuid());
});

describe('filtros do histórico', () => {
  const names = (list: { itemName: string }[]) => list.map((m) => m.itemName);

  it('sem filtro: todas do veículo, mais recente primeiro (histórico independente)', async () => {
    expect(names(await a.maintenances.listByVehicle(vehicleId))).toEqual(['Item hoje', 'Item mar', 'Item fev', 'Item jan']);
    expect(await a.maintenances.listByVehicle(otherVehicleId)).toHaveLength(1);
  });

  it('por tipo, por período e combinados', async () => {
    expect(names(await a.maintenances.listByVehicle(vehicleId, { categoryId: oilId }))).toEqual(['Item mar', 'Item jan']);
    expect(names(await a.maintenances.listByVehicle(vehicleId, { from: '2025-02-01', to: '2025-03-31' }))).toEqual(['Item mar', 'Item fev']);
    expect(names(await a.maintenances.listByVehicle(vehicleId, { from: '2025-02-10', to: '2025-02-10' }))).toEqual(['Item fev']);
    expect(names(await a.maintenances.listByVehicle(vehicleId, { from: '2025-03-01' }))).toEqual(['Item hoje', 'Item mar']);
    expect(names(await a.maintenances.listByVehicle(vehicleId, { to: '2025-01-31' }))).toEqual(['Item jan']);
    expect(names(await a.maintenances.listByVehicle(vehicleId, { categoryId: oilId, from: '2025-02-01', to: '2025-12-31' }))).toEqual(['Item mar']);
  });

  it('sem resultado e filtros vazios ignorados', async () => {
    expect(await a.maintenances.listByVehicle(vehicleId, { categoryId: brakesId, to: '2025-01-31' })).toEqual([]);
    expect(await a.maintenances.listByVehicle(vehicleId, { categoryId: '', from: '', to: '' })).toHaveLength(4);
  });

  it('outro usuário não vê o histórico, com ou sem filtro', async () => {
    expect(await b.maintenances.listByVehicle(vehicleId)).toEqual([]);
    expect(await b.maintenances.listByVehicle(vehicleId, { categoryId: oilId })).toEqual([]);
  });
});

describe('dados do OCR no detalhe', () => {
  it('sem OCR: null; com OCR: campos revisados, sem texto bruto', async () => {
    expect((await a.maintenances.get(ids.mar!))!.ocr).toBeNull();
    const draft = parseInvoice(['OFICINA MODELO FICTICIA LTDA', 'EMISSAO: 14/03/2025', 'VALOR TOTAL R$ 457,90'].join('\n'));
    await a.attachments.saveOcrResult({ maintenanceId: ids.mar!, attachmentId: null, provider: 'tesseractjs-on-device', extractedData: ocrExtractedData(draft) });
    const ocr = (await a.maintenances.get(ids.mar!))!.ocr;
    expect(ocr).toMatchObject({ provider: 'tesseractjs-on-device', reviewedByUser: true, totalAmount: 457.9, date: '2025-03-14' });
    expect(JSON.stringify(ocr)).not.toMatch(/rawText|"lines"/);
    expect(await b.maintenances.get(ids.mar!)).toBeNull();
  });
});

describe('correção auditada do hodômetro', () => {
  it('lista as leituras em ordem e com a manutenção vinculada', async () => {
    const readings = await a.odometer.listReadings(vehicleId);
    expect(readings.map((r) => r.odometer)).toEqual([30000, 32000, 35000, 50000, 51000]);
    expect(readings.find((r) => r.odometer === 50000)!.sourceType).toBe('vehicle_registration');
    expect(readings.find((r) => r.odometer === 32000)!.maintenanceItemName).toBe('Item fev');
  });

  it('correção dentro dos vizinhos: aceita, auditada e refletida na manutenção', async () => {
    const r = (await a.odometer.listReadings(vehicleId)).find((x) => x.odometer === 32000)!;
    expect(await a.odometer.correct(r.id, 33000, 'Nota fictícia lida errado')).toEqual({ currentOdometer: 51000 });
    expect((await a.maintenances.get(ids.fev!))!.odometer).toBe(33000);
    const [audit] = await a.odometer.listCorrections(vehicleId);
    expect(audit).toMatchObject({ readingId: r.id, oldValue: 32000, newValue: 33000, reason: 'Nota fictícia lida errado' });
  });

  it('fora da sequência e motivo curto são recusados com mensagem do banco', async () => {
    const r = (await a.odometer.listReadings(vehicleId)).find((x) => x.odometer === 33000)!;
    await expect(a.odometer.correct(r.id, 35000, 'Motivo fictício')).rejects.toMatchObject({ code: 'correction_out_of_sequence' });
    await expect(a.odometer.correct(r.id, 34000, 'abc')).rejects.toMatchObject({ code: 'reason_required' });
    await expect(a.odometer.correct(r.id, 33000, 'Motivo fictício')).rejects.toMatchObject({ code: 'no_change' });
  });

  it('corrigir a maior leitura recalcula o km atual (única via de redução)', async () => {
    const top = (await a.odometer.listReadings(vehicleId)).at(-1)!;
    expect(await a.odometer.correct(top.id, 50500, 'Painel fotografado errado')).toEqual({ currentOdometer: 50500 });
    expect((await a.vehicles.get(vehicleId))!.currentOdometer).toBe(50500);
    expect(await a.odometer.listCorrections(vehicleId)).toHaveLength(2);
  });

  it('outro usuário não lê leituras nem auditoria e não corrige', async () => {
    expect(await b.odometer.listReadings(vehicleId)).toEqual([]);
    expect(await b.odometer.listCorrections(vehicleId)).toEqual([]);
    const top = (await a.odometer.listReadings(vehicleId)).at(-1)!;
    await expect(b.odometer.correct(top.id, 50600, 'Tentativa fictícia')).rejects.toMatchObject({ code: 'reading_not_found' });
  });
});
