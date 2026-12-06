import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  variant?: 'default' | 'brand';
  contentStyle?: ViewStyle;
}

/** Contêiner padrão de tela: área segura (notch/PWA em tela cheia) e espaçamento. */
export function Screen({ children, scroll = false, variant = 'default', contentStyle }: ScreenProps) {
  const backgroundColor = variant === 'brand' ? colors.brandBackground : colors.background;
  const content = <View style={[styles.content, contentStyle]}>{children}</View>;
  return (
    <SafeAreaView style={[styles.root, { backgroundColor }]} edges={['top', 'left', 'right', 'bottom']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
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
