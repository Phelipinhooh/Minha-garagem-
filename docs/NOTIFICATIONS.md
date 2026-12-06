# Lembretes e notificações (Etapa 7)

Lembretes são simples e definidos pelo usuário: veículo, tipo de manutenção, descrição, data e/ou quilometragem previstas, observações e se deve avisar. Pelo menos um critério de vencimento é obrigatório (também no banco). Sem recomendação automática de fabricante.

## Status (centralizado em `src/domain/reminders.ts`, limites em `src/config/app.ts`)

| Critério | Próximo do vencimento | Vencido |
|---|---|---|
| Data | até 7 dias antes (inclui o dia) | data prevista ultrapassada |
| Quilometragem | faltam até 500 km | km atual igual ou acima do previsto |
| Data e km | vale o **pior** dos dois | idem |

"Em dia" é o restante; "Concluído" só por ação do usuário. O status não é gravado: é calculado a partir da data de hoje (fuso de São Paulo) e do hodômetro atual do veículo, que sobe a cada manutenção ou atualização de km.

## Notificações locais (somente Android; sem push remoto)

- `expo-notifications`, canal "Lembretes de manutenção". A permissão só é pedida depois de um cartão que explica o benefício, na aba Lembretes; recusar não bloqueia nada.
- Cada notificação tem **ID determinístico** (`reminder:<id>:soon|due`): reagendar nunca duplica. A sincronização roda ao abrir o app, ao voltar ao primeiro plano e depois de criar, editar, concluir, excluir ou mudar o km. O que saiu do plano (concluído, excluído, aviso desligado) é cancelado.
- Por data: aviso 7 dias antes e no dia, às 09:00 locais, só no futuro. Se o lembrete já está dentro da janela, avisa uma única vez na hora.
- Por km: o app **não consegue agendar** o futuro (não sabe quando o km será atingido). O aviso sai, uma única vez por nível, quando o app é aberto ou o km é atualizado e o lembrete passa a "próximo" ou "vencido".
- Desligar em Perfil, ou no próprio lembrete, cancela os avisos correspondentes.

## Limitações (documentadas, não são bugs)

1. **PWA no iPhone (web): sem notificações nesta fase.** A tela Lembretes é o canal: vencidos e próximos aparecem no topo, com contagem "pedem atenção", e a tela avisa o usuário web.
2. **App fechado:** avisos por data funcionam (agendados no sistema). Avisos por km **só chegam depois que o app é aberto** ou o km é atualizado, porque o servidor não envia push.
3. **Android pode atrasar** notificações agendadas por economia de bateria (Doze) ou restrições do fabricante; nada de alarmes exatos nesta fase.
4. **Android 13+** exige a permissão `POST_NOTIFICATIONS`; se bloqueada, os lembretes seguem visíveis no app e a tela orienta liberar nas configurações.
5. Trocar de aparelho ou reinstalar: os lembretes ficam no banco; os avisos são reagendados na próxima abertura.

## Testes

Unitários (`tests/unit/reminders.test.ts`, `notificationsNative.test.ts` com agendador falso), pgTAP `008_reminders`, integração `reminders.int.test.ts` e E2E `npm run test:web-reminders`. **Notificação real em aparelho Android ainda não foi testada** (depende do Development Build, P2).
