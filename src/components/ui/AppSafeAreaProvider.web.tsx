import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

/**
 * Na web, o Expo Router fornece áreas seguras sempre zeradas (para não
 * atrapalhar a hidratação). Com `viewport-fit=cover`, isso faz o cabeçalho
 * ficar sob a barra de status e a barra de abas sob o indicador inferior do
 * iPhone no app da Tela de Início. Este provedor mede `env(safe-area-inset-*)`
 * de verdade e substitui o valor zerado. A primeira renderização herda os
 * zeros do Expo Router (igual ao HTML estático); a medição entra em seguida.
 */
export function AppSafeAreaProvider({ children }: { children: ReactNode }) {
  return <SafeAreaProvider style={styles.root}>{children}</SafeAreaProvider>;
}

const styles = StyleSheet.create({ root: { flex: 1 } });
