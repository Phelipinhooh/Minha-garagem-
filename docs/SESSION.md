# Sessão persistente (decisão D4)

Objetivo: o usuário permanece logado ao fechar o app, reiniciar o aparelho ou voltar dias depois. A sessão só termina em "Sair", em revogação, em exclusão da conta ou por motivo de segurança.

## Implementação

- `src/services/supabase/client.ts`: `persistSession: true`, `autoRefreshToken: true` e `detectSessionInUrl: false` (sem `lock`: o supabase-js 2.120 já coordena a renovação).
- `src/features/auth/AuthProvider.tsx`:
  - restaura a sessão na abertura e escuta `onAuthStateChange`;
  - no nativo, liga e desliga a renovação automática conforme o app entra e sai do primeiro plano;
  - na web, o supabase-js já acompanha a visibilidade da aba.
- Falha de rede **não** desloga: a sessão local é mantida e renovada depois.

## Armazenamento

| Plataforma | Onde | Proteção |
|---|---|---|
| Android | Chave AES-256 no **SecureStore** (Keystore). Sessão **cifrada com AES-GCM** (`expo-crypto`) no AsyncStorage | Nenhum token em texto puro no AsyncStorage |
| Web/PWA | `localStorage` do navegador (variação aprovada da D4) | CSP no `+html.tsx`, nenhum HTML injetado |

Arquivos: `src/services/auth/sessionStorage.native.ts` e `src/services/auth/sessionStorage.ts`.

## Riscos conhecidos

- **iOS/PWA**: o sistema pode limpar dados de sites. Apps adicionados à Tela de Início costumam ser preservados. Se acontecer, o usuário só precisa entrar de novo; os dados ficam no Supabase.
- **Android**: se o blob cifrado ficar inválido (por exemplo, a chave foi trocada), ele é descartado e o app pede novo login.
