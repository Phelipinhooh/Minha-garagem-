import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

interface NoticeProps {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  title?: string;
  message: string;
}

const toneColor = {
  info: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
  success: colors.success,
} as const;

export function Notice({ tone = 'info', title, message }: NoticeProps) {
  return (
    <View style={[styles.root, { borderLeftColor: toneColor[tone] }]} accessibilityRole="alert">
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderLeftWidth: 4,
    padding: spacing.md,
    gap: spacing.xs,
  },
  title: { ...typography.bodyStrong, color: colors.text },
  message: { ...typography.caption, color: colors.textMuted },
});
