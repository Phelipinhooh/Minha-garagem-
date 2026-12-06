import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { ReactNode } from 'react';

/**
 * HTML raiz da versão web/PWA (renderização estática). Roda só no Node,
 * durante o build: sem acesso ao DOM.
 *
 * PWA mínimo (Fase 1): manifest, ícones e meta tags Apple para o atalho da
 * Tela de Início abrir em tela cheia. Sem service worker e sem offline.
 */
const BRAND_BACKGROUND = '#131C2F';

// CSP aplicada no build de produção (o servidor de desenvolvimento usa eval para recarga).
// - 'wasm-unsafe-eval' + blob: são necessários para o OCR local (Tesseract.js em WebAssembly).
// - connect-src limita a rede ao próprio site e ao Supabase (blob:/data: para o OCR local).
// - O hash autoriza apenas o script inline fixo de hidratação do Expo Router
//   ("globalThis.__EXPO_ROUTER_HYDRATE__=true;"); o teste web-smoke detecta se ele mudar.
const EXPO_ROUTER_HYDRATE_HASH = "'sha256-67fhrP0+BkBqmgGGXTtgiVO/9EQs3QruYNU/7fnRkI8='";
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'wasm-unsafe-eval' blob: ${EXPO_ROUTER_HYDRATE_HASH}`,
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data: https://*.supabase.co wss://*.supabase.co http://127.0.0.1:54321 http://localhost:54321",
  "img-src 'self' data: blob: https://*.supabase.co http://127.0.0.1:54321 http://localhost:54321",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const ROOT_CSS = [
  `html, body { background-color: ${BRAND_BACKGROUND}; }`,
  'html, body, #root { width: 100%; margin: 0; padding: 0; }',
  'html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }',
  'body { overscroll-behavior: none; }',
  '@supports (height: 100dvh) { body, #root { height: 100dvh; } }',
].join('\n');

export default function Root({ children }: { children: ReactNode }) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  const isProductionBuild = process.env.NODE_ENV === 'production';

  return (
    <html lang="pt-BR" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        {isProductionBuild ? <meta httpEquiv="Content-Security-Policy" content={CONTENT_SECURITY_POLICY} /> : null}
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, shrink-to-fit=no"
        />
        <meta name="description" content="Histórico de manutenção e lembretes dos seus veículos." />
        <meta name="theme-color" content={BRAND_BACKGROUND} />

        {/* PWA */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />

        {/* iPhone: "Adicionar à Tela de Início" abre em tela cheia, com ícone próprio */}
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Garagem" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="format-detection" content="telephone=no" />

        <ScrollViewStyleReset />
        <style
          // Depois do reset do Expo: raiz em largura total e altura da janela visível
          // (100dvh acompanha as barras do Safari e a tela cheia do app da Tela de
          // Início); fundo da marca atrás das áreas seguras; sem aumento automático de
          // fonte nem "elástico" da página no iOS.
          dangerouslySetInnerHTML={{ __html: ROOT_CSS }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
