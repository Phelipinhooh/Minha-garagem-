/**
 * Política de Privacidade, versão v1 — RASCUNHO sujeito a revisão jurídica (D13).
 * Fonte usada pelo app. `npm run legal:export` gera docs/legal/privacidade-v1.md.
 * Marcadores entre colchetes devem ser preenchidos pelo proprietário (P4).
 */
export const privacyV1 = `# Política de Privacidade do Minha Garagem

Versão v1 — rascunho sujeito a revisão jurídica.

## 1. Controlador e encarregado

O controlador dos dados é [RAZÃO SOCIAL DO RESPONSÁVEL], CNPJ [CNPJ]. Encarregado pelo tratamento de dados (DPO): [NOME DO ENCARREGADO], contato [E-MAIL DE PRIVACIDADE].

## 2. Dados que tratamos

- Conta: nome, e-mail e senha. A senha é guardada de forma cifrada pelo serviço de autenticação; nós nunca temos acesso a ela.
- Veículos: tipo, marca, modelo, ano, quilometragem e, se você quiser, placa e foto. A placa é opcional.
- Manutenções: serviço, data, quilometragem, valor, oficina, garantia, observações e, se você quiser, a foto da nota fiscal.
- Lembretes e preferências de notificação.
- Consentimentos: quais documentos você aceitou, a versão, a data e a hora.

Não coletamos localização, contatos nem dados de outros aplicativos, e não usamos seus dados para publicidade.

## 3. Para que usamos e com qual base legal

- Criar e manter sua conta, guardar seus veículos, manutenções e lembretes: execução do contrato (LGPD, art. 7º, V).
- Registrar seus aceites e atender pedidos de titulares: cumprimento de obrigação legal (art. 7º, II).
- Segurança, prevenção a fraudes e registros de acesso exigidos pelo Marco Civil da Internet: obrigação legal e legítimo interesse, com salvaguardas (art. 7º, II e IX).
- Comunicações de marketing: somente com o seu consentimento, separado e opcional, que pode ser revogado a qualquer momento (art. 7º, I).

## 4. Notas fiscais e leitura automática (OCR)

- A leitura da nota fiscal acontece no seu próprio aparelho. A imagem não é enviada a serviços de leitura automática ou inteligência artificial.
- Guardamos apenas os campos úteis para a manutenção (como data, valor e itens), sem o texto completo da nota.
- As fotos ficam em armazenamento privado, acessível só a você, por links temporários.
- Notas fiscais podem conter dados de terceiros, como a oficina. Usamos esses dados apenas para o seu histórico.
- Não usamos suas imagens para treinar modelos e não compartilhamos notas fiscais com parceiros.

## 5. Com quem compartilhamos

Usamos fornecedores de infraestrutura que tratam os dados em nosso nome, sob contrato:

- [FORNECEDOR DE BANCO DE DADOS, AUTENTICAÇÃO E ARMAZENAMENTO] — região [REGIÃO DOS SERVIDORES];
- [FORNECEDOR DE HOSPEDAGEM DO SITE].

Se algum fornecedor armazenar dados fora do Brasil, a transferência seguirá as regras da LGPD (art. 33). Não vendemos dados pessoais.

## 6. Por quanto tempo guardamos

- Enquanto sua conta existir.
- Ao excluir a conta, apagamos perfil, veículos, manutenções, leituras de quilometragem, lembretes, resultados de leitura e arquivos (fotos e notas).
- Podemos manter apenas o que a lei exigir, como registros de acesso por 6 meses (Marco Civil da Internet), e pelo prazo exigido.

## 7. Seus direitos

Você pode, a qualquer momento:

- confirmar e acessar seus dados, inclusive exportá-los em arquivo pela opção "Meus dados";
- corrigir dados incompletos ou desatualizados;
- pedir a exclusão da conta e dos dados;
- revogar o consentimento de marketing;
- obter informações sobre o compartilhamento e reclamar à Autoridade Nacional de Proteção de Dados (ANPD).

Use o aplicativo ou escreva para [E-MAIL DE PRIVACIDADE].

## 8. Segurança

Usamos conexão cifrada, controle de acesso por usuário no banco de dados, armazenamento privado e sessão protegida no aparelho. Nenhum sistema é totalmente imune; se houver um incidente relevante, avisaremos você e a ANPD conforme a lei.

## 9. Alterações

Se esta Política mudar, avisaremos no aplicativo e pediremos um novo aceite. As versões e os aceites ficam registrados.
`;
