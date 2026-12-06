import { createElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, touchTarget, typography } from '@/theme';

import type { DateFieldProps } from './DateField';

/**
 * Web/PWA: <input type="date"> nativo do navegador. No iPhone abre o seletor
 * de data do próprio Safari. O valor é sempre AAAA-MM-DD.
 */
export function DateField({ label, value, onChange, max, min, error, testID }: DateFieldProps) {
  return (
    <View style={styles.root}>
      <Text style={styles.label}>{label}</Text>
      {createElement('input', {
        type: 'date',
        value: value ?? '',
        max,
        min,
        'aria-label': label,
        'aria-invalid': error ? true : undefined,
        'data-testid': testID,
        onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        style: {
          ...webInput,
          borderColor: error ? colors.danger : colors.border,
        },
      })}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const webInput = {
  minHeight: touchTarget,
  borderRadius: radius.sm,
  borderWidth: 1,
  borderStyle: 'solid',
  backgroundColor: colors.surface,
  color: colors.text,
  paddingLeft: spacing.md,
  paddingRight: spacing.md,
  fontSize: 16, // 16 px evita o zoom automático do Safari no iPhone
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  width: '100%',
} as const;

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  label: { ...typography.bodyStrong, color: colors.text },
  error: { ...typography.caption, color: colors.danger },
});
