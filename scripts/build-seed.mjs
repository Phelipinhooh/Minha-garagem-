#!/usr/bin/env node
/**
 * Gera supabase/seed.sql a partir dos JSON versionados em supabase/seed/.
 *
 * O SQL gerado é idempotente (upsert) e só toca no catálogo do sistema
 * (is_system = true): nunca altera nem apaga dados de usuários, veículos
 * ou itens personalizados. Rodar duas vezes não duplica nada.
 *
 * Uso: npm run seed:build   (depois: npx supabase db reset, ou psql -f)
 * Com --check, só confere se o seed.sql está atualizado (falha se não).
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(await readFile(path.join(root, 'supabase/seed/vehicle_catalog_v1.json'), 'utf8'));
const categories = JSON.parse(await readFile(path.join(root, 'supabase/seed/maintenance_categories_v1.json'), 'utf8'));

const q = (value) => `'${String(value).replace(/'/g, "''")}'`;
const lines = [];
const out = (s = '') => lines.push(s);

out('-- ARQUIVO GERADO por scripts/build-seed.mjs. Não edite à mão:');
out('-- altere os JSON em supabase/seed/ e rode `npm run seed:build`.');
out(`-- Catálogo de veículos ${catalog.version} (${catalog.date}): ${catalog.source}`);
out(`-- Categorias ${categories.version} (${categories.date}): ${categories.source}`);
out('-- Idempotente: só faz upsert de itens do sistema; dados de usuários não são tocados.');
out();
out('begin;');
out();

// Tipos de veículo
out('insert into public.vehicle_types (code, name, sort_order, is_system, is_active, catalog_version) values');
out(
  catalog.types
    .map((t) => `  (${q(t.code)}, ${q(t.name)}, ${t.sort_order}, true, true, ${q(catalog.version)})`)
    .join(',\n'),
);
out('on conflict (code) do update set name = excluded.name, sort_order = excluded.sort_order,');
out('  is_active = true, catalog_version = excluded.catalog_version;');
out();

// Marcas e modelos (por tipo)
const brandRows = [];
const modelRows = [];
for (const [typeCode, brands] of Object.entries(catalog.brands)) {
  for (const [brand, models] of Object.entries(brands)) {
    brandRows.push(`(${q(typeCode)}, ${q(brand)})`);
    for (const model of models) modelRows.push(`(${q(typeCode)}, ${q(brand)}, ${q(model)})`);
  }
}
const seen = new Set();
for (const row of modelRows) {
  if (seen.has(row)) throw new Error(`Modelo duplicado no catálogo: ${row}`);
  seen.add(row);
}

out('insert into public.vehicle_brands (vehicle_type_id, name, is_system, is_active, catalog_version)');
out(`select t.id, b.name, true, true, ${q(catalog.version)}`);
out('from (values');
out(brandRows.map((r) => `  ${r}`).join(',\n'));
out(') as b (type_code, name)');
out('join public.vehicle_types t on t.code = b.type_code');
out('on conflict (vehicle_type_id, name) where is_system');
out('do update set is_active = true, catalog_version = excluded.catalog_version;');
out();

out('insert into public.vehicle_models (brand_id, vehicle_type_id, name, is_system, is_active, catalog_version)');
out(`select br.id, t.id, m.name, true, true, ${q(catalog.version)}`);
out('from (values');
out(modelRows.map((r) => `  ${r}`).join(',\n'));
out(') as m (type_code, brand, name)');
out('join public.vehicle_types t on t.code = m.type_code');
out('join public.vehicle_brands br on br.vehicle_type_id = t.id and br.name = m.brand and br.is_system');
out('on conflict (brand_id, name) where is_system');
out('do update set is_active = true, catalog_version = excluded.catalog_version;');
out();

// Categorias: comuns (tipo NULL) + específicas, sem repetir nome de comum.
const common = new Set(categories.common);
const categoryRows = categories.common.map(
  (name, i) => `(null::text, ${q(name)}, ${name === 'Outros' ? 999 : i + 1})`,
);
for (const [typeCode, names] of Object.entries(categories.by_type)) {
  names
    .filter((name) => !common.has(name))
    .forEach((name, i) => categoryRows.push(`(${q(typeCode)}, ${q(name)}, ${100 + i})`));
}
out('insert into public.maintenance_categories (vehicle_type_id, name, sort_order, is_system, is_active, catalog_version)');
out(`select t.id, c.name, c.sort_order, true, true, ${q(categories.version)}`);
out('from (values');
out(categoryRows.map((r) => `  ${r}`).join(',\n'));
out(') as c (type_code, name, sort_order)');
out('left join public.vehicle_types t on t.code = c.type_code');
out('on conflict (vehicle_type_id, name) where is_system');
out('do update set sort_order = excluded.sort_order, is_active = true, catalog_version = excluded.catalog_version;');
out();
out('commit;');

const sql = `${lines.join('\n')}\n`;
const target = path.join(root, 'supabase/seed.sql');

if (process.argv.includes('--check')) {
  const current = await readFile(target, 'utf8').catch(() => '');
  if (current !== sql) {
    console.error('supabase/seed.sql está desatualizado. Rode: npm run seed:build');
    process.exit(1);
  }
  console.log('seed.sql atualizado.');
} else {
  await writeFile(target, sql);
  console.log(
    `seed.sql gerado: ${catalog.types.length} tipos, ${brandRows.length} marcas, ${modelRows.length} modelos, ${categoryRows.length} categorias.`,
  );
}
