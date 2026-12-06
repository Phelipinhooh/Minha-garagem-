import { Platform } from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';

export default function RemindersScreen() {
  return (
    <Screen>
      {Platform.OS === 'web' ? (
        <Notice
          tone="info"
          title="Lembretes na versão web"
          message="No iPhone (app pela Tela de Início) não enviamos notificações nesta fase. Seus lembretes ficam sempre visíveis aqui, com destaque para os próximos e vencidos."
        />
      ) : null}
      <EmptyState
        icon="alarm-outline"
        title="Nenhum lembrete ainda"
        message="Programe sua próxima manutenção por data ou quilometragem e acompanhe tudo por aqui."
      />
    </Screen>
  );
}
