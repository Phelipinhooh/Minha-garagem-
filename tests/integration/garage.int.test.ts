/// <reference types="node" />
/**
 * Etapa 4 — Garagem pelos serviços do app contra o Supabase LOCAL (Docker):
 * catálogo, cadastro (catálogo e manual), placas, edição, hodômetro, foto
 * privada e exclusão com limpeza do Storage. Só dados sintéticos.
 */
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

import { createAuthService } from '@/services/auth/authService';
import { createCatalogService } from '@/services/catalog/catalogService';
import { createVehiclePhotoService } from '@/services/vehicles/vehiclePhotoService';
import { createVehicleService, type VehicleInput } from '@/services/vehicles/vehicleService';
import type { Database } from '@/types/database';

import { fakePlates } from '../utils/fakePlate';

const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const stack = JSON.parse(raw.slice(raw.indexOf('{'))) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string };
const host = new URL(stack.API_URL).hostname;
if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`Só roda no Supabase local (recebido: ${host}).`);

const newClient = () =>
  createClient<Database>(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = createClient<Database>(stack.API_URL, stack.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const [plateA, plateB] = fakePlates(2, Number(runId.slice(-6)) + 31).map((p) => p.value);

/** JPEG mínimo válido (1x1). */
const JPEG = new Uint8Array(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
    'base64',
  ),
);
const image = () => ({ body: JPEG.slice().buffer, size: JPEG.byteLength });

async function user(label: string) {
  const client = newClient();
  await createAuthService(client).signUp({
    fullName: `Pessoa Fictícia ${label}`,
    email: `garage-${label}-${runId}@example.test`,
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
    photos: createVehiclePhotoService(client),
  };
}

const base = (typeId: string): VehicleInput => ({
  vehicleTypeId: typeId,
  otherTypeDescription: null,
  brandId: null,
  customBrand: null,
  modelId: null,
  customModel: null,
  manufactureYear: 2020,
  modelYear: null,
  engineDescription: null,
  licensePlate: null,
  usageType: null,
});

async function objectExists(path: string) {
  const folder = path.split('/').slice(0, -1).join('/');
  const { data } = await admin.storage.from('vehicle-photos').list(folder);
  return (data ?? []).some((o) => `${folder}/${o.name}` === path);
}

let a: Awaited<ReturnType<typeof user>>;
let b: Awaited<ReturnType<typeof user>>;
let types: Awaited<ReturnType<ReturnType<typeof createCatalogService>['types']>>;

beforeAll(async () => {
  a = await user('a');
  b = await user('b');
  types = await a.catalog.types();
});

const typeId = (code: string) => types.find((t) => t.code === code)!.id;

describe('catálogo', () => {
  it('tem os 5 tipos iniciais, marcas por tipo e modelos por marca', async () => {
    expect(types.map((t) => t.code)).toEqual(['car', 'motorcycle', 'van', 'truck', 'other']);
    const brands = await a.catalog.brands(typeId('car'));
    expect(brands.map((x) => x.name)).toContain('Volkswagen');
    const vw = brands.find((x) => x.name === 'Volkswagen')!;
    expect((await a.catalog.models(vw.id)).map((m) => m.name)).toContain('Gol');
  });
});

describe('garagem', () => {
  let carId: string;
  let otherId: string;

  it('cadastra pelo catálogo (com placa) e manual (tipo Outros), sem tocar no catálogo', async () => {
    const brand = (await a.catalog.brands(typeId('car'))).find((x) => x.name === 'Volkswagen')!;
    const model = (await a.catalog.models(brand.id)).find((m) => m.name === 'Gol')!;
    const before = await admin.from('vehicle_brands').select('id', { count: 'exact', head: true });
    carId = await a.vehicles.create(
      { ...base(typeId('car')), brandId: brand.id, modelId: model.id, licensePlate: plateA!, usageType: 'personal' },
      25000,
      crypto.randomUUID(),
    );
    otherId = await a.vehicles.create(
      { ...base(typeId('other')), otherTypeDescription: 'Quadriciclo', customBrand: 'Marca Fictícia', customModel: 'Modelo Fictício' },
      0,
      crypto.randomUUID(),
    );
    const after = await admin.from('vehicle_brands').select('id', { count: 'exact', head: true });
    expect(after.count).toBe(before.count);

    const list = await a.vehicles.list();
    expect(list.map((v) => v.id)).toEqual([carId, otherId]);
    expect(list[0]).toMatchObject({ typeCode: 'car', brandName: 'Volkswagen', modelName: 'Gol', licensePlate: plateA, currentOdometer: 25000 });
    expect(list[1]).toMatchObject({ typeCode: 'other', otherTypeDescription: 'Quadriciclo', customBrand: 'Marca Fictícia', brandName: null });
  });

  it('o mesmo pedido repetido não duplica o veículo', async () => {
    const request = crypto.randomUUID();
    const input = { ...base(typeId('van')), customBrand: 'Marca', customModel: 'Modelo' };
    const first = await a.vehicles.create(input, 100, request);
    const second = await a.vehicles.create(input, 100, request);
    expect(second).toBe(first);
    await a.vehicles.remove(first);
  });

  it('placa duplicada no mesmo usuário é recusada; em outro usuário é aceita', async () => {
    const input = { ...base(typeId('car')), customBrand: 'Marca', customModel: 'Modelo', licensePlate: plateA! };
    await expect(a.vehicles.create(input, 10, crypto.randomUUID())).rejects.toMatchObject({
      code: 'duplicate_plate',
      message: 'Você já tem um veículo ativo com esta placa.',
    });
    const id = await b.vehicles.create(input, 10, crypto.randomUUID());
    await b.vehicles.remove(id);
  });

  it('edita dados e placa; o hodômetro não muda pela edição', async () => {
    const current = (await a.vehicles.get(carId))!;
    await a.vehicles.update(carId, {
      ...base(current.vehicleTypeId),
      brandId: current.brandId,
      modelId: current.modelId,
      manufactureYear: 2019,
      modelYear: 2020,
      engineDescription: '1.0',
      licensePlate: plateB!,
      usageType: 'work',
    });
    expect(await a.vehicles.get(carId)).toMatchObject({ manufactureYear: 2019, modelYear: 2020, licensePlate: plateB, usageType: 'work', currentOdometer: 25000 });
    const { error } = await a.client.from('vehicles').update({ current_odometer: 1 } as never).eq('id', carId);
    expect(error).not.toBeNull();
  });

  it('quilometragem: igual ou menor é recusada com a mensagem padrão; maior é aceita', async () => {
    await expect(a.vehicles.updateOdometer(carId, 25000)).rejects.toMatchObject({
      message: expect.stringContaining('25.000 km'),
    });
    await expect(a.vehicles.updateOdometer(carId, 24000)).rejects.toMatchObject({ message: expect.stringMatching(/^Quilometragem inválida/) });
    expect(await a.vehicles.updateOdometer(carId, 26000)).toBe(26000);
    expect((await a.vehicles.get(carId))!.currentOdometer).toBe(26000);
  });

  it('foto privada: envia, gera URL assinada, troca apagando a anterior; outro usuário não lê', async () => {
    const first = await a.photos.replace(carId, image(), null, 1000);
    expect(first).toBe(`${a.id}/${carId}/1000.jpg`);
    const urls = await a.photos.signedUrls([first]);
    expect((await fetch(urls[first]!)).status).toBe(200);
    expect(await b.photos.signedUrls([first])).toEqual({});
    const { error: publicError } = await b.client.storage.from('vehicle-photos').download(first);
    expect(publicError).not.toBeNull();

    const second = await a.photos.replace(carId, image(), first, 2000);
    expect((await a.vehicles.get(carId))!.photoPath).toBe(second);
    expect(await objectExists(first)).toBe(false);
    expect(await objectExists(second)).toBe(true);
  });

  it('outro usuário não vê, não edita e não exclui o veículo', async () => {
    expect(await b.vehicles.get(carId)).toBeNull();
    expect(await b.vehicles.list()).toEqual([]);
    const { data } = await b.client.from('vehicles').update({ manufacture_year: 2000 }).eq('id', carId).select();
    expect(data ?? []).toHaveLength(0);
    await expect(b.vehicles.remove(carId)).rejects.toMatchObject({ code: 'vehicle_not_found' });
    await expect(b.photos.replace(carId, image(), null, 3000)).rejects.toMatchObject({ code: 'vehicle_not_found' });
    expect(await objectExists(`${b.id}/${carId}/3000.jpg`)).toBe(false); // sem arquivo órfão
    await expect(b.vehicles.update(carId, { ...base(typeId('car')), customBrand: 'X', customModel: 'Y' })).rejects.toMatchObject({
      code: 'vehicle_not_found',
    });
  });

  it('exclusão: informa o que sai junto, remove as linhas e os arquivos', async () => {
    const photoPath = (await a.vehicles.get(carId))!.photoPath!;
    expect(await a.vehicles.dependents(carId)).toEqual({ maintenances: 0, reminders: 0, files: 1 });
    await expect(a.vehicles.remove(carId)).resolves.toEqual({ leftoverFiles: [] });
    expect(await a.vehicles.get(carId)).toBeNull();
    expect(await objectExists(photoPath)).toBe(false);
    const { count } = await admin.from('odometer_readings').select('id', { count: 'exact', head: true }).eq('vehicle_id', carId);
    expect(count).toBe(0);
    expect((await a.vehicles.list()).map((v) => v.id)).toEqual([otherId]);
  });
});
