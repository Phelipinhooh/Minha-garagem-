import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MaintenanceRow } from '@/components/maintenance/MaintenanceRow';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { maintenanceCountLabel } from '@/domain/maintenance';
import { vehicleTitle } from '@/domain/vehicle';
import { useMaintenances } from '@/features/maintenance/useMaintenances';
import { useVehicle } from '@/features/vehicles/useVehicles';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

/**
 * Histórico de manutenções do veículo, em ordem cronológica (mais recente
 * primeiro). Filtros por tipo e período chegam na Etapa 6.
 */
export default function MaintenanceHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicle = useVehicle(id);
  const list = useMaintenances(id);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
    >
      <Stack.Screen options={{ title: vehicle.data ? `Histórico · ${vehicleTitle(vehicle.data)}` : 'Histórico' }} />
      <Button label="+ Registrar manutenção" onPress={() => router.push({ pathname: '/vehicles/[id]/maintenance/new', params: { id } })} />
      {list.isPending ? <ActivityIndicator color={colors.primary} /> : null}
      {list.isError ? <Notice tone="danger" message={errorMessage(list.error)} /> : null}
      {list.data && list.data.length === 0 ? (
        <EmptyState icon="construct-outline" title="Nenhuma manutenção registrada" message="Registre a primeira manutenção deste veículo. Você pode ler os dados direto da nota fiscal." />
      ) : null}
      {list.data && list.data.length > 0 ? (
        <View style={styles.list}>
          <Text style={styles.count} testID="maintenance-count">
            {maintenanceCountLabel(list.data.length)}
          </Text>
          {list.data.map((m) => (
            <MaintenanceRow key={m.id} maintenance={m} onPress={() => router.push({ pathname: '/maintenances/[id]', params: { id: m.id } })} />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  list: { gap: spacing.xs, backgroundColor: colors.surface, borderRadius: 16, padding: spacing.lg },
  count: { ...typography.caption, color: colors.textMuted },
});
