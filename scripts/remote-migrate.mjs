#!/usr/bin/env node
/**
 * Aplica migrations e seed no Supabase de HOMOLOGAÇÃO pela Management API.
 * Idempotente: só roda o que falta (controle em supabase_migrations.schema_migrations,
 * mesmo formato do CLI). Padrão = dry-run (só leituras); grava apenas com --apply.
 *
 *   node scripts/remote-migrate.mjs            # dry-run
 *   node scripts/remote-migrate.mjs --apply    # aplica pendentes + seed + verificação
 *   node scripts/remote-migrate.mjs --offline  # só lista os arquivos (sem rede)
 *
 * Nunca toca em service_role nem em /api-keys.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { projectRef, request, sql } from './lib/management-api.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');
const offline = process.argv.includes('--offline');
const dir = path.join(root, 'supabase/migrations');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const meta = (f) => ({ file: f, version: f.split('_')[0], name: f.replace(/^\d+_/, '').replace(/\.sql$/, '') });

console.log(`Migrations locais: ${files.length}`);
if (offline) {
  files.forEach((f) => console.log(`  ${f}`));
  process.exit(0);
}

const ref = projectRef();
const project = request('GET', `/v1/projects/${ref}`);
console.log(`Projeto ${ref}: status=${project.status}, região=${project.region}`);
if (project.status !== 'ACTIVE_HEALTHY') throw new Error('Projeto não está ACTIVE_HEALTHY.');
if (project.region !== 'sa-east-1') console.warn('ATENÇÃO: região diferente de sa-east-1 (São Paulo, P3).');

const TRACK = `create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);`;
const hasTrack = sql(`select to_regclass('supabase_migrations.schema_migrations') is not null as ok`)[0].ok;
const publicTables = Number(sql(`select count(*)::int as n from information_schema.tables where table_schema='public'`)[0].n);
const applied = new Set(hasTrack ? sql('select version from supabase_migrations.schema_migrations').map((r) => r.version) : []);
if (!hasTrack && publicTables > 0) {
  throw new Error(`O banco já tem ${publicTables} tabela(s) em public e nenhum controle de migrations. Parei: decida com o proprietário.`);
}

const pending = files.map(meta).filter((m) => !applied.has(m.version));
console.log(`Já aplicadas: ${applied.size}. Pendentes: ${pending.length}`);
pending.forEach((m) => console.log(`  + ${m.file}`));
if (!apply) {
  console.log('\nDry-run: nada foi gravado. Use --apply para aplicar.');
  process.exit(0);
}

const lit = (text) => {
  let tag = 'mg';
  while (text.includes(`$${tag}$`)) tag += 'x';
  return `$${tag}$${text}$${tag}$`;
};
for (const m of pending) {
  const body = readFileSync(path.join(dir, m.file), 'utf8');
  sql(`begin;\n${TRACK}\n${body}\n;\ninsert into supabase_migrations.schema_migrations (version, name, statements) values (${lit(m.version)}, ${lit(m.name)}, array[${lit(body)}]);\ncommit;`);
  console.log(`  aplicada ${m.file}`);
}

// Seed (idempotente, só catálogo do sistema).
sql(readFileSync(path.join(root, 'supabase/seed.sql'), 'utf8'));
console.log('Seed aplicado.');

// Pós-verificação.
const fail = [];
const noRls = sql(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity`);
if (noRls.length) fail.push(`Tabelas sem RLS: ${noRls.map((r) => r.relname).join(', ')}`);
const publicBuckets = sql(`select id from storage.buckets where public`);
if (publicBuckets.length) fail.push(`Buckets públicos: ${publicBuckets.map((r) => r.id).join(', ')}`);
const buckets = sql(`select id from storage.buckets where id in ('vehicle-photos','maintenance-attachments')`);
if (buckets.length !== 2) fail.push('Buckets vehicle-photos/maintenance-attachments ausentes.');
const loose = sql(`select proname from pg_proc where prosecdef and pronamespace='public'::regnamespace and (proconfig is null or not exists (select 1 from unnest(proconfig) c where c like 'search_path=%'))`);
if (loose.length) fail.push(`SECURITY DEFINER sem search_path fixo: ${loose.map((r) => r.proname).join(', ')}`);
const counts = sql(`select (select count(*) from public.vehicle_types) t, (select count(*) from public.vehicle_brands) b, (select count(*) from public.vehicle_models) m, (select count(*) from public.maintenance_categories) c`)[0];
console.log(`Catálogo: tipos=${counts.t} marcas=${counts.b} modelos=${counts.m} categorias=${counts.c}`);
if (!Number(counts.t) || !Number(counts.m) || !Number(counts.c)) fail.push('Catálogo vazio.');
if (fail.length) {
  console.error(`\nVerificação FALHOU:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('Verificação ok (RLS em tudo, buckets privados, funções com search_path fixo, catálogo carregado).');
