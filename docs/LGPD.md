# LGPD — tratamento de dados no Minha Garagem (Fase 1)

> Documento técnico de apoio. **Não substitui a revisão jurídica.** Os textos exibidos ao usuário estão em
> [legal/termos-v1.md](legal/termos-v1.md) e [legal/privacidade-v1.md](legal/privacidade-v1.md), rascunhos v1
> sujeitos a revisão jurídica (D13). A fonte deles é `src/content/legal/*.ts`; `npm run legal:export` regenera os
> arquivos e um teste Jest garante que estão sincronizados.

## Pendência do proprietário (P4)

Antes de qualquer uso com pessoas reais, preencher nos textos e em `src/config/legal.ts`:

- razão social, CNPJ e endereço do **controlador**;
- nome e contato do **encarregado** (DPO) e o e-mail do canal de privacidade (`privacyContactEmail`);
- fornecedores (operadores) e região dos servidores.

Enquanto isso, os textos mostram marcadores entre colchetes e o app mostra "canal de privacidade em definição".

## Dados, finalidades e bases legais

| Dados | Finalidade | Base legal (LGPD, art. 7º) |
|---|---|---|
| Nome, e-mail, senha (cifrada pelo Auth) | Conta e acesso | Execução de contrato (V) |
| Veículos, placa (opcional), quilometragem, manutenções, lembretes, fotos/notas | Funcionalidade principal | Execução de contrato (V) |
| Preferência de notificação | Lembretes | Execução de contrato (V) |
| Registros de consentimento (tipo, versão, data/hora do servidor) | Prova de aceite e atendimento a titulares | Obrigação legal (II) |
| Registros de acesso do Auth | Segurança; Marco Civil (6 meses) | Obrigação legal (II) e legítimo interesse (IX) |
| E-mail para marketing | Comunicações opcionais | **Consentimento** (I), separado e revogável |

Não coletamos localização, contatos nem dados de outros apps. Sem publicidade comportamental.

## Consentimentos (seção 15.4)

- **Cadastro**: Termos e Privacidade obrigatórios; marketing separado, opcional e **desmarcado por padrão**.
- Os aceites são gravados **no próprio cadastro, de forma atômica**, pelo gatilho `handle_new_user`, com a data e a
  hora do servidor. Sem os dois aceites obrigatórios, o servidor recusa o cadastro, mesmo que alguém burle o app.
- Marketing recusado também fica registrado (`accepted = false`).
- `user_consents` é **só inserção**: aceitar, revogar ou aceitar uma versão nova sempre cria um registro novo. O
  usuário não edita nem apaga registros (RLS + privilégios). O estado atual vem da view `current_user_consents`.
- **Portão de consentimento**: se a conta não tem o aceite das versões vigentes (`src/config/legal.ts`), o app
  bloqueia o uso e pede o aceite. Cobre versões novas dos documentos e contas criadas fora do app.
- Perfil → Consentimentos mostra o estado atual, o histórico e o botão de marketing.

## Direitos do titular (art. 18)

| Direito | Como é atendido na Fase 1 |
|---|---|
| Confirmação e acesso | Perfil → Meus dados e privacidade → **Exportar meus dados** |
| Portabilidade | Mesmo arquivo JSON (D10), gerado **no aparelho**: download na web, compartilhamento no Android |
| Correção | Nome no Perfil; veículos, manutenções e lembretes nas próprias telas; km por correção auditada (D5); demais dados pelo canal de privacidade |
| Eliminação | **Pendente**: exclusão automática pela Edge Function `delete-account` (D9), quando existir o projeto de homologação (P3). Até lá, botão desativado com aviso e indicação do canal de privacidade |
| Revogação do consentimento | Marketing: Perfil → Consentimentos. Termos/Privacidade: equivale a encerrar a conta |
| Informação sobre compartilhamento | Política de Privacidade, seção 5 |

A exportação inclui perfil, consentimentos, veículos, leituras e correções de km, manutenções e itens, metadados de
anexos, resultados de OCR (só campos estruturados), lembretes e categorias próprias. As imagens não vão no arquivo,
só os metadados. Senha e tokens nunca são exportados. A RLS garante que só voltam os dados do próprio usuário
(coberto por teste de integração).

## Minimização e retenção

- OCR **só no aparelho** (ML Kit no Android, Tesseract.js na web). Nenhuma imagem vai para OCR ou IA em nuvem. O
  banco recusa texto bruto e provedores fora do aparelho em `maintenance_ocr_results`.
- Fotos comprimidas, em buckets privados por usuário, com URLs temporárias.
- Retenção: enquanto a conta existir. Na exclusão, todos os dados e arquivos (cascatas + limpeza do Storage pela
  `delete-account`). Fica só o que a lei exigir, pelo prazo exigido.

## Operadores e transferência internacional

- **Supabase** (banco, Auth, Storage). Recomendação para o P3: criar o projeto na região
  **South America (São Paulo)**, evitando transferência internacional dos dados armazenados. A escolha da região
  é feita na criação do projeto e não muda depois.
- **Hospedagem web** (Expo Hosting agora, Cloudflare Pages depois): serve apenas os arquivos do app; não recebe
  dados de usuários.
- **E-mail transacional** (SMTP embutido do Supabase agora; Resend depois, D2): recebe o e-mail do usuário para
  enviar códigos.

## Segurança

HTTPS; RLS em todas as tabelas; `service_role` nunca no app; sessão cifrada no Android (D4) e `localStorage` com CSP
na web; recuperação de senha com resposta neutra (não revela se o e-mail existe); troca de senha exige a senha atual.

> **Estado do P3:** o projeto de homologação foi criado em **us-west-2** (EUA), não em São Paulo. Não há dados reais nele (só sintéticos). Antes de qualquer dado real, recriar o projeto em São Paulo (a região não muda depois de criado) ou registrar a transferência internacional.
