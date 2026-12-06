#!/usr/bin/env node
/**
 * Gera tests/fixtures/veiculo-ficticio.jpg: ilustração sintética de um carro
 * (desenho vetorial, sem placa), grande o bastante (2400x1800) para testar a
 * redução e a compressão da foto no aparelho. Nenhuma foto real.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'tests', 'fixtures', 'veiculo-ficticio.jpg');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1800" viewBox="0 0 240 180">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc9f0"/><stop offset="1" stop-color="#e8f2fb"/></linearGradient>
    <linearGradient id="body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f66837"/><stop offset="1" stop-color="#c2412a"/></linearGradient>
  </defs>
  <rect width="240" height="180" fill="url(#sky)"/>
  <rect y="120" width="240" height="60" fill="#5f6b7a"/>
  <rect y="138" width="240" height="3" fill="#e7e8ea"/>
  <path d="M40 112 L58 86 Q64 78 76 78 L150 78 Q162 78 170 86 L190 104 L206 108 Q214 110 214 118 L214 126 L30 126 L30 118 Q30 112 40 112 Z" fill="url(#body)"/>
  <path d="M66 88 L76 82 L110 82 L110 104 L56 104 Z" fill="#cfe6f7"/>
  <path d="M116 82 L148 82 L170 104 L116 104 Z" fill="#cfe6f7"/>
  <circle cx="72" cy="126" r="16" fill="#1c2739"/><circle cx="72" cy="126" r="7" fill="#c4c9d2"/>
  <circle cx="176" cy="126" r="16" fill="#1c2739"/><circle cx="176" cy="126" r="7" fill="#c4c9d2"/>
  <rect x="200" y="112" width="10" height="5" rx="1" fill="#fff4c2"/>
  <text x="120" y="30" font-family="sans-serif" font-size="12" text-anchor="middle" fill="#1c2739">VEÍCULO FICTÍCIO — TESTE</text>
</svg>`;

await sharp(Buffer.from(svg)).jpeg({ quality: 95 }).toFile(out);
console.log(`gerado ${path.relative(root, out)}`);
