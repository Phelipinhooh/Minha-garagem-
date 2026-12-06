# Decisões aprovadas

Planejamento (Etapa 0, revisão 2), aprovado pelo proprietário.

| # | Decisão |
|---|---|
| D1 | Manutenções **retroativas** permitidas: data anterior ao cadastro do veículo, km menor que a 1ª leitura e consistentes entre si. Não alteram o hodômetro atual |
| D2 | SMTP: **Resend Free** via `garagem.balcaodamoto.com.br`. DNS só com o app pronto e aviso prévio. Até lá, confirmação de e-mail desligada na homologação |
| D3 | Confirmação de e-mail e recuperação de senha por **OTP de 6 dígitos** |
| D4 | Sessão nativa: chave no SecureStore + sessão cifrada. Web: `localStorage` |
| D5 | Tabela `odometer_corrections` para correção auditada de km |
| D6 | Marca, modelo e tipo "Outros" manuais em campos de texto do veículo. O catálogo só é gravado pelo sistema |
| D7 | Foto do hodômetro opcional, não guardada por padrão. Foto de veículo ~150 KB. Sem avatar |
| D8 | Ping semanal via GitHub Actions contra a pausa do Supabase Free |
| D9 | Exclusão de conta automática via Edge Function `delete-account` |
| D10 | Acesso e portabilidade: exportação JSON gerada no aparelho |
| D11 | Supabase local (Docker) para desenvolvimento e testes, mais 1 projeto Free de homologação |
| D12 | Somente e-mail e senha (sem login social nesta fase) |
| D13 | Termos e Privacidade redigidos como rascunho v1 "sujeito a revisão jurídica" |
| D14 | Web/PWA instalável, do mesmo código. Expo Hosting Free agora, Cloudflare Pages depois, sem DNS por ora |
| D15 | OCR na web com Tesseract.js no aparelho. Spike no iPhone com meta de ~15 s por foto |

## Decisões técnicas da Etapa 1 (baixo risco, documentadas)

| Decisão | Motivo |
|---|---|
| Rotas em `src/app/` | Padrão da SDK 58 (aprovado) |
| OCR Android por **módulo Expo local** (`modules/mlkit-ocr`) com ML Kit via Google Play Services, no lugar de `@react-native-ml-kit/text-recognition` | O pacote de terceiros embute modelos de cinco alfabetos (APK bem maior) e usa a ponte antiga. O módulo local é enxuto e usa a Expo Modules API |
| AES-GCM do `expo-crypto` (nativo) para cifrar a sessão, no lugar de `aes-js` | Uma dependência a menos, criptografia autenticada, mesmo padrão da D4 |
| Arquivos do Tesseract.js auto-hospedados em `/ocr` | Nenhuma requisição a CDN de terceiros. A imagem nunca sai do aparelho |
| CSP no build web de produção | Reduz o risco de XSS, importante porque a sessão web fica no `localStorage` |
| Modo "pré-visualização" sem backend, só fora de produção e sem Supabase configurado | Permite revisar a navegação no iPhone antes da Etapa 2/3 |

## Decisões técnicas da Etapa 2 (baixo risco, documentadas)

| Decisão | Motivo |
|---|---|
| Supabase local real (Docker + Supabase CLI como devDependency), sem simulação | Funcionou neste ambiente; os testes rodam contra os mesmos serviços da nuvem (Auth, PostgREST, Storage) |
| Testes em pgTAP (`supabase test db`) + integração pela API com Jest | pgTAP cobre regras e RLS no banco; a integração cobre o caminho real do app, concorrência e Storage |
| Invariante única do hodômetro: leituras ordenadas por data com km estritamente crescente | Uma regra só cobre manutenção normal, intermediária, retroativa (D1), edição e correção (D5), sem casos especiais |
| `reading_date` como `DATE` | A manutenção é registrada por dia; evita conflito de fuso na comparação |
| Data/km da manutenção só pela RPC `update_maintenance`; demais campos editados direto na tabela | Menos código no app, sem abrir brecha no hodômetro (privilégio por coluna) |
| Erros com mensagem em português no banco e código estável no `hint` | O app exibe a mensagem pronta ou trata pelo código |
| Catálogo legível também por anônimos | Dados públicos e não pessoais; permite o ping D8 com a chave anon |
| `seed.sql` gerado a partir dos JSON versionados | Fonte única, revisável; checagem automática de desatualização |
| Anexos só JPEG, até 400 KB, caminho `{user_id}/{maintenance_id}/arquivo.jpg` | O app sempre comprime para JPEG (~300 KB); o limite fica no bucket e na tabela |
| `maintenance_ocr_results` recusa texto bruto e provedores fora do aparelho | Reforça no banco a regra de OCR só local e de dados mínimos |

## Pendente de confirmação do proprietário

- **Identificador do app** (Android `applicationId` / iOS `bundleIdentifier`): `br.com.balcaodamoto.minhagaragem`, baseado no domínio do proprietário.
  - É só um identificador técnico, sem vínculo funcional com o Balcão da Moto.
  - **Fica permanente após a primeira publicação na Play Store.** Pode ser trocado livremente até lá.
