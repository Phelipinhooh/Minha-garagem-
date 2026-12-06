import { AppError } from '@/services/errors';

import type { ImageSource, PickedRawImage } from './pickImage';

export type { ImageSource, PickedRawImage } from './pickImage';

/**
 * Seletor de foto da web/PWA, feito para o Safari do iPhone.
 *
 * O expo-image-picker cria um <input type=file> com display:none a cada uso e o
 * aciona com um clique sintético (dispatchEvent): o Safari do iOS ignora e nada
 * abre. Aqui:
 * - um único <input> fica no documento, apenas invisível (não display:none);
 * - é aberto com input.click() no mesmo toque do usuário (chame pickImage
 *   direto no onPress, antes de qualquer `await`);
 * - o value é limpo antes de abrir: escolher a mesma foto de novo dispara change;
 * - galeria sem `capture` (o iPhone oferece fototeca, câmera e arquivos);
 *   câmera com capture="environment";
 * - se o usuário fechar sem escolher, o iOS pode não avisar (evento cancel): a
 *   promessa anterior é encerrada como "cancelada" ao abrir de novo, então
 *   nenhuma tela fica presa esperando.
 */
let input: HTMLInputElement | null = null;
let pending: ((file: File | null) => void) | null = null;

function settle(file: File | null) {
  const resolve = pending;
  pending = null;
  resolve?.(file);
}

function getInput(): HTMLInputElement {
  if (input?.isConnected) return input;
  const el = document.createElement('input');
  el.type = 'file';
  el.accept = 'image/*';
  el.setAttribute('data-testid', 'image-picker-input');
  el.setAttribute('aria-hidden', 'true');
  el.tabIndex = -1;
  Object.assign(el.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: '1px',
    height: '1px',
    opacity: '0',
    pointerEvents: 'none',
  });
  el.addEventListener('change', () => {
    settle(el.files?.[0] ?? null);
    el.value = '';
  });
  el.addEventListener('cancel', () => settle(null));
  document.body.appendChild(el);
  input = el;
  return el;
}

function imageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new AppError('Não foi possível abrir esta imagem. Escolha uma foto JPG ou PNG.', 'image_unreadable'));
    img.src = uri;
  });
}

export function pickImage(source: ImageSource): Promise<PickedRawImage | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const el = getInput();
  settle(null); // uma escolha anterior sem resposta do navegador conta como cancelada
  if (source === 'camera') el.setAttribute('capture', 'environment');
  else el.removeAttribute('capture');
  el.value = '';
  const chosen = new Promise<File | null>((resolve) => {
    pending = resolve;
  });
  el.click(); // síncrono, ainda dentro do toque do usuário
  return chosen.then(async (file) => {
    if (!file) return null;
    if (file.type && !file.type.startsWith('image/')) {
      throw new AppError('Escolha uma imagem (foto da nota).', 'image_unreadable');
    }
    const uri = URL.createObjectURL(file);
    try {
      const { width, height } = await imageSize(uri);
      return { uri, width, height };
    } catch (error) {
      URL.revokeObjectURL(uri);
      throw error;
    }
  });
}
