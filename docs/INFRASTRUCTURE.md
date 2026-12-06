# Infraestrutura gratuita

**Política desta fase:** somente planos gratuitos, sem cartão e sem billing. Migrar para um plano pago só depois de validar o MVP **e** com aprovação do proprietário.

> Os limites abaixo são os aprovados no planejamento. **Planos gratuitos mudam:** confira os valores vigentes no painel de cada serviço antes de usar. Esta sessão não conseguiu acessar os sites dos fornecedores para confirmá-los. Atualize este documento a cada conferência.

## Serviços

| Serviço | Uso | Plano | Situação |
|---|---|---|---|
| Supabase | Banco, Auth, Storage, Edge Function `delete-account` | Free | **Local (Docker) em uso desde a Etapa 2** (`npm run db:start`, ver [DATABASE.md](DATABASE.md)). **Homologação (P3) no ar:** projeto `iqtwhrdtrrruphvoqemh`, região **us-west-2** (Oregon, não São Paulo; só dados sintéticos). Migrations e seed aplicados por `scripts/remote-migrate.mjs` (Management API, token só pelo proxy). Auth por `scripts/remote-auth-config.mjs`: confirmação de e-mail desligada; modelos pt-BR **não aplicáveis no plano Free com SMTP padrão** (`entitlement_required`), ficam para o SMTP próprio (Resend). Verificação: `npm run test:web-remote` (signup, garagem, manutenção e RLS entre duas contas); limpeza: `node scripts/remote-cleanup.mjs --apply`. Em ambiente com proxy, Node precisa de `NODE_USE_ENV_PROXY=1` e o host do projeto liberado |
| Expo (EAS Build) | APK Android interno (Dev Build e preview) | Free (cota mensal de builds) | Conta `phelipinhoohs-team` e projeto `minha-garagem` criados; `EXPO_TOKEN` só como segredo do ambiente. Nenhum build Android feito ainda |
| Expo Hosting | URL pública da web/PWA para testes | Free (sem domínio próprio) | **No ar:** https://minha-garagem.expo.app (homologação, com a pré-visualização ligada; ver [WEB-PWA.md](WEB-PWA.md)) |
| Cloudflare Pages | `garagem.balcaodamoto.com.br` | Free | Depois. Sem DNS por ora |
| Resend | SMTP do Supabase Auth (OTP) | Free | Depois, com o app pronto e aviso prévio (exige DNS) |
| GitHub Actions | Ping semanal anti-pausa do Supabase (D8) | Free | Pronto: `.github/workflows/supabase-keepalive.yml`. Fica inativo até os *secrets* `SUPABASE_URL` e `SUPABASE_ANON_KEY` serem cadastrados no GitHub (P3) |
| Google ML Kit / Tesseract.js | OCR no aparelho | Gratuito, local | Sem cota, sem nuvem |

## Limites a monitorar (Supabase Free)

| Recurso | Limite | Alerta interno (70%) | Como medir |
|---|---|---|---|
| Banco | 500 MB | 350 MB | `npm run usage:check` (RPC `admin_usage_stats`, só `service_role`) |
| Arquivos (Storage) | 1 GB | 700 MB | Soma do tamanho em `storage.objects` (mesmo script) |
| Tráfego (egress) | 5 GB/mês | 3,5 GB | Painel de uso do Supabase (checagem manual semanal) |
| Usuários ativos (Auth) | 50 mil/mês | — | Painel |
| Edge Functions | Cota mensal de invocações | — | Painel |

Medidas para economizar:
- fotos comprimidas no aparelho: ≤ 1600 px e ≤ ~300 KB; foto de veículo ≤ 1024 px e ~150 KB;
- 1 foto de nota por manutenção;
- foto do hodômetro opcional, não guardada por padrão;
- imagens carregadas só no detalhe, com cache.

### Alerta de 70% (`npm run usage:check`)

- Sem variáveis, mede o Supabase local.
- Contra a homologação: exporte `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` **só no terminal de quem opera** (nunca no `.env` do app nem no repositório).
- Saída: código 0 (ok), 2 (algum limite ≥ 70%) ou 1 (erro). O tráfego não é medível por SQL: conferir no painel semanalmente.

## Outros limites

- **Expo Hosting Free**: cotas de requisições e banda do plano gratuito. Conferir no painel da Expo.
  - O build web tem ~30 MB no total, mas cada visitante baixa só o necessário. O OCR soma ~5,4 MB no primeiro uso, depois fica em cache (ver [OCR.md](OCR.md)).
- **EAS Build Free**: cota mensal de builds e fila de espera. Alternativa sem custo: build local com Android Studio.
- **Cloudflare Pages Free**: limite mensal de builds.
- **Resend Free**: cota diária e mensal de e-mails, com um único domínio.

## Fotos de veículos (Storage)

- Comprimidas no aparelho: lado maior até 1024 px e no máximo 150 KB (o bucket aceita até 400 KB). Com 1 GB de arquivos, cabem cerca de 7 mil fotos de veículo antes de contar as notas fiscais.
- Ao trocar a foto, a anterior é apagada; ao excluir o veículo, as fotos e notas também. Sobras de falhas de rede ficam para o script de órfãos (Etapa 8).
- Leitura só por URL assinada (1 h), guardada em cache no app por 50 min.

## Notas fiscais (Storage)

- Uma foto de nota por manutenção, comprimida no aparelho: lado maior até 1600 px e no máximo 300 KB, sem EXIF. Caminho: `{user_id}/{maintenance_id}/nota-{timestamp}.jpg`.
- A foto do painel (sugestão de km) não é guardada.
- Ao trocar a nota, a anterior é apagada; ao excluir a manutenção ou o veículo, também. Sobras de falhas de rede ficam para o script de órfãos (Etapa 8).
- Estimativa: com notas de ~250 KB, 1 GB comporta cerca de 4 mil notas. O alerta de 70% (`npm run usage:check`) avisa antes.

## E-mail do Auth (códigos de 6 dígitos)

- **Local**: o mailpit (`http://127.0.0.1:54324`) recebe todos os e-mails; nada sai da máquina. Os testes leem os códigos por ele.
- **Modelos em português** em `supabase/templates/` (`confirmation`, `recovery`, `email_change`), com o código `{{ .Token }}`. Na homologação (P3), colar o conteúdo em Authentication → Email Templates.
- **Homologação, até o Resend (D2)**: SMTP embutido do Supabase, que tem limite baixo de envios por hora e só entrega para endereços da equipe do projeto. Por isso a confirmação de e-mail fica desligada e os testes de recuperação usam só e-mails da equipe.
- **Limites de envio** de `supabase/config.jsonc` foram aumentados **só no ambiente local**, para os testes. Na homologação valem os padrões do painel.

## Riscos

- **Pausa por inatividade**: o projeto Supabase Free pausa após **1 semana sem uso**. A retomada é manual pelo painel. Mitigação: ping semanal (D8), consulta leve ao catálogo público às segundas.
- **Backups**: o plano Free não oferece backup diário para baixar. Estratégia: `supabase db dump` manual antes de marcos, guardado **fora** do repositório. Até a validação, só dados sintéticos.
- **Mudança de limites**: planos gratuitos podem mudar sem aviso. Conferir mensalmente.

## Plano de migração (futuro, só com aprovação)

- **Banco**: `pg_dump` / `pg_restore` para o Supabase Pro ou outro PostgreSQL, preservando os UUIDs.
- **Arquivos**: cópia dos buckets, mantendo os caminhos `{user_id}/...`.
- **Auth**: exportação de usuários do Supabase.
- **OCR**: continua no aparelho (sem custo).
- **Notificações**: locais. Push remoto (Expo Push/FCM) só se for necessário.
- **Lock-in**: as regras de negócio ficam em `src/domain` e em SQL padrão, sem amarração ao fornecedor.
