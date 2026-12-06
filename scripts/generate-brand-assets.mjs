#!/usr/bin/env node
/**
 * Gera todos os ícones e imagens de marca a partir de duas fontes:
 *   - assets/brand/logo-source.png  (logotipo provisório completo, 1024x1024)
 *   - assets/brand/house.svg        (casa em vetor, sem texto)
 *
 * Quando o logotipo definitivo chegar, substitua as fontes e rode:
 *   npm run brand:generate
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const p = (...parts) => path.join(root, ...parts);

// Cores medidas no arquivo do logotipo (ver src/theme/colors.ts).
const BG_FROM = '#111A2D';
const BG_TO = '#1C2739';
const BG_SOLID = '#131C2F';
const CORNER_RADIUS = 220; // raio dos cantos do logotipo em 1024 px

const logo = p('assets/brand/logo-source.png');
const houseSvg = await readFile(p('assets/brand/house.svg'));

const gradientSquare = (size) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${BG_FROM}"/><stop offset="1" stop-color="${BG_TO}"/>
      </linearGradient></defs>
      <rect width="${size}" height="${size}" fill="url(#g)"/>
    </svg>`,
  );

const roundedMask = (size, radius) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect x="4" y="4" width="${size - 8}" height="${size - 8}" rx="${radius}" ry="${radius}" fill="#fff"/>
    </svg>`,
  );

/** Logotipo com os cantos brancos removidos (transparentes). */
async function logoRounded() {
  return sharp(logo)
    .ensureAlpha()
    .composite([{ input: roundedMask(1024, CORNER_RADIUS), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/** Logotipo em quadrado cheio, sem transparência (ícone de app). */
async function logoFullSquare(size) {
  const rounded = await logoRounded();
  const full = await sharp(gradientSquare(1024))
    .composite([{ input: rounded }])
    .flatten({ background: BG_SOLID })
    .png()
    .toBuffer();
  return sharp(full).resize(size, size).png().toBuffer();
}

/** Casa (sem texto) centralizada ocupando `scale` da largura. */
async function houseOn(size, scale, background) {
  const houseWidth = Math.round(size * scale);
  const house = await sharp(houseSvg, { density: 600 }).resize({ width: houseWidth }).png().toBuffer();
  const meta = await sharp(house).metadata();
  const base = background
    ? sharp(gradientSquare(size))
    : sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const out = base.composite([
    {
      input: house,
      left: Math.round((size - meta.width) / 2),
      top: Math.round((size - meta.height) / 2),
    },
  ]);
  return (background ? out.flatten({ background: BG_SOLID }) : out).png().toBuffer();
}

async function write(buffer, ...parts) {
  const file = p(...parts);
  await mkdir(path.dirname(file), { recursive: true });
  await sharp(buffer).png({ compressionLevel: 9 }).toFile(file);
  console.log('gerado', path.relative(root, file));
}

// Ícone principal (Expo/iOS) e PWA em quadrado cheio.
await write(await logoFullSquare(1024), 'assets/icon.png');
await write(await logoFullSquare(512), 'public/icons/icon-512.png');
await write(await logoFullSquare(192), 'public/icons/icon-192.png');
await write(await logoFullSquare(180), 'public/icons/apple-touch-icon.png');

// Maskable (PWA Android): só a casa, dentro da zona segura (~80% central).
await write(await houseOn(512, 0.56, true), 'public/icons/maskable-512.png');

// Android adaptativo: primeiro plano transparente (zona segura 66%), fundo sólido, monocromático.
await write(await houseOn(1024, 0.5, false), 'assets/android-icon-foreground.png');
await write(
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: BG_SOLID } }).png().toBuffer(),
  'assets/android-icon-background.png',
);
{
  const fg = await houseOn(1024, 0.5, false);
  const alpha = await sharp(fg).extractChannel('alpha').toBuffer();
  const mono = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#FFFFFF' } })
    .joinChannel(alpha)
    .png()
    .toBuffer();
  await write(mono, 'assets/android-icon-monochrome.png');
}

// Splash: logotipo completo com cantos arredondados, sobre fundo escuro configurado no app.
await write(await sharp(await logoRounded()).resize(768, 768).png().toBuffer(), 'assets/splash-icon.png');

// Favicon e marca usada dentro do app (casa sem texto, fundo transparente).
await write(await houseOn(48, 0.9, false), 'assets/favicon.png');
for (const [suffix, size] of [['', 160], ['@2x', 320], ['@3x', 480]]) {
  await write(
    await sharp(houseSvg, { density: 600 }).resize({ width: size }).png().toBuffer(),
    `assets/brand/house${suffix}.png`,
  );
}
