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
- **Se o link principal continuar com o build antigo** (os arquivos novos dão 404 em `minha-garagem.expo.app`): promova de novo o mesmo deploy com `npx eas-cli@latest deploy:alias --prod --id <id> --non-interactive`. Em 2026-12-06 a primeira promoção não mudou o alias, e a segunda, com o mesmo id, resolveu.
- **Conferência de qual build está no ar:** compare o `entry-<hash>.js` do HTML público com o de `dist/_expo/static/js/web/`.

### Histórico de deploys

| Data | Deploy | Conteúdo |
|---|---|---|
| 2026-12-06 | primeiro deploy (`eb17ef1`) | Etapas 1–4, pré-visualização |
| 2026-12-06 | `docxjhf451` (`a54a500`) | Correção de layout e do seletor de fotos do iPhone; inclui o código da Etapa 5 (sem backend na pré-visualização). `test:web-iphone` e `web-smoke` passaram contra a URL pública |
| 2026-12-06 19:59 UTC | `enji4fzsf2` (`6958377` + scripts P3) | **Primeiro build com o Supabase de homologação** (staging; sem pré-visualização, exige conta). Inclui as Etapas 6 e 7. `test:web-iphone` em modo com login (`IPHONE_LOGIN=1`, 6 passos de layout) passou contra a URL pública; o teste do seletor de fotos/OCR só existe na pré-visualização e ficou coberto pelo E2E local |
| 2026-12-06 16:10 UTC | `0a3o33u7sk` (`97be0c3`) | Nova leitura de OCR (pré-processamento, passadas múltiplas, leitura por tipo de documento); inclui a Etapa 6 (sem backend na pré-visualização). `test:web-iphone` (8 passos) e `web-smoke` passaram contra a URL pública |

### Verificação

```bash
SMOKE_BASE_URL=https://minha-garagem.expo.app node tests/e2e/web-smoke.mjs
IPHONE_BASE_URL=https://minha-garagem.expo.app node tests/e2e/web-iphone.mjs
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

## iPhone: tela cheia, áreas seguras e seletor de fotos

Bugs encontrados no teste do proprietário (Safari e app da Tela de Início) e as regras que ficaram:

- **Áreas seguras.** Na web, o Expo Router fornece áreas seguras sempre zeradas, para não atrapalhar a hidratação. Com `viewport-fit=cover` e a barra `black-translucent`, o cabeçalho ficava sob a barra de status e as abas sob o indicador inferior. Correções:
  - `AppSafeAreaProvider` (`src/components/ui/AppSafeAreaProvider.web.tsx`) mede `env(safe-area-inset-*)` de verdade;
  - o `Screen` só aplica a borda de cima quando não há cabeçalho e a de baixo quando está fora das abas (`useScreenEdges`), para não somar a área duas vezes;
  - as telas de pilha usam o mesmo cabeçalho escuro das abas, porque o texto da barra de status é branco.
- **Raiz:** `body` e `#root` com `100dvh` e `width: 100%`, sem aumento automático de fonte (`text-size-adjust`) e sem "elástico" (`overscroll-behavior`). Fica em `src/app/+html.tsx`.
- **Abas:** ícone de 22 px e rótulo 12/14 px. Na barra de 48 px, o rótulo de 13 px era cortado.
- **Seletor de fotos.** O `expo-image-picker` web cria um `<input type=file>` com `display:none` e o aciona com um clique sintético, que o Safari do iOS ignora: nada abria. Agora todas as telas usam `pickImage` (`src/services/image/pickImage.web.ts`):
  - um único `<input>` invisível no documento;
  - aberto com `input.click()` no próprio toque;
  - `value` limpo antes de abrir, então a mesma foto pode ser escolhida de novo;
  - galeria sem `capture`, câmera com `capture="environment"`.
  
  **Regra:** chame `pickImage`/`pickCompressedImage` direto no `onPress`, antes de qualquer `await`. A tela só fica "ocupada" depois que há foto escolhida (`onChosen`); assim, fechar o seletor sem escolher, mesmo que o iOS não avise, não deixa botões presos.
- **Teste:** `npm run test:web-iphone` usa o perfil iPhone 13 nos modos Safari e tela cheia (áreas de 47/34 px + `display-mode: standalone`). Também roda contra o site publicado: `IPHONE_BASE_URL=https://minha-garagem.expo.app node tests/e2e/web-iphone.mjs`.

## Limitações na web e no iPhone

- **Notificações**: não são enviadas no PWA do iPhone nesta fase. Os lembretes ficam sempre visíveis dentro do app, e a tela de Lembretes avisa o usuário web (detalhes em [NOTIFICATIONS.md](NOTIFICATIONS.md)).
- **Sessão**: fica no `localStorage`. O iOS pode limpar dados de sites; nesse caso basta entrar de novo (ver [SESSION.md](SESSION.md)).
- **OCR**: Tesseract.js, mais lento e menos preciso que o ML Kit (ver [OCR.md](OCR.md)).
- **Placas**: sempre digitadas. OCR de placa não faz parte da Fase 1.
