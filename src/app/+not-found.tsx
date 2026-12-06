import { router } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';

export default function NotFound() {
  return (
    <Screen>
      <EmptyState icon="compass-outline" title="Página não encontrada" message="O endereço acessado não existe.">
        <Button label="Voltar ao início" onPress={() => router.replace('/')} />
      </EmptyState>
    </Screen>
  );
}
