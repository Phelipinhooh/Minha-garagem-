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

## Decisões técnicas da Etapa 3 (baixo risco, documentadas)

| Decisão | Motivo |
|---|---|
| Consentimentos gravados pelo gatilho de cadastro (`raw_user_meta_data.consents`), na mesma transação da conta | Atômico: não existe conta sem aceite registrado; a data/hora é do servidor |
| Cadastro sem aceite de Termos e Privacidade recusado no servidor | Não depende só da validação do app |
| Usuário criado fora do app (sem `consents`) é aceito pelo banco, mas fica no **portão de consentimento** do app | Mantém os testes e a administração simples, sem uso sem aceite |
| O portão não bloqueia em falha de rede | Os aceites foram gravados no cadastro; evita trancar o usuário sem conexão. Reavaliado na próxima consulta |
| Versões vigentes em `src/config/legal.ts`; textos em `src/content/legal/` e cópia gerada em `docs/legal/` | Fonte única; versão nova pede novo aceite a todos e preserva o histórico |
| Recuperação de senha por código de 6 dígitos, com resposta neutra | Não revela se o e-mail tem conta (D3) |
| Durante a recuperação, o usuário fica no fluxo até gravar a nova senha (`recoveryInProgress`) | O código autentica antes de a senha ser trocada |
| Troca de senha reautentica com a senha atual | Protege sessão esquecida aberta |
| `signOut` com `scope: 'local'` e limpeza do cache do React Query | Sai mesmo sem rede; nenhum dado fica em memória para a próxima conta |
| Exportação JSON montada por função pura; imagens fora do arquivo | Testável; arquivo leve |
| Exclusão de conta pelo app desativada até a `delete-account` existir na homologação | A exclusão precisa da `service_role`, que nunca vai para o app. Aviso claro + canal de privacidade |
| Removida a opção `lock` do cliente Supabase | Obsoleta no supabase-js 2.120, que já coordena a renovação da sessão |

## Decisões técnicas da Etapa 4 (baixo risco, documentadas)

| Decisão | Motivo |
|---|---|
| Exclusão definitiva de veículo pela RPC `delete_vehicle`, que devolve os caminhos dos arquivos | Atômica no banco; o app apaga os arquivos depois (o Storage não aceita exclusão por SQL). Seção 8.7: aviso claro antes |
| `photo_path` restrito à pasta do próprio veículo (CHECK) | A foto não pode apontar para arquivos de outro veículo ou de outra pessoa |
| Atualizações de veículo exigem exatamente 1 linha afetada | A RLS devolve 0 linhas sem erro para veículo alheio; sem essa checagem, a troca de foto deixaria arquivo órfão |
| Foto do veículo: lado maior 1024 px, até 150 KB, JPEG em passos de qualidade; nome novo a cada troca | D7; a recodificação remove o EXIF (inclusive GPS); nome novo evita cache velho |
| `expo-image` com `cacheKey` = caminho no Storage | A URL assinada muda, mas a imagem continua no cache de disco |
| Marca/modelo do catálogo têm prioridade; marca manual força modelo manual | D6 e 8.5: o valor manual fica só no veículo, sem alterar o catálogo |
| Tipo de uso só "Pessoal" e "Profissional" na tela | Seção 8.2; o banco aceita outros valores para o futuro |
| Seletor de catálogo sem animação na web | O modal da web prende o foco durante a animação de saída; o que se digitava logo depois se perdia (achado no E2E) |
| Após excluir, `router.dismissTo('/garage')` | `replace` empilhava uma segunda Garagem (achado no E2E) |
| Estado atual dos consentimentos desempata pela ordem de inserção (`seq`) | Registros na mesma transação têm o mesmo `created_at`; o desempate por UUID era aleatório (teste intermitente) |
| CSP do build: `img-src` inclui o Supabase local, como o `connect-src` | Permite exibir as fotos no E2E contra o Supabase local; o Supabase de homologação já é coberto por `*.supabase.co` |
| Correção auditada do km fica para a Etapa 6 | Como no plano aprovado, junto com o histórico; a RPC já existe |

## Decisões técnicas da Etapa 5 (baixo risco, documentadas)

| Decisão | Motivo |
|---|---|
| Revisão obrigatória: com campos lidos pelo OCR, salvar exige marcar "Conferi os dados lidos da nota" | Critério da Etapa 5 ("revisão obrigatória antes de salvar"); o OCR nunca salva sozinho |
| Campos lidos ficam marcados com "Lido da nota, confira" até o usuário alterá-los | Seção 10.3: não apresentar dado incerto como confirmado |
| Itens da nota vêm todos marcados; só os marcados são gravados; o total pago fica em "Valor pago" | Seção 10.3: selecionar itens e não duplicar o total |
| Marca da peça só com o rótulo "Marca:" na nota | Sem padrão forte, o campo fica vazio (nunca chutado) |
| Ordem do salvamento: RPC da manutenção → upload da nota → registro do anexo → OCR revisado | Anti-órfãos (10.7): falha na nota não desfaz a manutenção, e o detalhe permite anexar de novo |
| Troca de nota por RPC atômica (`replace_maintenance_attachment`), que devolve o caminho anterior | Um anexo por tipo, sem janela com dois registros; o arquivo anterior é apagado depois |
| Exclusão de manutenção por RPC (`delete_maintenance`), que devolve os caminhos dos anexos | Mesmo padrão do veículo; o hodômetro não diminui (a leitura fica sem vínculo) |
| "Outros" exige descrição também no banco (gatilho) | Seção 9.3; a regra vale mesmo fora do app |
| Tipo personalizado vale para todos os veículos do usuário | Mais simples para o usuário; a RLS mantém o tipo invisível para outras pessoas |
| Sugestão de km pela foto do painel sem guardar a foto | Seção 10.5 (secundário) e D7; só sugere valor acima do último registro |
| Validação imediata do km no formulário só para datas a partir da última leitura | Retroativas e datas intermediárias dependem das leituras vizinhas: o banco valida e devolve a mensagem certa |
| Garantia em dias ou meses grava também a data de vencimento calculada | Facilita os lembretes (Etapa 7); 31/01 + 1 mês = 28/02 |
| Edição/correção no mesmo dia ordena as leituras pelo registro (`created_at`) | As leituras guardam só a data; antes, o km de uma manutenção feita no mesmo dia de outra mais recente não podia ser corrigido |
| Campo de data: `<input type="date">` na web (seletor do Safari) e `@react-native-community/datetimepicker` no Android | Componentes nativos de cada plataforma; dependência gratuita, instalada com `expo install` (versão da SDK 58) |
| Histórico simples (cronológico) nesta etapa; filtros, correção auditada na tela e visualização dos dados do OCR na Etapa 6 | Divisão do Prompt Mestre (19, Etapas 5 e 6) |
| Servidor estático dos E2E resolve rotas dinâmicas (`/vehicles/123` → `vehicles/[id].html`) | Imita o Expo Hosting; abrir um link direto não dá mais 404 no teste |

## Decisões técnicas da Etapa 6 (baixo risco, documentadas)

- **Filtros no servidor** (tipo, data inicial e final, combinados) pelo PostgREST; ficam nos parâmetros da rota (`tipo`, `de`, `ate`), então sobrevivem a voltar do detalhe e a recarregar a página. Período invertido mostra erro e consulta só pelo tipo. A contagem mostra "N de M".
- **Dados do OCR no detalhe**: só os campos revisados (emitente, data, total, marca, itens), nunca o texto bruto, com o aviso de que não são dados certificados.
- **Correção do hodômetro** (D5) em tela própria "Hodômetro", com dica dos limites vizinhos, resumo de confirmação e lista de "Correções registradas". A regra continua no banco; a tela só antecipa a mensagem. `odometer_bounds` ordena leituras do mesmo dia por `(created_at, odometer_value)`.
- **Testes**: pgTAP `007_history`, `tests/unit/history.test.ts`, `tests/integration/history.int.test.ts` e `npm run test:web-history`.

## Decisões técnicas da Etapa 7 (baixo risco, documentadas)

- **Sem migration nova:** tabela, RLS, grants por coluna e checagem de categoria/posse já existiam. O status (em dia, próximo, vencido) é calculado no app, não gravado, para acompanhar o hodômetro sem gatilhos.
- **Notificações locais por plataforma** (`index.native.ts` / `index.ts`): Android agenda com IDs determinísticos; web não notifica. Por km só há aviso ao abrir o app ou atualizar o km (limitação em `docs/NOTIFICATIONS.md`).
- **Permissão contextualizada:** cartão explicativo antes do pedido; recusa nunca bloqueia o uso.
- **Testes:** pgTAP `008_reminders`, `reminders.test.ts`, `notificationsNative.test.ts`, `reminders.int.test.ts`, `test:web-reminders`.

## Deploy de homologação (Expo Hosting Free)

| Decisão | Motivo |
|---|---|
| Build de homologação com `EXPO_PUBLIC_APP_ENV=staging` e sem Supabase, com a pré-visualização de telas acessível | Pedido do proprietário: navegar nas telas pelo iPhone antes de o backend de homologação existir (P3). Em produção, ou com o Supabase configurado, a pré-visualização some |
| Deploy promovido a produção do Expo Hosting (`--prod`), em https://minha-garagem.expo.app | URL estável para o link de teste; plano Free, sem domínio próprio, sem DNS |
| `owner` e `projectId` do EAS em `app.config.ts` | Identificadores públicos; o `eas init` não grava em configuração dinâmica |
| `EXPO_TOKEN` só como *network secret* do ambiente; liberados apenas os hosts exatos `eas.expo.app` e `minha-garagem.expo.app` | Nenhum segredo no repositório; a menor abertura de rede necessária |
| `tests/e2e/web-smoke.mjs` aceita `SMOKE_BASE_URL` e falha com qualquer requisição fora do site | A mesma verificação vale para o build local e para o deploy público; prova que o OCR não sai do aparelho |

## Correção de layout e seletor de fotos no iPhone (após o teste do proprietário)

| Decisão | Motivo |
|---|---|
| Provedor real de áreas seguras na web (`AppSafeAreaProvider`), por cima do provedor zerado do Expo Router | O Expo Router zera as áreas na web; no app da Tela de Início, o cabeçalho e as abas ficavam sob a barra de status e o indicador inferior. O valor real entra depois da hidratação, então o HTML estático não muda |
| `Screen` aplica só as bordas não cobertas por cabeçalho ou abas | Com as áreas reais, o `SafeAreaView` web somaria a área de novo e comprimiria a tela |
| Seletor de fotos próprio na web (`pickImage.web.ts`), sem o `expo-image-picker` | O clique sintético do expo-image-picker é ignorado pelo Safari do iOS; o `value` precisa ser limpo para repetir a mesma foto |
| Estado "ocupado" só depois da escolha da foto | Fechar o seletor sem escolher (o iOS pode não avisar) deixava botões desativados e a tela "travada" |
| Cabeçalho escuro também nas telas de pilha | A barra de status `black-translucent` tem texto branco; sobre um cabeçalho branco, o relógio sumia |

## Pendente de confirmação do proprietário

- **Identificador do app** (Android `applicationId` / iOS `bundleIdentifier`): `br.com.balcaodamoto.minhagaragem`, baseado no domínio do proprietário.
  - É só um identificador técnico, sem vínculo funcional com o Balcão da Moto.
  - **Fica permanente após a primeira publicação na Play Store.** Pode ser trocado livremente até lá.
- **P4 — Controlador e canal de privacidade**: razão social, CNPJ, endereço, encarregado (DPO) e e-mail de privacidade para os Termos e a Política (ver [LGPD.md](LGPD.md)). Até lá, os textos têm marcadores e o app mostra "canal de privacidade em definição".

- **P3 — Homologação com backend real**: migrations e seed pela Management API (o `db push` precisa de TCP/senha de banco e não passa pelo proxy HTTPS), registradas em `supabase_migrations.schema_migrations`; Auth com autoconfirm. Região us-west-2 aceita só enquanto houver dados sintéticos (ver [LGPD.md](LGPD.md)). E2E remoto com RLS entre duas contas (`test:web-remote`) e `test:web-iphone` com `IPHONE_LOGIN=1`.
