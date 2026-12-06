# Web / PWA (decisão D14)

O mesmo código Expo Router gera a versão web, que pode ser instalada no iPhone como um app ("Adicionar à Tela de Início").

## Build

```bash
npm run build:web      # copia os arquivos do OCR e gera dist/ (export estático)
npm run test:web-smoke # build + testes no Chromium (rotas, manifest, meta tags, OCR)
```

## PWA mínimo (Fase 1)

- `public/manifest.webmanifest`: `display: standalone`, cores da marca e ícones 192/512 + *maskable*.
- `src/app/+html.tsx`:
  - `apple-touch-icon` (180 px), `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-mobile-web-app-title`;
  - `viewport-fit=cover` com áreas seguras, para tela cheia no iPhone;
  - `theme-color` e `lang="pt-BR"`.
- **Sem service worker e sem modo offline** nesta fase.
- Ícones gerados de `assets/brand/` por `npm run brand:generate`.

## Segurança (CSP)

No build de produção, o `+html.tsx` adiciona uma Content-Security-Policy:

- scripts só do próprio site, mais `wasm-unsafe-eval` e `blob:` (exigidos pelo OCR em WebAssembly) e o hash do script fixo de hidratação do Expo Router;
- rede limitada ao próprio site e ao Supabase;
- `object-src 'none'`.

O teste web-smoke falha se houver violação de CSP no console.

## Hospedagem (custo zero, sem DNS por enquanto)

1. **Expo Hosting Free (testes imediatos)**: `npx eas-cli@latest deploy` publica `dist/` numa URL pública do Expo.
   - Exige conta Expo gratuita e `EXPO_TOKEN`, guardado **só como segredo** (nunca no repositório).
   - O plano gratuito não aceita domínio próprio.
2. **Cloudflare Pages Free (depois)**: `garagem.balcaodamoto.com.br`. **Nenhuma alteração de DNS** sem aviso prévio e autorização do proprietário.

As duas convivem. As URLs de cada uma precisam constar em "Site URL / Redirect URLs" do Supabase Auth (Etapa 3).

## Como instalar no iPhone

1. Abrir o link público no **Safari**.
2. Tocar em **Compartilhar** → **Adicionar à Tela de Início**.
3. Abrir pelo ícone "Garagem": o app abre em tela cheia, sem a barra do navegador.

## Limitações na web e no iPhone

- **Notificações**: não são enviadas no PWA do iPhone nesta fase. Os lembretes ficam sempre visíveis dentro do app, e a tela de Lembretes avisa o usuário web.
- **Sessão**: fica no `localStorage`. O iOS pode limpar dados de sites; nesse caso basta entrar de novo (ver [SESSION.md](SESSION.md)).
- **OCR**: Tesseract.js, mais lento e menos preciso que o ML Kit (ver [OCR.md](OCR.md)).
- **Placas**: sempre digitadas. OCR de placa não faz parte da Fase 1.
