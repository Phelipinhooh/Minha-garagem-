import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { isProduction } from '@/config/env';

export default function GarageScreen() {
  return (
    <Screen>
      {!isProduction ? (
        <Notice tone="info" message="Versão de desenvolvimento (Etapa 1). O cadastro de veículos chega na Etapa 4." />
      ) : null}
      <EmptyState
        icon="car-sport-outline"
        title="Sua garagem está vazia"
        message="Você ainda não cadastrou seu veículo. Comece agora e tenha todo o histórico de manutenção organizado em um só lugar."
      />
    </Screen>
  );
}
