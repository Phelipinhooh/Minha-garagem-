/// <reference types="node" />
/**
 * Integração com o Supabase LOCAL (Docker), pela API real: Auth, PostgREST,
 * RPCs e Storage. Roda com `npm run db:test` (ou `npm run test:integration`
 * com a pilha local já de pé).
 *
 * - Chaves lidas em tempo de execução de `supabase status` (padrões públicos
 *   do ambiente local); nada é gravado no repositório.
 * - Recusa rodar fora de localhost: dados sintéticos só em ambiente isolado.
 * - Usuários @example.test e placas do gerador fictício.
 */
import { execFileSync } from 'node:child_process';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { fakePlates } from '../utils/fakePlate';

interface LocalStack {
  API_URL: string;
  ANON_KEY: string;
  SERVICE_ROLE_KEY: string;
}

function readLocalStack(): LocalStack {
  const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const status = JSON.parse(raw.slice(raw.indexOf('{'))) as LocalStack;
  const host = new URL(status.API_URL).hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error(`Teste de integração só roda no Supabase local (recebido: ${host}).`);
  }
  return status;
}

const stack = readLocalStack();
const anonClient = () =>
  createClient(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = createClient(stack.API_URL, stack.SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const plates = fakePlates(4, Number(runId.slice(-6)));

async function signUp(label: string): Promise<{ client: SupabaseClient; id: string }> {
  const client = anonClient();
  const { data, error } = await client.auth.signUp({
    email: `${label}-${runId}@example.test`,
    password: `Senha-ficticia-${runId}`,
    options: { data: { full_name: `Pessoa Fictícia ${label}` } },
  });
  if (error || !data.user || !data.session) throw error ?? new Error('cadastro sem sessão (confirmação de e-mail ligada?)');
  return { client, id: data.user.id };
}

/** JPEG mínimo válido (1x1) com preenchimento opcional para testar o limite de tamanho. */
function jpeg(padBytes = 0): Uint8Array {
  const base = Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
    'base64',
  );
  return new Uint8Array(Buffer.concat([base, Buffer.alloc(padBytes)]));
}

let a: { client: SupabaseClient; id: string };
let b: { client: SupabaseClient; id: string };
let carTypeId: string;
let categoryId: string;

beforeAll(async () => {
  a = await signUp('a');
  b = await signUp('b');
  const { data: type } = await a.client.from('vehicle_types').select('id').eq('code', 'car').single();
  carTypeId = type!.id;
  const { data: cat } = await a.client
    .from('maintenance_categories')
    .select('id')
    .eq('name', 'Troca de óleo')
    .is('vehicle_type_id', null)
    .single();
  categoryId = cat!.id;
});

afterAll(async () => {
  // Limpa os usuários sintéticos (cascata remove perfis, veículos etc.).
  for (const user of [a, b]) if (user) await admin.auth.admin.deleteUser(user.id);
});

async function createCar(client: SupabaseClient, plate: string | null, km = 1000): Promise<string> {
  const { data, error } = await client.rpc('create_vehicle', {
    p_vehicle_type_id: carTypeId,
    p_manufacture_year: 2020,
    p_current_odometer: km,
    p_custom_brand: 'Marca Fictícia',
    p_custom_model: 'Modelo Fictício',
    p_license_plate: plate,
  });
  if (error) throw error;
  return data as string;
}

function maintenance(client: SupabaseClient, vehicleId: string, km: number, requestId = crypto.randomUUID()) {
  return client.rpc('create_maintenance', {
    p_vehicle_id: vehicleId,
    p_client_request_id: requestId,
    p_maintenance_category_id: categoryId,
    p_item_name: 'Óleo fictício',
    p_maintenance_date: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
    p_odometer: km,
  });
}

describe('Auth + perfil', () => {
  it('cadastro cria o perfil com o nome informado', async () => {
    const { data } = await a.client.from('profiles').select('full_name, email').single();
    expect(data?.full_name).toBe('Pessoa Fictícia a');
    expect(data?.email).toMatch(/@example\.test$/);
  });
});

describe('RLS pela API', () => {
  it('B não vê nem altera o veículo de A', async () => {
    const vehicleId = await createCar(a.client, plates[0]!.formatted);
    const { data: seen } = await b.client.from('vehicles').select('id').eq('id', vehicleId);
    expect(seen).toEqual([]);
    const { data: updated } = await b.client.from('vehicles').update({ custom_model: 'invasão' }).eq('id', vehicleId).select();
    expect(updated).toEqual([]);
    const { error } = await maintenance(b.client, vehicleId, 999999);
    expect(error?.message).toBe('Veículo não encontrado.');
    expect(error?.hint).toBe('vehicle_not_found');
  });

  it('anônimo lê o catálogo, mas não dados de usuários', async () => {
    const anon = anonClient();
    const { data: types } = await anon.from('vehicle_types').select('code');
    expect(types?.length).toBe(5);
    const { error } = await anon.from('vehicles').select('id');
    expect(error?.code).toBe('42501');
  });
});

describe('hodômetro pela API', () => {
  it('rejeita km igual com a mensagem padrão e o código no hint', async () => {
    const vehicleId = await createCar(a.client, null, 25000);
    const { error } = await maintenance(a.client, vehicleId, 25000);
    expect(error?.message).toBe(
      'Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 25.000 km.',
    );
    expect(error?.hint).toBe('odometer_not_increasing');
  });

  it('concorrência: 10 manutenções simultâneas com o mesmo km, só 1 é gravada', async () => {
    const vehicleId = await createCar(a.client, null, 5000);
    const results = await Promise.all(Array.from({ length: 10 }, () => maintenance(a.client, vehicleId, 5100)));
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.filter((r) => r.error?.hint === 'odometer_not_increasing')).toHaveLength(9);
    const { data: vehicle } = await a.client.from('vehicles').select('current_odometer').eq('id', vehicleId).single();
    expect(vehicle?.current_odometer).toBe(5100);
  });

  it('concorrência + idempotência: a mesma requisição repetida em paralelo grava 1 vez', async () => {
    const vehicleId = await createCar(a.client, null, 7000);
    const requestId = crypto.randomUUID();
    const results = await Promise.all(Array.from({ length: 6 }, () => maintenance(a.client, vehicleId, 7200, requestId)));
    expect(results.every((r) => !r.error)).toBe(true);
    const ids = new Set(results.map((r) => (r.data as { maintenance_id: string }).maintenance_id));
    expect(ids.size).toBe(1);
    const { count } = await a.client
      .from('maintenance_records')
      .select('id', { count: 'exact', head: true })
      .eq('vehicle_id', vehicleId);
    expect(count).toBe(1);
  });
});

describe('Storage privado', () => {
  const bucket = 'maintenance-attachments';

  it('A envia para a própria pasta; B não lê nem envia na pasta de A', async () => {
    const path = `${a.id}/teste-${runId}/nota.jpg`;
    const up = await a.client.storage.from(bucket).upload(path, jpeg(), { contentType: 'image/jpeg' });
    expect(up.error).toBeNull();

    const own = await a.client.storage.from(bucket).download(path);
    expect(own.error).toBeNull();

    const other = await b.client.storage.from(bucket).download(path);
    expect(other.data).toBeNull();

    const intrude = await b.client.storage
      .from(bucket)
      .upload(`${a.id}/teste-${runId}/intruso.jpg`, jpeg(), { contentType: 'image/jpeg' });
    expect(intrude.error).not.toBeNull();

    const signed = await b.client.storage.from(bucket).createSignedUrl(path, 60);
    expect(signed.data).toBeNull();

    // Bucket privado: a URL pública não entrega o arquivo.
    const publicUrl = a.client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    expect((await fetch(publicUrl)).ok).toBe(false);

    // URL assinada e temporária funciona para o dono.
    const ownSigned = await a.client.storage.from(bucket).createSignedUrl(path, 60);
    expect(ownSigned.error).toBeNull();
    expect((await fetch(ownSigned.data!.signedUrl)).ok).toBe(true);

    await a.client.storage.from(bucket).remove([path]);
  });

  it('rejeita arquivo acima de 400 KB e formato diferente de JPEG', async () => {
    const big = await a.client.storage
      .from(bucket)
      .upload(`${a.id}/teste-${runId}/grande.jpg`, jpeg(410_000), { contentType: 'image/jpeg' });
    expect(big.error).not.toBeNull();

    const png = await a.client.storage
      .from('vehicle-photos')
      .upload(`${a.id}/teste-${runId}/foto.png`, jpeg(), { contentType: 'image/png' });
    expect(png.error).not.toBeNull();
  });
});

describe('estatísticas de uso (alerta 70%)', () => {
  it('só a service_role lê; o app não', async () => {
    const { data, error } = await admin.rpc('admin_usage_stats');
    expect(error).toBeNull();
    expect((data as { database_bytes: number }).database_bytes).toBeGreaterThan(0);
    const denied = await a.client.rpc('admin_usage_stats');
    expect(denied.error).not.toBeNull();
  });
});
