# Placas

## Regras (seção 8.3)

- **Formatos aceitos:**
  - antigo: `AAA9999` (exibido como `AAA-9999`);
  - Mercosul: `AAA9A99`.
- **Normalização:** remove hífen e espaços e converte para maiúsculas. Vazio vira "sem placa".
- **Placa opcional.** Quando preenchida, precisa estar em um dos dois formatos.
- **Unicidade por usuário** (não global), só entre veículos **ativos**. O mesmo usuário não cadastra a mesma placa em dois veículos ativos; outro usuário pode.

A mesma regra existe nas duas pontas:

| Onde | Implementação |
|---|---|
| App | `src/domain/plate.ts` (`normalizePlate`, `isValidPlate`, `formatPlate`) |
| Banco | `public.normalize_plate`, `public.is_valid_plate`, coluna gerada `license_plate_normalized`, CHECK de formato, índice único parcial `(user_id, license_plate_normalized) WHERE is_active` e gatilho com mensagem amigável |

## Gerador de placas fictícias (seção 8.4)

`tests/utils/fakePlate.ts`, **somente para desenvolvimento e testes**.

- Gera placas sintaticamente válidas nos dois formatos, sempre com o prefixo `ZZ`, marcadas com `isFictitious: true`.
- Modo aleatório ou determinístico (semente) para testes reproduzíveis.
- Não consulta nenhuma base de veículos e não usa dados pessoais.
- **Não garante** que a combinação não exista no mundo real. Use apenas em ambientes isolados: local, homologação com dados sintéticos e testes automatizados.
- **Bloqueado em produção:** lança erro quando `EXPO_PUBLIC_APP_ENV=production`.
- **Proibido no app:** o lint barra qualquer import de `tests/` dentro de `src/`.
- Nunca inserir placas fictícias na base de produção.
