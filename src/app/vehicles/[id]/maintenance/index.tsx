import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { HistoryFiltersBar } from '@/components/maintenance/HistoryFiltersBar';
import { MaintenanceRow } from '@/components/maintenance/MaintenanceRow';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { type HistoryFilters, hasActiveFilters, historyCountLabel, normalizeFilters, validateFilters } from '@/domain/history';
import { vehicleTitle } from '@/domain/vehicle';
import { useMaintenanceCategories, useMaintenances } from '@/features/maintenance/useMaintenances';
import { useVehicle } from '@/features/vehicles/useVehicles';
import { errorMessage } from '@/services/errors';
import { colors, radius, spacing, typography } from '@/theme';

type Params = { id: string; tipo?: string; de?: string; ate?: string };

/**
 * Histórico de manutenções do veículo (seção 11): ordem cronológica (mais
 * recente primeiro) e filtros por tipo e período, combináveis. Os filtros
 * ficam na URL (tipo, de, ate): sobrevivem a voltar do detalhe e a recarregar.
 */
export default function MaintenanceHistoryScreen() {
  const params = useLocalSearchParams<Params>();
  const id = params.id;
  const filters = useMemo(
    () => normalizeFilters({ categoryId: params.tipo, from: params.de, to: params.ate }),
    [params.tipo, params.de, params.ate],
  );
  const filterError = validateFilters(filters);
  const active = hasActiveFilters(filters);

  const vehicle = useVehicle(id);
  const categories = useMaintenanceCategories(vehicle.data?.vehicleTypeId);
  const all = useMaintenances(id);
  // Período inválido: mostra o histórico sem o período até o usuário corrigir.
  const list = useMaintenances(id, filterError ? { categoryId: filters.categoryId } : filters);

  const setFilters = (next: HistoryFilters) => {
    const f = normalizeFilters(next);
    router.setParams({ tipo: f.categoryId ?? '', de: f.from ?? '', ate: f.to ?? '' });
  };

  const total = all.data?.length;
  return (
    <Screen
      scroll
      contentStyle={styles.content}
      refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void Promise.all([list.refetch(), all.refetch()])} />}
    >
      <Stack.Screen options={{ title: vehicle.data ? `Histórico · ${vehicleTitle(vehicle.data)}` : 'Histórico' }} />
      <Button label="+ Registrar manutenção" onPress={() => router.push({ pathname: '/vehicles/[id]/maintenance/new', params: { id } })} />

      {total !== 0 || active ? (
        <HistoryFiltersBar
          filters={filters}
          categories={categories.data ?? []}
          loadingCategories={categories.isFetching}
          error={filterError}
          onChange={setFilters}
        />
      ) : null}

      {list.isPending ? <ActivityIndicator color={colors.primary} /> : null}
      {list.isError ? <Notice tone="danger" message={errorMessage(list.error)} /> : null}

      {list.data && list.data.length === 0 && !active ? (
        <EmptyState icon="construct-outline" title="Nenhuma manutenção registrada" message="Registre a primeira manutenção deste veículo. Você pode ler os dados direto da nota fiscal." />
      ) : null}
      {list.data && list.data.length === 0 && active ? (
        <View testID="history-empty-filtered">
          <EmptyState icon="filter-outline" title="Nenhuma manutenção para estes filtros" message="Mude o tipo ou o período, ou limpe os filtros para ver todo o histórico.">
            <Button label="Limpar filtros" variant="secondary" onPress={() => setFilters({})} />
          </EmptyState>
        </View>
      ) : null}

      {list.data && list.data.length > 0 ? (
        <View style={styles.list}>
          <Text style={styles.count} testID="maintenance-count">
            {historyCountLabel(list.data.length, total, active)}
          </Text>
          {list.data.map((m) => (
            <MaintenanceRow key={m.id} maintenance={m} onPress={() => router.push({ pathname: '/maintenances/[id]', params: { id: m.id } })} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 720, width: '100%', alignSelf: 'center' },
  list: { gap: spacing.xs, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.lg },
  count: { ...typography.caption, color: colors.textMuted },
});
