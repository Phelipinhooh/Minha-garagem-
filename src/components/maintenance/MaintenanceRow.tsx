import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatIsoDateBR } from '@/domain/dates';
import { categoryLabel, formatBRL } from '@/domain/maintenance';
import { formatKm } from '@/domain/vehicle';
import type { MaintenanceSummary } from '@/services/maintenance/maintenanceService';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

/** Linha do histórico (seção 11.1): peça/serviço, tipo, data, km, valor, oficina e nota anexada. */
export function MaintenanceRow({ maintenance: m, onPress }: { maintenance: MaintenanceSummary; onPress(): void }) {
  const amount = formatBRL(m.amount);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${m.itemName}, ${formatIsoDateBR(m.maintenanceDate)}, ${formatKm(m.odometer)}`}
      style={({ pressed }) => [styles.root, pressed && { opacity: 0.7 }]}
      testID={`maintenance-row-${m.id}`}
    >
      <View style={styles.icon}>
        <Ionicons name="construct-outline" size={20} color={colors.primary} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {m.itemName}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {categoryLabel(m.categoryName, m.customType)}
        </Text>
        <Text style={styles.meta}>
          {formatIsoDateBR(m.maintenanceDate)} · {formatKm(m.odometer)}
          {amount ? ` · ${amount}` : ''}
          {m.workshopName ? ` · ${m.workshopName}` : ''}
          {m.hasInvoice ? ' · nota anexada' : ''}
          {m.isRetroactive ? ' · anterior ao cadastro' : ''}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget, paddingVertical: spacing.sm },
  icon: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  title: { ...typography.bodyStrong, color: colors.text },
  subtitle: { ...typography.body, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
});
