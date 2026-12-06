#!/usr/bin/env node
/**
 * Calibragem do OCR (Tesseract.js, só local). NÃO contém imagens nem gabarito:
 *   node scripts/ocr-calibrate.mjs --dir <pasta com imagens> --truth <json> [--config baseline|pre|...] [--dump]
 * O gabarito (por nome de arquivo) tem { date, total, issuer, cnpj, kind } e fica fora do repositório.
 * Imprime só acerto/erro por campo (sem valores), e com --dump o texto lido (uso local).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Permite importar os módulos TS puros do app (imports sem extensão) direto no Node.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (s.startsWith('.')) return next(s + '.ts', c); throw e; } }`));
const { createWorker, OEM, PSM } = require('tesseract.js');
const sharp = require('sharp');

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] === undefined ? true : all[i + 1]] : [])).filter((e) => e.length));
const dir = args.dir;
const truth = JSON.parse(fs.readFileSync(args.truth, 'utf8'));
const configs = String(args.config ?? 'baseline').split(',');

const { preprocessGray } = await import('../src/domain/ocr/imageOps.ts').catch(() => ({ preprocessGray: null }));
const { parseInvoice } = await import('../src/domain/ocr/parseInvoice.ts');
const { parseDocument, mergeDocuments } = await import('../src/domain/ocr/parseDocument.ts');

async function prepare(file, cfg) {
  let img = sharp(file).rotate();
  if (cfg === 'baseline') return img.jpeg().toBuffer();
  const meta = await img.metadata();
  const target = Number(args.size ?? 2000);
  const scale = Math.max(1, target / Math.max(meta.width, meta.height));
  img = img.resize(Math.round(meta.width * scale), Math.round(meta.height * scale), { kernel: 'lanczos3' }).greyscale();
  if (cfg === 'gray') return img.png().toBuffer();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const out = preprocessGray(new Uint8Array(data), info.width, info.height, { binarize: cfg.includes('bin') });
  return sharp(Buffer.from(out), { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
}

const psmFor = (cfg) => (cfg.includes('block') ? PSM.SINGLE_BLOCK : cfg.includes('sparse') ? PSM.SPARSE_TEXT : PSM.AUTO);

const worker = await createWorker('por', OEM.LSTM_ONLY, { langPath: path.join(root, 'public/ocr/lang'), gzip: true, cachePath: '/tmp' });
const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
for (const cfg of configs) {
  const base = cfg.split('+')[0];
  console.log(`\n=== config: ${cfg}`);
  let hit = { date: 0, total: 0, issuer: 0, cnpj: 0 };
  let n = { date: 0, total: 0, issuer: 0, cnpj: 0 };
  const oh = {}; const on = {};
  for (const f of files) {
    const t = truth[f];
    if (!t) continue;
    await worker.setParameters({ tessedit_pageseg_mode: psmFor(cfg) });
    const started = Date.now();
    let data;
    let draft;
    if (cfg.startsWith('multi')) {
      // várias passadas (modo de página/pré-processamento) e fusão por campo
      const passes = [['gray', PSM.AUTO], ['gray', PSM.SINGLE_BLOCK], ['pre-bin', PSM.SPARSE_TEXT]];
      const texts = [];
      const drafts = [];
      for (const [pc, psm] of passes) {
        await worker.setParameters({ tessedit_pageseg_mode: psm });
        const r = await worker.recognize(await prepare(path.join(dir, f), pc));
        texts.push(r.data.text);
        drafts.push(parseDocument(r.data.text));
      }
      data = { text: texts.join('\n') };
      draft = mergeDocuments(drafts);
    } else {
      const buf = await prepare(path.join(dir, f), base);
      data = (await worker.recognize(buf)).data;
      draft = parseDocument(data.text);
    }
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    const digits = (s) => String(s ?? '').replace(/\D/g, '');
    const res = {
      date: t.date ? draft.date === t.date : null,
      total: t.total != null ? draft.totalAmount === t.total : null,
      issuer: t.issuer ? (draft.issuerName ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').includes(t.issuer.toUpperCase().replace(/[^A-Z0-9]/g, '')) : null,
      cnpj: t.cnpj ? digits(draft.cnpj) === digits(t.cnpj) : null,
    };
    // Nível do OCR (independe do parser): o valor esperado aparece no texto lido?
    const flat = data.text.replace(/\s+/g, ' ');
    const brDate = t.date ? t.date.split('-').reverse().join('/') : null;
    const money = t.total != null ? t.total.toFixed(2).replace('.', ',') : null;
    const ocr = {
      date: brDate ? flat.includes(brDate) : null,
      total: money ? new RegExp(`(^|[^\\d])${money.replace(',', '[,.] ?')}($|[^\\d])`).test(flat) : null,
      cnpj: t.cnpj ? data.text.replace(/\D/g, '').includes(t.cnpj) : null,
    };
    for (const k of Object.keys(ocr)) if (ocr[k] !== null) { on[k] = (on[k] ?? 0) + 1; if (ocr[k]) oh[k] = (oh[k] ?? 0) + 1; }
    for (const k of Object.keys(res)) if (res[k] !== null) { n[k]++; if (res[k]) hit[k]++; }
    const mark = (v) => (v === null ? '-' : v ? 'ok' : 'X');
    console.log(`${f.padEnd(8)} ${t.kind.padEnd(8)} data:${mark(res.date).padEnd(2)} total:${mark(res.total).padEnd(2)} emit:${mark(res.issuer).padEnd(2)} cnpj:${mark(res.cnpj).padEnd(2)} chave:${draft.accessKey ? (draft.accessKeyValid ? 'valida' : 'invalida') : '-'} itens:${draft.items.length} ${secs}s`);
    if (args.ctx && money) console.log(data.text.split('\n').filter((l) => l.includes(money.slice(0,-3)) || /TOTAL|PAGAR/i.test(l)).map((l) => '   ~ ' + l).join('\n'));
    if (args.dump) console.log(data.text.split('\n').map((l) => '   | ' + l).join('\n'));
  }
  console.log(`texto contém: ` + Object.keys(on).map((k) => `${k} ${oh[k] ?? 0}/${on[k]}`).join('  '));
  console.log(`parser acerta: ` + Object.keys(hit).map((k) => `${k} ${hit[k]}/${n[k]}`).join('  '));
}
await worker.terminate();
