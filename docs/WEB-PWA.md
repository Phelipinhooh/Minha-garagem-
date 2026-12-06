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

1. **Expo Hosting Free (testes imediatos)**: **no ar** em **https://minha-garagem.expo.app** (ver "Deploy de homologação" abaixo).
   - O plano gratuito não aceita domínio próprio.
2. **Cloudflare Pages Free (depois)**: `garagem.balcaodamoto.com.br`. **Nenhuma alteração de DNS** sem aviso prévio e autorização do proprietário.

As duas convivem. As URLs de cada uma precisam constar em "Site URL / Redirect URLs" do Supabase Auth (Etapa 3).

## Deploy de homologação (Expo Hosting Free)

- **URL pública:** https://minha-garagem.expo.app. Cada deploy também tem uma URL fixa própria, `minha-garagem--<id>.expo.app`.
- **Projeto Expo:** `@phelipinhoohs-team/minha-garagem` (id `d5969745-702b-4f24-9397-0d5334c699a1`). O dono e o id ficam em `app.config.ts`; são identificadores públicos, não segredos.
- **Plano Free:** sem cartão, sem domínio próprio, sem DNS.

### Modo de pré-visualização ligado neste build (decisão do proprietário)

Este é um build de **homologação/teste**, gerado com `EXPO_PUBLIC_APP_ENV=staging` e **sem** as variáveis do Supabase. Por isso a tela de login mostra o botão **"Explorar a navegação (pré-visualização)"**.

- **Objetivo:** o proprietário navega pelas telas no iPhone antes de o backend de homologação existir (P3).
- **Regra no código** (`AuthProvider`): a pré-visualização aparece só quando o Supabase **não** está configurado **e** o ambiente **não** é `production`.
- **Consequências:**
  - Um build de produção nunca mostra a pré-visualização.
  - Quando a homologação receber as variáveis do Supabase, a pré-visualização some sozinha.
- **O que a pré-visualização faz:** mostra as abas (Garagem vazia, Lembretes, Perfil) e a tela de teste do OCR com nota **fictícia**.
- **O que não faz:** não cria conta, não salva dados e não acessa banco algum. Nenhum dado real.

### Como publicar de novo

```bash
EXPO_PUBLIC_APP_ENV=staging npm run build:web      # sem EXPO_PUBLIC_SUPABASE_* no ambiente/.env
npx eas-cli@latest deploy --prod --non-interactive
```

- **Credencial:** o `EXPO_TOKEN` nunca fica no repositório.
  - Nas sessões em nuvem, ele é um *network secret* do ambiente, e o proxy o injeta nas chamadas para `*.expo.dev`. O `eas-cli` só precisa de um valor fictício em `EXPO_TOKEN` para aceitar rodar.
  - Na máquina do proprietário, basta `eas login`.
- **Rede do ambiente em nuvem:** liberados só os hosts exatos `eas.expo.app` (upload do deploy) e `minha-garagem.expo.app` (verificação).

### Verificação

```bash
SMOKE_BASE_URL=https://minha-garagem.expo.app node tests/e2e/web-smoke.mjs
```

Roda os mesmos testes de fumaça do build local, agora contra a URL pública:
- a raiz redireciona para `/login`;
- manifest, ícones, meta tags Apple e CSP;
- as abas da pré-visualização;
- OCR das duas notas fictícias;
- **nenhuma requisição fora do site**: o worker, o WASM e o `por.traineddata` do Tesseract.js são servidos pelo próprio deploy.

## Como instalar no iPhone

1. Abrir o link público no **Safari**.
2. Tocar em **Compartilhar** → **Adicionar à Tela de Início**.
3. Abrir pelo ícone "Garagem": o app abre em tela cheia, sem a barra do navegador.

## Limitações na web e no iPhone

- **Notificações**: não são enviadas no PWA do iPhone nesta fase. Os lembretes ficam sempre visíveis dentro do app, e a tela de Lembretes avisa o usuário web.
- **Sessão**: fica no `localStorage`. O iOS pode limpar dados de sites; nesse caso basta entrar de novo (ver [SESSION.md](SESSION.md)).
- **OCR**: Tesseract.js, mais lento e menos preciso que o ML Kit (ver [OCR.md](OCR.md)).
- **Placas**: sempre digitadas. OCR de placa não faz parte da Fase 1.
