import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatIsoDateBR, isIsoDate } from '@/domain/dates';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

export interface DateFieldProps {
  label: string;
  /** AAAA-MM-DD */
  value: string;
  onChange(value: string): void;
  max?: string;
  min?: string;
  error?: string;
  testID?: string;
}

const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
};
const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Android: seletor de data do sistema (a versão web fica em DateField.web.tsx). */
export function DateField({ label, value, onChange, max, min, error, testID }: DateFieldProps) {
  const [iosOpen, setIosOpen] = useState(false);
  const current = isIsoDate(value) ? toDate(value) : max && isIsoDate(max) ? toDate(max) : new Date();
  const limits = {
    maximumDate: max && isIsoDate(max) ? toDate(max) : undefined,
    minimumDate: min && isIsoDate(min) ? toDate(min) : undefined,
  };

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        ...limits,
        onValueChange: (_event, date) => onChange(toIso(date)),
      });
    } else {
      setIosOpen((v) => !v);
    }
  };

  return (
    <View style={styles.root}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatIsoDateBR(value) || 'não informada'}`}
        style={[styles.input, error ? styles.inputError : null]}
        testID={testID}
      >
        <Text style={styles.value}>{formatIsoDateBR(value) || 'Escolher data'}</Text>
        <Ionicons name="calendar-outline" size={20} color={colors.textMuted} />
      </Pressable>
      {iosOpen ? (
        <DateTimePicker value={current} mode="date" display="inline" {...limits} onValueChange={(_e, date) => onChange(toIso(date))} />
      ) : null}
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
  label: { ...typography.bodyStrong, color: colors.text },
  input: {
    minHeight: touchTarget,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputError: { borderColor: colors.danger },
  value: { ...typography.body, color: colors.text },
  error: { ...typography.caption, color: colors.danger },
});
