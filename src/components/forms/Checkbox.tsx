import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, touchTarget, typography } from '@/theme';

interface CheckboxProps {
  checked: boolean;
  onChange(next: boolean): void;
  /** Rótulo acessível (texto simples). */
  label: string;
  /** Conteúdo visual opcional (ex.: texto com links). */
  children?: ReactNode;
  error?: string;
  onDark?: boolean;
  testID?: string;
}

/** Caixa de seleção acessível; nunca vem marcada por padrão (aceite explícito). */
export function Checkbox({ checked, onChange, label, children, error, onDark, testID }: CheckboxProps) {
  return (
    <View style={styles.root}>
      <Pressable
        testID={testID}
        role="checkbox"
        aria-label={label}
        aria-checked={checked}
        onPress={() => onChange(!checked)}
        style={styles.row}
        hitSlop={4}
      >
        <View style={[styles.box, checked && styles.boxChecked, error ? styles.boxError : null]}>
          {checked ? <Ionicons name="checkmark" size={18} color={colors.onPrimary} /> : null}
        </View>
        <View style={styles.label}>
          {children ?? <Text style={[styles.text, onDark && { color: colors.textOnBrand }]}>{label}</Text>}
        </View>
      </Pressable>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  box: {
    width: 26,
    height: 26,
    borderRadius: radius.sm / 2,
    borderWidth: 2,
    borderColor: colors.textMuted,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  boxError: { borderColor: colors.danger },
  label: { flex: 1 },
  text: { ...typography.body, color: colors.text },
  error: { ...typography.caption, color: colors.danger, marginLeft: 26 + spacing.md },
});
