import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { reminderDetails, reminderState, reminderStateLabels, type ReminderContext, type ReminderState } from '@/domain/reminders';
import type { Reminder } from '@/services/reminders/reminderService';
import { colors, radius, spacing, typography } from '@/theme';

const stateColor: Record<ReminderState, string> = {
  ok: colors.success,
  soon: colors.warning,
  overdue: colors.danger,
  completed: colors.textMuted,
};

/** Cartão de lembrete (seção 12.2): manutenção, veículo, previsões e status. */
export function ReminderRow({
  reminder,
  vehicleName,
  context,
  onComplete,
  onReopen,
  onEdit,
  onDelete,
}: {
  reminder: Reminder;
  vehicleName: string;
  context: ReminderContext;
  onComplete(): void;
  onReopen(): void;
  onEdit(): void;
  onDelete(): void;
}) {
  const state = reminderState(reminder, context);
  const done = state === 'completed';
  return (
    <View style={[styles.root, { borderLeftColor: stateColor[state] }]} testID={`reminder-${reminder.description}`}>
      <View style={styles.header}>
        <View style={styles.body}>
          <Text style={[styles.title, done && styles.done]} numberOfLines={2}>
            {reminder.description}
          </Text>
          <Text style={styles.meta}>
            {reminder.categoryName} · {vehicleName}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: stateColor[state] }]} testID="reminder-status">
          <Text style={styles.badgeText}>{reminderStateLabels[state]}</Text>
        </View>
      </View>
      {reminderDetails(reminder, context).map((line) => (
        <Text key={line} style={styles.detail}>
          {line}
        </Text>
      ))}
      {reminder.notes ? <Text style={styles.meta}>{reminder.notes}</Text> : null}
      {!reminder.notificationEnabled && !done ? (
        <View style={styles.muted}>
          <Ionicons name="notifications-off-outline" size={14} color={colors.textMuted} />
          <Text style={styles.meta}>Sem aviso neste aparelho</Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        {done ? (
          <Button label="Reabrir" variant="secondary" onPress={onReopen} testID="reminder-reopen" />
        ) : (
          <Button label="Concluir" variant="secondary" onPress={onComplete} testID="reminder-complete" />
        )}
        <Button label="Editar" variant="ghost" onPress={onEdit} testID="reminder-edit" />
        <Button label="Excluir" variant="ghost" onPress={onDelete} testID="reminder-delete" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.surface, borderRadius: radius.md, borderLeftWidth: 5, padding: spacing.md, gap: spacing.xs },
  header: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  body: { flex: 1, gap: 2 },
  title: { ...typography.bodyStrong, color: colors.text },
  done: { textDecorationLine: 'line-through', color: colors.textMuted },
  meta: { ...typography.caption, color: colors.textMuted },
  detail: { ...typography.body, color: colors.text },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeText: { ...typography.caption, color: colors.onPrimary, fontWeight: '700' },
  muted: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
});
