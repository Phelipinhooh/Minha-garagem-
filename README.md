# Minha Garagem

Aplicativo de gestão pessoal de veículos e manutenção: garagem com vários veículos, registro de manutenções com leitura da nota fiscal **no próprio aparelho** (OCR), histórico e lembretes.

Fase 1 (MVP), em desenvolvimento por etapas. Um único código atende **Android** (Development Build) e **web/PWA** (iPhone pela "Tela de Início").

> **Salvaguardas desta fase:** custo zero (somente planos gratuitos), nenhuma alteração de DNS, nenhuma publicação em lojas, somente dados sintéticos e nenhum segredo no repositório.

## Stack

- Expo SDK 58 + React Native 0.88 + Expo Router (rotas em `src/app/`) + TypeScript 6
- Supabase Free (PostgreSQL, Auth, Storage, RLS), a partir da Etapa 2
- OCR no aparelho: Google ML Kit no Android (módulo local `modules/mlkit-ocr`) e Tesseract.js (WebAssembly) na web
- TanStack Query, React Hook Form e Zod

## Requisitos

- Node.js 22+ e npm
- Para Android: conta Expo gratuita (EAS Build) ou Android Studio local
- Docker, para o Supabase local (banco, Auth e Storage em desenvolvimento e testes)

## Configuração

```bash
npm install
cp .env.example .env   # preencha localmente; o .env nunca é versionado
```

| Variável | Descrição |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | URL do projeto Supabase (homologação) ou do Supabase local |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Chave **pública** anon/publishable. Nunca a `service_role` |
| `EXPO_PUBLIC_APP_ENV` | `development`, `staging` ou `production` |

Sem Supabase configurado, o app abre em modo de **pré-visualização** (só fora de produção), útil para revisar a navegação.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run web` | Servidor de desenvolvimento web |
| `npm start` | Servidor de desenvolvimento (Dev Build Android) |
| `npm run build:web` | Gera o build estático da web/PWA em `dist/` |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Testes unitários (Jest) |
| `npm run test:web-smoke` | Build web + teste de fumaça no Chromium (Playwright do ambiente), incluindo o OCR com notas fictícias |
| `npm run test:web-auth` | Build web de produção apontando para o Supabase local + E2E de cadastro, login, recuperação de senha, perfil, consentimentos e exportação |
| `npm run test:web-maintenance` | Build web de produção contra o Supabase local + E2E de Manutenções (OCR da nota fictícia, revisão, itens, hodômetro, retroativa, tipo personalizado, garantia, histórico, edição, exclusão) |
| `npm run test:web-history` | Build de produção contra o Supabase local + E2E do Histórico (filtros, persistência, dados do OCR, correção auditada do km) |
| `npm run test:web-reminders` | Build de produção contra o Supabase local + E2E de Lembretes (data, km, ambos, status, concluir, editar, excluir, hodômetro, limitação no web) |
| `npm run test:web-iphone` | Build de pré-visualização + fluxo do iPhone 13 (Safari e tela cheia com áreas seguras): layout das abas e seletor de fotos do teste de OCR. `IPHONE_BASE_URL=<url>` roda contra um deploy |
| `npm run test:web-garage` | Build web de produção contra o Supabase local + E2E da Garagem (catálogo, manual, foto fictícia, km, edição, exclusão) |
| `npm run legal:export` | Regenera `docs/legal/*.md` a partir dos textos do app (`--check` só confere) |
| `npm run brand:generate` | Regenera ícones, splash e imagens do PWA a partir de `assets/brand/` |
| `npm run ocr:setup` | Copia os arquivos do Tesseract.js para `public/ocr` (o build web já roda isso) |
| `npm run db:start` / `db:stop` | Sobe/para o Supabase local (Docker) |
| `npm run db:test` | Banco do zero + seed idempotente + pgTAP + integração pela API (ver [docs/DATABASE.md](docs/DATABASE.md)) |
| `npm run db:reset` | Recria o banco local (migrations + seed) |
| `npm run db:types` | Regenera `src/types/database.ts` a partir do schema |
| `npm run seed:build` | Gera `supabase/seed.sql` a partir dos JSON versionados |
| `npm run usage:check` | Uso do banco e do Storage com alerta a 70% dos limites gratuitos |

Publicar a web de homologação no Expo Hosting Free: veja [docs/WEB-PWA.md](docs/WEB-PWA.md#deploy-de-homologação-expo-hosting-free). URL pública: https://minha-garagem.expo.app.

Build Android (APK interno, sem loja): `npx eas-cli@latest build --profile development --platform android`.

## Estrutura

```
src/app/          rotas (Expo Router)
src/components/   componentes de interface
src/features/     lógica por módulo (auth, ...)
src/domain/       regras puras e testáveis (parser de OCR, placas, ...)
src/services/     integrações (Supabase, sessão, OCR, imagem)
src/theme/        cores e tokens (nunca use cores direto nas telas)
src/types/        tipos gerados do banco (npm run db:types)
supabase/         migrations, seed versionado, testes pgTAP, config local
modules/mlkit-ocr módulo Expo local (Android) com ML Kit
scripts/          geração de ícones, notas fictícias, assets de OCR
tests/            unit e integração (Jest), e2e (Playwright), utils (placas fictícias), fixtures sintéticos
docs/             arquitetura, infraestrutura, PWA, OCR, sessão, decisões
```

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Infraestrutura gratuita e limites](docs/INFRASTRUCTURE.md)
- [Web/PWA](docs/WEB-PWA.md)
- [OCR](docs/OCR.md)
- [Sessão persistente](docs/SESSION.md)
- [Banco de dados](docs/DATABASE.md)
- [Lembretes e notificações](docs/NOTIFICATIONS.md)
- [Placas](docs/PLATES.md)
- [LGPD](docs/LGPD.md) e textos jurídicos v1 em [docs/legal](docs/legal)
- [Decisões aprovadas](docs/DECISIONS.md)

## Status das etapas

| Etapa | Situação |
|---|---|
| 0. Planejamento | Aprovado (revisão 2) |
| 1. Fundação | Concluída; aguarda validação no iPhone e no Android (P2) |
| 2. Banco | Concluída (Supabase local) |
| 3. Auth e perfil | Concluída (Supabase local); exclusão de conta aguarda o P3 |
| 4. Garagem | Concluída e aprovada |
| 5. Manutenções | Concluída e aprovada (Supabase local) |
| Web de homologação | No ar: https://minha-garagem.expo.app **com o Supabase de homologação** (P3, deploy `enji4fzsf2`, 2026-12-06 19:59 UTC): é preciso criar conta; a pré-visualização sem backend saiu deste build |
| 6. Histórico | Concluída (Supabase local) |
| 7. Lembretes | **Aprovada** (commit `6958377`); pronta no Supabase de homologação. Notificação em aparelho Android real ainda não testada |
| 8 e 9 | Pendentes |
