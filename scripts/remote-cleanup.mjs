#!/usr/bin/env node
/**
 * Remove SÓ usuários sintéticos de teste (e-mail e2e-*@example.com) do projeto
 * de homologação (sem service_role: via SQL na Management API). A cascata
 * apaga os dados deles. Dry-run por padrão; --apply remove.
 */
import { sql } from './lib/management-api.mjs';

const WHERE = `email like 'e2e-%@example.com' and email !~ '[^a-z0-9@.+_-]'`;
const apply = process.argv.includes('--apply');
const n = Number(sql(`select count(*)::int as n from auth.users where ${WHERE}`)[0].n);
console.log(`Usuários sintéticos encontrados: ${n}`);
if (apply && n) {
  sql(`delete from auth.users where ${WHERE}`);
  console.log('Removidos.');
} else if (!apply) console.log('Dry-run: nada removido. Use --apply.');
