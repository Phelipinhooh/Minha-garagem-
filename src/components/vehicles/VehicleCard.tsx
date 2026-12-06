import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatPlate } from '@/domain/plate';
import { formatKm, vehicleTitle, vehicleTypeLabel, yearLabel } from '@/domain/vehicle';
import type { Vehicle } from '@/services/vehicles/vehicleService';
import { colors, radius, spacing, typography } from '@/theme';

import { VehiclePhoto } from './VehiclePhoto';

interface VehicleCardProps {
  vehicle: Vehicle;
  photoUrl?: string;
  onPress(): void;
}

/** Card da Garagem (seção 8.1): foto, tipo, marca, modelo, ano, placa e km. */
export function VehicleCard({ vehicle, photoUrl, onPress }: VehicleCardProps) {
  const title = vehicleTitle(vehicle);
  const type = vehicleTypeLabel(vehicle.typeCode, vehicle.typeName, vehicle.otherTypeDescription);
  const plate = formatPlate(vehicle.licensePlate);
  return (
    <Pressable
      role="button"
      aria-label={`${title}, ${type}, ${yearLabel(vehicle.manufactureYear, vehicle.modelYear)}${plate ? `, placa ${plate}` : ''}, ${formatKm(vehicle.currentOdometer)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      testID={`vehicle-card-${vehicle.id}`}
    >
      <VehiclePhoto uri={photoUrl} cacheKey={vehicle.photoPath} typeCode={vehicle.typeCode} size={84} />
      <View style={styles.info}>
        <Text style={styles.type}>{type}</Text>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.meta}>
          {yearLabel(vehicle.manufactureYear, vehicle.modelYear)}
          {plate ? ` · ${plate}` : ''}
        </Text>
        <Text style={styles.km}>{formatKm(vehicle.currentOdometer)}</Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  info: { flex: 1, gap: 2 },
  type: { ...typography.caption, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  title: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
  km: { ...typography.body, color: colors.text },
});
