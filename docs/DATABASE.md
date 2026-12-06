# Banco de dados (Etapas 2 a 5)

PostgreSQL do Supabase, com migrations versionadas em `supabase/migrations/`. As mesmas migrations rodam no Supabase local (Docker) e no projeto Free de homologação.

## Como rodar localmente

Pré-requisito: Docker. O Supabase CLI vem como devDependency (`npx supabase`).

```bash
npm run db:start   # sobe Postgres, Auth, PostgREST, Storage e gateway (sem Studio/Realtime/Analytics)
npm run db:test    # banco do zero + seed 3x + pgTAP + integração pela API
npm run db:reset   # recria o banco (migrations + seed)
npm run db:types   # regenera src/types/database.ts a partir do schema local
npm run db:stop
```

Para apontar o app para o Supabase local, use no `.env` (nunca versionado) a URL `http://127.0.0.1:54321` e a chave anon mostrada por `npx supabase status`. Essas chaves locais são padrões públicos do CLI, não segredos, e mesmo assim não vão para o repositório.

## Tabelas

| Tabela | Conteúdo | Escrita pelo app |
|---|---|---|
| `vehicle_types`, `vehicle_brands`, `vehicle_models` | Catálogo do sistema (seed v1) | Nenhuma (só leitura, inclusive anônima) |
| `maintenance_categories` | 15 comuns + específicas por tipo; personalizadas do usuário | Cria, edita e exclui só as próprias |
| `profiles` | Nome, e-mail e preferência de notificação (criado por gatilho no cadastro do Auth) | Só `full_name` e `notifications_enabled` |
| `user_consents` | Termos, privacidade e marketing, versionados. O estado atual (`current_user_consents`) desempata pela ordem de inserção (`seq`). Os aceites do cadastro são gravados pelo gatilho `handle_new_user` (ver [LGPD.md](LGPD.md)) | Só inserção (revogar = novo registro) |
| `vehicles` | Garagem. `photo_path` só pode apontar para `{user_id}/{id}/*.jpg` (pasta do próprio veículo) | Criação só por `create_vehicle`; edição sem `current_odometer`; exclusão por `delete_vehicle` |
| `odometer_readings` | Histórico completo do hodômetro | Nenhuma (só RPCs) |
| `odometer_corrections` | Auditoria de correções (D5) | Nenhuma (só `correct_odometer_reading`) |
| `maintenance_records` | Manutenções | Criação só por `create_maintenance`; data/km só por `update_maintenance`; demais campos editáveis; exclusão permitida |
| `maintenance_items` | Itens de uma nota com vários itens | CRUD dos próprios |
| `maintenance_attachments` | 1 foto de nota + 1 do hodômetro por manutenção | Inserção e exclusão dos próprios |
| `maintenance_ocr_results` | Campos sugeridos pelo OCR no aparelho (sem texto bruto) | Inserção, exclusão, marcar revisado |
| `maintenance_reminders` | Lembretes por data e/ou km (status calculado no app, ver [NOTIFICATIONS.md](NOTIFICATIONS.md)) | CRUD dos próprios |

Diferenças em relação ao modelo da seção 13 do Prompt Mestre (todas para reforçar as regras):

- `user_id` também em `maintenance_items`, para a RLS e as FKs de posse.
- `odometer_readings.reading_date` é `DATE`, não `TIMESTAMPTZ`: a manutenção é registrada por dia. Dentro do mesmo dia, a ordem é dada pelo próprio km.
- Novas colunas: `is_retroactive` e `client_request_id` (manutenção), `client_request_id` e `other_type_description` (veículo), `sort_order` e `catalog_version` (catálogo).
- `source_type` ganhou `retroactive_maintenance` (D1).

## Segurança

- **RLS em todas as tabelas** de `public`; um teste falha se alguma ficar sem RLS.
- **FKs compostas de posse** `(id, user_id)`: manutenção, leitura, lembrete, item, anexo e OCR só se ligam a registros do mesmo usuário. Isso vale mesmo para quem contorna o app.
- **Privilégios por coluna**: o app não altera `user_id`, `current_odometer`, nem data/km da manutenção diretamente.
- **RPCs** `SECURITY DEFINER` com `search_path` vazio, usuário vindo do JWT (`auth.uid()`) e posse validada.
- **Storage**: buckets privados `vehicle-photos` e `maintenance-attachments`, só JPEG, até 400 KB, caminho obrigatório `{user_id}/...`. Leitura por URL assinada e temporária.
- A `service_role` só é usada pelo `npm run usage:check` (máquina de operação) e, na Etapa 3, pela Edge Function `delete-account`. Nunca no app.

## Regra do hodômetro

**Invariante:** as leituras de um veículo, ordenadas por data, têm km estritamente crescente. Ou seja: se data A < data B, então km A < km B, e não há km repetido.

Garantias, em camadas:
1. Formulário (Etapa 5).
2. RPCs, com o veículo bloqueado por `SELECT ... FOR UPDATE`.
3. Gatilho `odometer_readings_order`, como defesa em profundidade.
4. Índice único `(vehicle_id, odometer_value)`.

| Operação | Regra |
|---|---|
| `create_vehicle` | Cria o veículo e a leitura `vehicle_registration` (data de hoje) na mesma transação |
| `create_maintenance`, data ≥ última leitura | km **>** último km. Atualiza `current_odometer` |
| `create_maintenance`, data intermediária | km estritamente entre as leituras vizinhas. Não altera `current_odometer` |
| `create_maintenance`, **retroativa** (data < cadastro, D1) | km menor que o do cadastro e entre as retroativas vizinhas. Marca `is_retroactive` e **não** altera `current_odometer` |
| Data futura | Rejeitada (fuso America/Sao_Paulo) |
| `update_odometer` | Atualização manual (ou sugerida por OCR do hodômetro) com km **>** último |
| `update_maintenance` | Novo km entre as vizinhas; nunca reduz `current_odometer`. No mesmo dia, valem como vizinhas as leituras registradas antes e depois desta (`created_at`; empate pelo km original). Ver "Edição no mesmo dia" |
| `correct_odometer_reading` | Única via de redução: exige motivo (≥ 5 caracteres), respeita as vizinhas e grava em `odometer_corrections`. Usada pela tela Hodômetro (Etapa 6); a correção também atualiza o km da manutenção vinculada e recalcula `current_odometer` |
| Excluir manutenção (`delete_maintenance`) | Itens, anexos e OCR saem em cascata; a leitura fica, com `maintenance_id = NULL`. O hodômetro não diminui. Devolve os caminhos dos anexos para o app apagar no Storage |
| Excluir veículo | Cascata: manutenções, leituras, lembretes, anexos (registros). Os arquivos do Storage são apagados pelo app (Etapa 4/6) |

**Idempotência:** `create_maintenance` exige `p_client_request_id` (UUID gerado no app por tentativa de salvar). Repetir a requisição devolve o mesmo resultado (`replayed: true`) sem duplicar. `create_vehicle` aceita o mesmo mecanismo.

**Erros:** SQLSTATE `P0001`, mensagem em português pronta para o usuário e código estável no `hint`. Exemplos de código: `odometer_not_increasing`, `odometer_out_of_sequence`, `odometer_retroactive_out_of_range`, `odometer_would_decrease`, `future_date`, `duplicate_plate`, `invalid_plate`, `vehicle_not_found`.

Mensagem padrão: "Quilometragem inválida. Informe um valor maior que o último hodômetro registrado para este veículo: 25.000 km."

**Edição no mesmo dia (Etapa 5):** as leituras guardam só a data, sem horário. Na edição e na correção, as outras leituras do mesmo dia limitam pela ordem em que foram registradas: as anteriores dão o limite inferior e as posteriores, o superior. Antes, todas as do dia contavam como anteriores, e não era possível corrigir o km de uma manutenção feita no mesmo dia de outra mais recente. O cadastro continua exigindo km maior que tudo até a data.

## Manutenções (Etapa 5)

- **"Outros" exige descrição:** o gatilho `maintenance_records_custom_type` recusa a categoria do sistema "Outros" sem `custom_type` (código `custom_type_required`).
- **Tipos personalizados (seção 9.3):** o usuário insere em `maintenance_categories`. O gatilho preenche o dono e `is_system = false`, e a RLS esconde a categoria das outras pessoas. Nome único por usuário, sem diferenciar maiúsculas. O app cria o tipo valendo para todos os veículos (`vehicle_type_id` nulo).
- **`replace_maintenance_attachment(maintenance, tipo, arquivo, tamanho)`:** registra ou troca a foto da nota de forma atômica (um anexo por tipo) e devolve `previous_path`, para o app apagar o arquivo anterior. O arquivo já foi enviado para `{uid}/{maintenance_id}/nota-{timestamp}.jpg`; o CHECK de caminho continua valendo.
- **`delete_maintenance(id)`:** veja a tabela acima. Devolve `{ maintenance_attachments: [...], current_odometer }`.
- **Resultado do OCR:** `maintenance_ocr_results` guarda só os campos sugeridos (emitente, data, total, marca e itens), com `reviewed_by_user = true`. O CHECK do banco recusa `rawText`/`text`/`lines`.

## Exclusão de veículo (`delete_vehicle`)

- Valida a posse com bloqueio (`lock_user_vehicle`) e exclui o veículo; manutenções, leituras, correções, itens, anexos, resultados de OCR e lembretes saem em cascata.
- Devolve `{ vehicle_photos: [...], maintenance_attachments: [...] }`: os caminhos dos arquivos, que o app apaga no Storage (o Supabase não permite apagar `storage.objects` por SQL).
- Se a limpeza do Storage falhar, a exclusão não é desfeita; os arquivos restantes ficam para o script de órfãos (Etapa 8).

## Seed (catálogo)

- **Fontes versionadas:**
  - `supabase/seed/vehicle_catalog_v1.json`: Prompt Mestre 13.6; 5 tipos, 28 marcas, 120 modelos.
  - `supabase/seed/maintenance_categories_v1.json`: seção 9.2; 15 comuns + 19 específicas, sem repetir nomes de comuns.
- `supabase/seed.sql` é **gerado** por `npm run seed:build`. Não edite à mão; `db:test` falha se estiver desatualizado.
- **Idempotente:** só faz upsert de itens `is_system`. Nunca apaga nem altera dados de usuários, veículos ou categorias personalizadas. Testado com 2 reaplicações.
- **Homologação:** aplicar com `psql "$DB_URL" -f supabase/seed.sql`, ou `npx supabase db push --include-seed`, quando o projeto existir (P3).
- **Nova versão:** crie `*_v2.json`, aponte o gerador para ela e registre a data e a origem no próprio JSON.

## Testes

| Suíte | Onde | O que cobre |
|---|---|---|
| pgTAP (146 asserções) | `supabase/tests/*.test.sql` | RLS cruzada entre usuários; escritas proibidas; anônimo; km igual/menor/maior; data intermediária; retroativas; data futura; idempotência; edição; correção auditada; exclusão; gatilho; placas; catálogo; anexos; OCR; lembretes; consentimentos |
| Integração (Jest, Node) | `tests/integration/` | Pela API real: cadastro no Auth + perfil; RLS; mensagem e `hint` de erro; **concorrência** (10 manutenções simultâneas com o mesmo km → 1 gravada); idempotência em paralelo; Storage privado (pasta alheia, URL pública, URL assinada, 400 KB, MIME); estatísticas só para `service_role`. Etapa 3 (`auth.int.test.ts`): cadastro com consentimentos, recusa sem aceite, e-mail duplicado, senha errada, OTP de cadastro, recuperação com o código lido no mailpit, troca de senha, perfil, revogação de marketing, portão de consentimento, exportação sem dados alheios. Etapa 4 (`garage.int.test.ts`): catálogo; cadastro pelo catálogo e manual sem alterar o catálogo; idempotência; placa duplicada × outro usuário; edição sem mexer no hodômetro; km igual/menor recusado; foto privada (URL assinada, troca apagando a anterior, sem órfão quando o veículo é alheio); exclusão com limpeza do Storage. Etapa 5 (`maintenance.int.test.ts`): categorias comuns + específicas, sem repetir; tipo personalizado isolado e sem nome repetido; km igual/menor recusado e maior atualizando o hodômetro; itens com total separado; idempotência; duas gravações concorrentes; "Outros" sem descrição; data futura; ordem do histórico; nota privada (URL assinada, troca apagando a anterior, outro usuário não baixa nem anexa); OCR sem texto bruto; edição (incluindo duas no mesmo dia) sem reduzir o hodômetro; isolamento entre usuários; exclusão apagando a nota e mantendo o hodômetro |
| Seed | `scripts/db-test.mjs` | 2 reaplicações sem duplicar e sem tocar dados de usuário |

Os dados de teste são sintéticos: e-mails `@example.test`, placas fictícias com prefixo `ZZ` (ver [PLATES.md](PLATES.md)) e notas fictícias.
