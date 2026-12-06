# Arquitetura — Minha Garagem (Fase 1)

## Visão geral

Um único código Expo/React Native gera:

- **Android**: Development Build (APK), `minSdk 29` (Android 10).
- **Web/PWA**: export estático (`web.output: "static"`), instalável no iPhone pela "Tela de Início".

O Supabase Free é a fonte oficial dos dados a partir da Etapa 2.

```
src/app (telas) → src/features (hooks/estado) → src/services (integrações) → Supabase
                      ↘ src/domain (regras puras, testáveis, sem dependência de fornecedor)
```

## Camadas

| Camada | Pasta | Regra |
|---|---|---|
| Telas | `src/app` | Só apresentação e navegação. Sem chamadas diretas ao banco |
| Funcionalidades | `src/features` | Hooks, estado e orquestração por módulo |
| Domínio | `src/domain` | Regras puras (parser de OCR, placas, hodômetro, lembretes). Sem React e sem Supabase |
| Serviços | `src/services` | Supabase, sessão, OCR, imagem. Atrás de interfaces |
| Tema | `src/theme` | Cores e tokens centralizados |

Regras críticas (hodômetro, posse dos registros, placas) também serão garantidas no banco: RPCs transacionais, constraints, triggers e RLS (Etapa 2).

## Isolamento por plataforma

O Metro resolve as extensões de plataforma: `.web.ts` → `.native.ts` → arquivo base. Convenção do projeto:

- **arquivo base** = implementação web;
- **`.native.ts`** = Android/iOS.

| Serviço | Web (base) | Nativo (`.native.ts`) |
|---|---|---|
| `services/auth/sessionStorage` | `localStorage` | SecureStore + sessão cifrada (AES-GCM) no AsyncStorage |
| `services/ocr/provider` | Tesseract.js (WASM, auto-hospedado) | ML Kit (`modules/mlkit-ocr`) |

Assim, a web não carrega código nativo e o Android não carrega o Tesseract.js, que é importado dinamicamente só no provedor web.

## Navegação

- `src/app/_layout.tsx`: provedores (React Query, Auth) e guardas `Stack.Protected`.
  - Autenticado (sessão real ou pré-visualização de desenvolvimento): `(tabs)` = Garagem, Lembretes e Perfil.
  - Não autenticado: `(auth)/login`.
  - `dev/ocr-spike`: só fora de produção.
- `src/app/index.tsx`: splash → verificação de sessão → Garagem ou Login.
- `src/app/+html.tsx`: HTML raiz da web (PWA, meta tags Apple, CSP).

## Módulo nativo local

`modules/mlkit-ocr` é um módulo Expo (Kotlin), descoberto pelo autolinking (pasta padrão `modules/`). Ele usa o ML Kit Text Recognition v2 (latino) com modelo via Google Play Services, o que mantém o APK menor. Detalhes em [OCR.md](OCR.md).

## Fora do escopo da Fase 1

Marketplace, vendas, financiamento, oficinas parceiras, campanhas e integração comercial com o Balcão da Moto. Nenhuma tela, rota, tabela ou endpoint foi criado para eles.
