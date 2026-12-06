import { router } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VehicleCard } from '@/components/vehicles/VehicleCard';
import { useAuth } from '@/features/auth/AuthProvider';
import { useVehiclePhotoUrls, useVehicles } from '@/features/vehicles/useVehicles';
import { errorMessage } from '@/services/errors';
import { colors, spacing, typography } from '@/theme';

const EMPTY_MESSAGE =
  'Você ainda não cadastrou seu veículo. Comece agora e tenha todo o histórico de manutenção organizado em um só lugar.';

/** Garagem (seção 8.1): tela principal, com os veículos do usuário. */
export default function GarageScreen() {
  const { previewMode } = useAuth();
  if (previewMode) {
    return (
      <Screen>
        <EmptyState icon="car-sport-outline" title="Sua garagem está vazia" message={EMPTY_MESSAGE} />
      </Screen>
    );
  }
  return <Garage />;
}

function Garage() {
  const vehicles = useVehicles();
  const photos = useVehiclePhotoUrls(vehicles.data?.map((v) => v.photoPath) ?? []);
  const addVehicle = () => router.push('/vehicles/new');

  if (vehicles.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (vehicles.isError) {
    return (
      <Screen scroll>
        <Notice tone="danger" message={errorMessage(vehicles.error)} />
        <Button label="Tentar de novo" variant="secondary" onPress={() => void vehicles.refetch()} />
      </Screen>
    );
  }
  if (vehicles.data.length === 0) {
    return (
      <Screen>
        <EmptyState icon="car-sport-outline" title="Sua garagem está vazia" message={EMPTY_MESSAGE}>
          <Button label="+ Adicionar veículo" onPress={addVehicle} />
        </EmptyState>
      </Screen>
    );
  }

  const count = vehicles.data.length;
  return (
    <Screen>
      <FlatList
        data={vehicles.data}
        keyExtractor={(v) => v.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={vehicles.isRefetching} onRefresh={() => void vehicles.refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.count} testID="vehicle-count">
              {count === 1 ? '1 veículo cadastrado' : `${count} veículos cadastrados`}
            </Text>
            <Button label="+ Adicionar veículo" onPress={addVehicle} />
          </View>
        }
        renderItem={({ item }) => (
          <VehicleCard
            vehicle={item}
            photoUrl={item.photoPath ? photos.data?.[item.photoPath] : undefined}
            onPress={() => router.push({ pathname: '/vehicles/[id]', params: { id: item.id } })}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xl, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { gap: spacing.md, marginBottom: spacing.md },
  count: { ...typography.bodyStrong, color: colors.textMuted },
});
