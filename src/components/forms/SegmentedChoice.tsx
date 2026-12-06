import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, touchTarget, typography } from '@/theme';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface SegmentedChoiceProps<T extends string> {
  label: string;
  options: Option<T>[];
  value: T | null;
  onChange(value: T | null): void;
  /** Permite desmarcar (campo opcional). */
  allowClear?: boolean;
  error?: string;
  testIDPrefix?: string;
}

/** Escolha única em botões (tipo de veículo, tipo de uso). */
export function SegmentedChoice<T extends string>({ label, options, value, onChange, allowClear, error, testIDPrefix }: SegmentedChoiceProps<T>) {
  return (
    <View style={styles.root} role="radiogroup" aria-label={label}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.options}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              testID={testIDPrefix ? `${testIDPrefix}-${option.value}` : undefined}
              role="radio"
              aria-checked={selected}
              aria-label={option.label}
              onPress={() => onChange(selected && allowClear ? null : option.value)}
              style={[styles.option, selected && styles.selected, error ? styles.optionError : null]}
            >
              <Text style={[styles.optionText, selected && styles.selectedText]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  label: { ...typography.bodyStrong, color: colors.text },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  optionError: { borderColor: colors.danger },
  selected: { borderColor: colors.primary, backgroundColor: colors.primary },
  optionText: { ...typography.body, color: colors.text },
  selectedText: { color: colors.onPrimary, fontWeight: '600' },
  error: { ...typography.caption, color: colors.danger },
});
