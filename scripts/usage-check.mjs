#!/usr/bin/env node
/**
 * Alerta interno de uso do Supabase Free (adendo, item 3).
 *
 * Mede o tamanho do banco e do Storage pela RPC admin_usage_stats e avisa
 * a partir de 70% dos limites gratuitos (500 MB de banco, 1 GB de arquivos).
 * Tráfego (5 GB/mês) não é medível por SQL: conferir no painel do Supabase.
 *
 * Variáveis (nunca versionadas; ver .env.example):
 *   SUPABASE_URL               URL do projeto (local ou homologação)
 *   SUPABASE_SERVICE_ROLE_KEY  chave service_role — SÓ em máquina de operação
 *                              ou segredo de CI; NUNCA no app nem no repositório.
 * Sem as variáveis, usa o Supabase local (`supabase status`).
 *
 * Saída: código 0 (ok), 2 (alerta >= 70%), 1 (erro).
 */
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

const LIMITS = { database_bytes: 500 * 1024 ** 2, storage_bytes: 1024 ** 3 };
const ALERT_RATIO = 0.7;

function credentials() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY, label: 'remoto' };
  }
  const raw = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const status = JSON.parse(raw.slice(raw.indexOf('{')));
  return { url: status.API_URL, key: status.SERVICE_ROLE_KEY, label: 'local' };
}

const mb = (bytes) => `${(bytes / 1024 ** 2).toFixed(1)} MB`;

try {
  const { url, key, label } = credentials();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.rpc('admin_usage_stats');
  if (error) throw error;

  let alert = false;
  console.log(`Uso do Supabase (${label}):`);
  for (const [field, limit] of Object.entries(LIMITS)) {
    const used = Number(data[field] ?? 0);
    const ratio = used / limit;
    const flag = ratio >= ALERT_RATIO ? '  <-- ALERTA (>= 70%)' : '';
    if (flag) alert = true;
    const name = field === 'database_bytes' ? 'Banco  ' : 'Storage';
    console.log(`  ${name}: ${mb(used)} de ${mb(limit)} (${(ratio * 100).toFixed(1)}%)${flag}`);
  }
  console.log(`  Arquivos no Storage: ${data.storage_objects}`);
  console.log('  Tráfego (5 GB/mês): conferir no painel do Supabase (não medível por SQL).');
  if (alert) {
    console.log('\nAtenção: uso acima de 70% de um limite gratuito. Ver docs/INFRASTRUCTURE.md (migração só com aprovação do proprietário).');
    process.exit(2);
  }
} catch (err) {
  console.error('Falha ao medir o uso:', err?.message ?? err);
  process.exit(1);
}
