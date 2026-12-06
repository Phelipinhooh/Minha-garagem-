/**
 * Cliente mínimo da Management API do Supabase (api.supabase.com), via curl
 * (respeita o proxy e o CA do ambiente).
 *
 * O token real NUNCA passa por aqui: o proxy troca o Bearer de placeholder
 * pelo segredo de rede SUPABASE_ACCESS_TOKEN. Nada é lido nem impresso.
 * O ref do projeto é público (SUPABASE_PROJECT_REF).
 */
import { spawnSync } from 'node:child_process';

export const API = 'https://api.supabase.com';
const PLACEHOLDER = 'placeholder-substituido-pelo-proxy';

export function projectRef() {
  const ref = process.env.SUPABASE_PROJECT_REF ?? 'iqtwhrdtrrruphvoqemh';
  if (!/^[a-z0-9]{20}$/.test(ref)) throw new Error('SUPABASE_PROJECT_REF inválido (esperado 20 caracteres a-z0-9).');
  return ref;
}

export function request(method, path, body) {
  const args = ['-sS', '-X', method, `${API}${path}`, '-H', `Authorization: Bearer ${process.env.SUPABASE_ACCESS_TOKEN ?? PLACEHOLDER}`,
    '-H', 'Content-Type: application/json', '-w', '\n%{http_code}'];
  if (body !== undefined) args.push('--data-binary', '@-');
  const r = spawnSync('curl', args, { input: body === undefined ? undefined : JSON.stringify(body), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`curl falhou: ${r.stderr.trim()}`);
  const cut = r.stdout.lastIndexOf('\n');
  const status = Number(r.stdout.slice(cut + 1));
  const text = r.stdout.slice(0, cut);
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (status < 200 || status >= 300) {
    const hint = status === 401 || status === 403 ? ' (token ausente/inválido ou sem acesso ao projeto)' : '';
    throw new Error(`${method} ${path} -> HTTP ${status}${hint}: ${typeof data === 'string' ? data.slice(0, 300) : JSON.stringify(data).slice(0, 300)}`);
  }
  return data;
}

/** Executa SQL no banco do projeto; devolve as linhas do último resultado. */
export function sql(query) {
  return request('POST', `/v1/projects/${projectRef()}/database/query`, { query });
}
