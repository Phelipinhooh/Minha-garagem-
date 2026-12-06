#!/usr/bin/env node
/**
 * Suíte completa do banco no Supabase LOCAL (Docker):
 *   1. sobe a pilha local, se preciso (só os serviços usados);
 *   2. confere se supabase/seed.sql está atualizado com os JSON;
 *   3. recria o banco do zero (migrations + seed);
 *   4. roda o seed mais 2 vezes e confere que nada duplica;
 *   5. testes pgTAP (supabase/tests);
 *   6. testes de integração pela API (Auth, RPCs, concorrência, Storage).
 *
 * Nunca aponta para o Supabase de homologação: tudo roda em 127.0.0.1.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXCLUDED = 'studio,imgproxy,logflare,vector,supavisor,edge-runtime,mailpit,realtime,postgres-meta';

function run(cmd, args, options = {}) {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  const result = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.status !== 0) {
    console.error(`\nFalhou: ${cmd} ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
}

function projectId() {
  const config = readFileSync(path.join(root, 'supabase/config.jsonc'), 'utf8');
  return /"project_id":\s*"([^"]+)"/.exec(config)?.[1] ?? 'minha-garagem';
}

function psql(sql) {
  return execFileSync(
    'docker',
    ['exec', '-i', `supabase_db_${projectId()}`, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'],
    { cwd: root, input: sql, encoding: 'utf8' },
  ).trim();
}

const COUNTS = `select concat_ws(',',
  (select count(*) from public.vehicle_types), (select count(*) from public.vehicle_brands),
  (select count(*) from public.vehicle_models), (select count(*) from public.maintenance_categories));`;

const status = spawnSync('npx', ['supabase', 'status'], { cwd: root, stdio: 'ignore' });
if (status.status !== 0) run('npx', ['supabase', 'start', '-x', EXCLUDED]);

run('node', ['scripts/build-seed.mjs', '--check']);
run('npx', ['supabase', 'db', 'reset']);

// Dado de usuário sintético que o seed não pode tocar.
const SEED_USER = '00000000-0000-4000-a000-00000000005e';
psql(`insert into auth.users (id, email, aud, role) values ('${SEED_USER}', 'seed-check@example.test', 'authenticated', 'authenticated');
  insert into public.maintenance_categories (name, is_system, user_id) values ('Troca de óleo', false, '${SEED_USER}');`);

const before = psql(COUNTS);
const seed = readFileSync(path.join(root, 'supabase/seed.sql'), 'utf8');
psql(seed);
psql(seed);
const after = psql(COUNTS);
const userCategory = psql(`select count(*) from public.maintenance_categories where user_id = '${SEED_USER}' and name = 'Troca de óleo' and not is_system;`);
psql(`delete from auth.users where id = '${SEED_USER}';`);
if (userCategory !== '1') {
  console.error('O seed alterou dados de usuário.');
  process.exit(1);
}
console.log('ok - seed não toca categorias personalizadas de usuários');
console.log(`\nSeed (tipos, marcas, modelos, categorias): antes ${before} | depois de 2 reaplicações ${after}`);
if (before !== after || before.startsWith('0')) {
  console.error('Seed NÃO é idempotente.');
  process.exit(1);
}
console.log('ok - seed idempotente');

run('npx', ['supabase', 'test', 'db']);
run('npx', ['jest', '-c', 'jest.integration.config.js']);
console.log('\nBanco: todos os testes passaram.');
