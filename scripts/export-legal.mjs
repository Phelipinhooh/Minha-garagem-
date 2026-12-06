#!/usr/bin/env node
/**
 * Gera docs/legal/*.md a partir dos textos usados pelo app
 * (src/content/legal/*.ts), para a revisão jurídica. Fonte única: o app.
 * Com --check, só confere se os arquivos estão atualizados.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { privacyV1 } from '../src/content/legal/privacy-v1.ts';
import { termsV1 } from '../src/content/legal/terms-v1.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  ['docs/legal/termos-v1.md', termsV1],
  ['docs/legal/privacidade-v1.md', privacyV1],
];

let stale = false;
for (const [rel, content] of files) {
  const target = path.join(root, rel);
  if (process.argv.includes('--check')) {
    const current = await readFile(target, 'utf8').catch(() => '');
    if (current !== content) {
      console.error(`${rel} desatualizado. Rode: npm run legal:export`);
      stale = true;
    }
  } else {
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
    console.log('gerado', rel);
  }
}
if (stale) process.exit(1);
