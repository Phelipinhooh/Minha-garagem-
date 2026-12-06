#!/usr/bin/env node
/**
 * Gera notas fiscais FICTÍCIAS (dados 100% sintéticos) para testar o OCR.
 * Nenhum dado real: emitente, CNPJ, itens e valores são inventados e o
 * documento traz a marcação "DOCUMENTO FICTÍCIO".
 *
 * Saídas:
 *   assets/dev/nota-ficticia.jpg            (nítida, usada no app de desenvolvimento)
 *   tests/fixtures/nota-ficticia-foto.jpg   (simula foto: inclinada, desfocada, com sombra)
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Playwright vem do ambiente (não é dependência do app). Local: npx playwright install chromium.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const SYNTHETIC_INVOICE = {
  issuer: 'OFICINA MODELO FICTICIA LTDA',
  cnpj: '00.000.000/0001-00',
  date: '14/03/2025',
  items: [
    { code: '001', desc: 'OLEO MOTOR 10W40 SINTETICO', qty: '4', unit: '42,50', total: '170,00' },
    { code: '002', desc: 'FILTRO DE OLEO', qty: '1', unit: '38,90', total: '38,90' },
    { code: '003', desc: 'PASTILHA DE FREIO DIANTEIRA', qty: '1', unit: '129,00', total: '129,00' },
    { code: '004', desc: 'MAO DE OBRA REVISAO', qty: '1', unit: '120,00', total: '120,00' },
  ],
  total: '457,90',
};

const html = (inv) => `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin:0; background:#fff; }
  .nota { width: 760px; padding: 36px 40px; font-family: 'DejaVu Sans Mono', monospace; font-size: 22px; color:#111; line-height: 1.5; }
  .c { text-align:center; } .b { font-weight:bold; } hr { border:0; border-top:2px dashed #333; }
  table { width:100%; border-collapse: collapse; font-size: 21px; } td { padding: 2px 0; vertical-align: top; }
  .r { text-align:right; white-space:nowrap; } .tag { border:3px solid #111; padding:6px; margin-top:16px; }
</style></head><body><div class="nota">
  <div class="c b">${inv.issuer}</div>
  <div class="c">CNPJ ${inv.cnpj}</div>
  <div class="c">RUA DOS TESTES, 123 - CIDADE EXEMPLO</div>
  <hr/>
  <div class="c b">RECIBO DE SERVICO</div>
  <div>EMISSAO: ${inv.date} 10:42</div>
  <hr/>
  <table>${inv.items
    .map((i) => `<tr><td>${i.code} ${i.desc} ${i.qty} UN ${i.unit} ${i.total}</td></tr>`)
    .join('')}</table>
  <hr/>
  <div class="b">VALOR TOTAL R$ ${inv.total}</div>
  <div>FORMA PAGAMENTO: CARTAO</div>
  <div class="c tag b">DOCUMENTO FICTICIO - DADOS SINTETICOS PARA TESTE</div>
</div></body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 840, height: 900 }, deviceScaleFactor: 1.5 });
  await page.setContent(html(SYNTHETIC_INVOICE));
  const nota = page.locator('.nota');

  const clean = path.join(root, 'assets', 'dev', 'nota-ficticia.jpg');
  await mkdir(path.dirname(clean), { recursive: true });
  await nota.screenshot({ path: clean, type: 'jpeg', quality: 85 });
  console.log('gerado', path.relative(root, clean));

  // Versão "foto": leve rotação, desfoque, fundo e sombra, para testar robustez.
  await page.setViewportSize({ width: 1000, height: 760 });
  await page.setContent(
    html(SYNTHETIC_INVOICE).replace(
      '<body>',
      `<body style="margin:0;min-height:100vh;background:linear-gradient(135deg,#8a8f98,#5d636c);padding:40px;box-sizing:border-box">
       <div style="transform:rotate(-2.5deg);filter:blur(0.6px) brightness(0.93);box-shadow:12px 18px 30px rgba(0,0,0,.5);display:inline-block;background:#f4f1ea">`,
    ).replace('</body>', '</div></body>'),
  );
  const photo = path.join(root, 'tests', 'fixtures', 'nota-ficticia-foto.jpg');
  await mkdir(path.dirname(photo), { recursive: true });
  await page.screenshot({ path: photo, type: 'jpeg', quality: 70, fullPage: false });
  console.log('gerado', path.relative(root, photo));
} finally {
  await browser.close();
}
