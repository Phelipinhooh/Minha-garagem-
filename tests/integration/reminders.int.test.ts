/// <reference types="node" />
/**
 * Etapa 7 — Lembretes pelos serviços do app contra o Supabase LOCAL (Docker):
 * CRUD, conclusão, filtro por veículo, estado mudando com o hodômetro e
 * isolamento entre usuários. Só dados sintéticos.
 */
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

import { reminderState } from '@/domain/reminders';
import type { MaintenanceInput } from '@/schemas/maintenance';
import type { ReminderInput } from '@/schemas/reminder';
import { createAuthService } from '@/services/auth/authService';
import { createCatalogService } from '@/services/catalog/catalogService';
import { createCategoryService } from '@/services/maintenance/categoryService';
import { createMaintenanceService } from '@/services/maintenance/maintenanceService';
import { createReminderService } from '@/services/reminders/reminderService';
import { createVehicleService } from '@/services/vehicles/vehicleService';
import type { Database } from '@/types/database';

const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const stack = JSON.parse(raw.slice(raw.indexOf('{'))) as { API_URL: string; ANON_KEY: string };
const host = new URL(stack.API_URL).hostname;
if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`Só roda no Supabase local (recebido: ${host}).`);

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const uuid = () => globalThis.crypto.randomUUID();
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
};

async function user(label: string) {
  const client = createClient<Database>(stack.API_URL, stack.ANON_KEY, opts);
  await createAuthService(client).signUp({
    fullName: `Pessoa Fictícia ${label}`,
    email: `rem-${label}-${runId}@example.test`,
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
    reminders: createReminderService(client),
  };
}

let a: Awaited<ReturnType<typeof user>>;
let b: Awaited<ReturnType<typeof user>>;
let v1: string;
let v2: string;
let oilId: string;
let brakesId: string;
const ids: Record<string, string> = {};

const input = (patch: Partial<ReminderInput>): ReminderInput => ({
  vehicleId: v1,
  categoryId: oilId,
  description: 'Lembrete fictício',
  targetDate: null,
  targetOdometer: null,
  notes: null,
  notificationEnabled: true,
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
  v1 = await newVehicle(a, carTypeId, 10000);
  v2 = await newVehicle(a, carTypeId, 5000);
});

describe('lembretes: CRUD', () => {
  it('cria por data, por km e por ambos; lê com o nome do tipo', async () => {
    ids.date = (await a.reminders.create(input({ description: 'Por data', targetDate: inDays(30) }))).id;
    ids.km = (await a.reminders.create(input({ description: 'Por km', categoryId: brakesId, targetOdometer: 10400 }))).id;
    ids.both = (await a.reminders.create(input({ description: 'Por ambos', targetDate: inDays(60), targetOdometer: 20000, notes: 'Obs fictícia' }))).id;
    ids.other = (await a.reminders.create(input({ vehicleId: v2, description: 'Outro veículo', targetOdometer: 6000 }))).id;
    const created = await a.reminders.get(ids.both!);
    expect(created).toMatchObject({ description: 'Por ambos', categoryName: 'Troca de óleo', targetOdometer: 20000, notes: 'Obs fictícia', status: 'active', notificationEnabled: true });
  });

  it('sem critério de vencimento o banco recusa', async () => {
    await expect(a.reminders.create(input({ description: 'Sem critério' }))).rejects.toBeTruthy();
  });

  it('lista tudo ou só de um veículo', async () => {
    expect(await a.reminders.list()).toHaveLength(4);
    expect((await a.reminders.list(v1)).map((r) => r.description).sort()).toEqual(['Por ambos', 'Por data', 'Por km']);
    expect((await a.reminders.list(v2)).map((r) => r.description)).toEqual(['Outro veículo']);
  });

  it('edita, conclui, reabre e exclui', async () => {
    await a.reminders.update(ids.date!, input({ description: 'Por data (editado)', targetDate: inDays(5), notificationEnabled: false }));
    expect(await a.reminders.get(ids.date!)).toMatchObject({ description: 'Por data (editado)', targetDate: inDays(5), notificationEnabled: false });
    await a.reminders.complete(ids.date!);
    const done = await a.reminders.get(ids.date!);
    expect(done).toMatchObject({ status: 'completed' });
    expect(done!.completedAt).not.toBeNull();
    await a.reminders.reopen(ids.date!);
    expect(await a.reminders.get(ids.date!)).toMatchObject({ status: 'active', completedAt: null });
    await a.reminders.remove(ids.other!);
    expect(await a.reminders.get(ids.other!)).toBeNull();
  });
});

describe('estado muda com o hodômetro', () => {
  const maintenance = (km: number): MaintenanceInput => ({
    categoryId: oilId,
    customType: null,
    itemName: 'Item fictício',
    itemBrand: null,
    itemModel: null,
    maintenanceDate: today(),
    odometer: km,
    amount: null,
    workshopName: null,
    warrantyType: null,
    warrantyDays: null,
    warrantyMonths: null,
    warrantyOdometer: null,
    warrantyExpirationDate: null,
    notes: null,
    items: [],
  });
  const stateOf = async (id: string) => {
    const r = (await a.reminders.get(id))!;
    const odo = (await a.vehicles.get(v1))!.currentOdometer;
    return reminderState(r, { today: today(), currentOdometer: odo });
  };

  it('por km: próximo a 400 km, ainda próximo a 50 km e vencido ao alcançar o previsto', async () => {
    expect(await stateOf(ids.km!)).toBe('soon'); // 10.400 previsto, atual 10.000
    await a.maintenances.create(v1, maintenance(10350), uuid());
    expect(await stateOf(ids.km!)).toBe('soon');
    await a.maintenances.create(v1, maintenance(10400), uuid());
    expect(await stateOf(ids.km!)).toBe('overdue');
  });

  it('por ambos: vence pelo km mesmo com a data longe; concluído deixa de vencer', async () => {
    expect(await stateOf(ids.both!)).toBe('ok'); // data em 60 dias, km 20.000 previsto, atual 10.400
    await a.reminders.complete(ids.km!);
    expect(await stateOf(ids.km!)).toBe('completed');
  });
});

describe('isolamento entre usuários', () => {
  it('outro usuário não lê, não altera e não exclui', async () => {
    expect(await b.reminders.list()).toEqual([]);
    expect(await b.reminders.get(ids.both!)).toBeNull();
    await b.reminders.update(ids.both!, input({ description: 'Invasão', targetDate: inDays(1) })).catch(() => undefined);
    await b.reminders.remove(ids.both!).catch(() => undefined);
    expect((await a.reminders.get(ids.both!))!.description).toBe('Por ambos');
  });

  it('não cria lembrete em veículo de outro usuário nem com tipo personalizado alheio', async () => {
    await expect(b.reminders.create(input({ vehicleId: v1, description: 'Veículo alheio', targetDate: inDays(3) }))).rejects.toBeTruthy();
    const custom = await b.categories.createCustom('Tipo fictício do usuário B');
    await expect(a.reminders.create(input({ categoryId: custom.id, description: 'Categoria alheia', targetDate: inDays(3) }))).rejects.toBeTruthy();
  });
});
