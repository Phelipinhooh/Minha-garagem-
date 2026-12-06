#!/usr/bin/env node
/**
 * Copia os arquivos do Tesseract.js (worker, núcleo WebAssembly e dados do
 * português) de node_modules para public/ocr, para que o OCR web rode
 * 100% auto-hospedado: nada é baixado de CDN de terceiros e nenhuma imagem
 * sai do aparelho.
 */
import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const out = path.join(root, 'public', 'ocr');

const tesseractDir = path.dirname(require.resolve('tesseract.js/package.json'));
const coreDir = path.dirname(require.resolve('tesseract.js-core/package.json'));
const porDir = path.dirname(require.resolve('@tesseract.js-data/por/package.json'));

const files = [
  [path.join(tesseractDir, 'dist', 'worker.min.js'), 'worker.min.js'],
  // O Tesseract.js escolhe entre estes núcleos conforme o suporte do aparelho (SIMD etc.).
  ...[
    'tesseract-core.wasm.js',
    'tesseract-core-simd.wasm.js',
    'tesseract-core-lstm.wasm.js',
    'tesseract-core-simd-lstm.wasm.js',
    'tesseract-core-relaxedsimd.wasm.js',
    'tesseract-core-relaxedsimd-lstm.wasm.js',
  ].map((name) => [path.join(coreDir, name), path.join('core', name)]),
  // Modelo LSTM inteiro ("best_int"), ~1,4 MB comprimido.
  [path.join(porDir, '4.0.0_best_int', 'por.traineddata.gz'), path.join('lang', 'por.traineddata.gz')],
];

for (const [from, to] of files) {
  const dest = path.join(out, to);
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(from, dest);
  console.log('copiado', path.relative(root, dest));
}
