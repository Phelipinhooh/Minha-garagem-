import { HeaderShownContext } from 'expo-router/react-navigation';
import { BottomTabBarHeightContext } from 'expo-router/tabs';
import { type ReactElement, type ReactNode, useContext, useMemo } from 'react';
import { type RefreshControlProps, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  variant?: 'default' | 'brand';
  contentStyle?: ViewStyle;
  /** "Puxar para atualizar" (só com scroll). */
  refreshControl?: ReactElement<RefreshControlProps>;
}

/**
 * Bordas da área segura que a própria tela precisa respeitar: em cima só sem
 * cabeçalho (o cabeçalho já desconta a barra de status) e embaixo só fora das
 * abas (a barra de abas já desconta o indicador inferior). Sem isso, a área
 * seria somada duas vezes e a tela ficaria comprimida.
 */
export function useScreenEdges(): Edge[] {
  const headerShown = useContext(HeaderShownContext);
  const insideTabs = useContext(BottomTabBarHeightContext) !== undefined;
  return useMemo(() => {
    const edges: Edge[] = ['left', 'right'];
    if (!headerShown) edges.push('top');
    if (!insideTabs) edges.push('bottom');
    return edges;
  }, [headerShown, insideTabs]);
}

/** Contêiner padrão de tela: área segura (notch/PWA em tela cheia) e espaçamento. */
export function Screen({ children, scroll = false, variant = 'default', contentStyle, refreshControl }: ScreenProps) {
  const edges = useScreenEdges();
  const backgroundColor = variant === 'brand' ? colors.brandBackground : colors.background;
  const content = <View style={[styles.content, contentStyle]}>{children}</View>;
  return (
    <SafeAreaView style={[styles.root, { backgroundColor }]} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  content: { flex: 1, padding: spacing.lg, gap: spacing.lg },
});
