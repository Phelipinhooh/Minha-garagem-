import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { MaintenanceRow } from '@/components/maintenance/MaintenanceRow';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VehiclePhoto } from '@/components/vehicles/VehiclePhoto';
import { formatPlate } from '@/domain/plate';
import { useMaintenances } from '@/features/maintenance/useMaintenances';
import { deletionWarning, formatKm, usageLabel, vehicleTitle, vehicleTypeLabel, yearLabel } from '@/domain/vehicle';
import {
  useDeleteVehicle,
  useUpdateOdometer,
  useVehicle,
  useVehicleDependents,
  useVehiclePhotoUrls,
} from '@/features/vehicles/useVehicles';
import { odometerUpdateSchema, parseKm, type OdometerUpdateInput } from '@/schemas/vehicle';
import { errorMessage } from '@/services/errors';
import type { Vehicle } from '@/services/vehicles/vehicleService';
import { colors, radius, spacing, typography } from '@/theme';

/** Detalhes do veículo (seções 8 e 17): dados, quilometragem, edição e exclusão. */
export default function VehicleDetailScreen() {
  const { id, photoFailed } = useLocalSearchParams<{ id: string; photoFailed?: string }>();
  const vehicle = useVehicle(id);

  if (vehicle.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (vehicle.isError || !vehicle.data) {
    return (
      <Screen scroll>
        <Notice tone="danger" message={vehicle.isError ? errorMessage(vehicle.error) : 'Veículo não encontrado.'} />
        <Button label="Voltar para a Garagem" variant="secondary" onPress={() => router.dismissTo('/garage')} />
      </Screen>
    );
  }
  return <VehicleDetail vehicle={vehicle.data} photoFailed={photoFailed === '1'} />;
}

function VehicleDetail({ vehicle, photoFailed }: { vehicle: Vehicle; photoFailed: boolean }) {
  const photos = useVehiclePhotoUrls([vehicle.photoPath]);
  const dependents = useVehicleDependents(vehicle.id);
  const maintenances = useMaintenances(vehicle.id);
  const recent = (maintenances.data ?? []).slice(0, 3);
  const remove = useDeleteVehicle(vehicle.id);
  const [confirming, setConfirming] = useState(false);
  const [odometerOpen, setOdometerOpen] = useState(false);

  const title = vehicleTitle(vehicle);
  const plate = formatPlate(vehicle.licensePlate);
  const counts = dependents.data ?? { maintenances: 0, reminders: 0, files: vehicle.photoPath ? 1 : 0 };

  return (
    <Screen scroll contentStyle={styles.content}>
      <Stack.Screen options={{ title }} />
      {photoFailed ? (
        <Notice tone="warning" message="O veículo foi salvo, mas não foi possível salvar a foto. Tente de novo em Editar." />
      ) : null}
      <VehiclePhoto
        uri={vehicle.photoPath ? photos.data?.[vehicle.photoPath] : undefined}
        cacheKey={vehicle.photoPath}
        typeCode={vehicle.typeCode}
        size="wide"
        label={`Foto de ${title}`}
      />

      <Card title={vehicleTypeLabel(vehicle.typeCode, vehicle.typeName, vehicle.otherTypeDescription)}>
        <Text style={styles.title} accessibilityRole="header" testID="vehicle-title">
          {title}
        </Text>
        <Info label="Ano" value={yearLabel(vehicle.manufactureYear, vehicle.modelYear)} />
        {plate ? <Info label="Placa" value={plate} /> : <Info label="Placa" value="Não informada" muted />}
        {vehicle.engineDescription ? <Info label="Motorização" value={vehicle.engineDescription} /> : null}
        {vehicle.usageType ? <Info label="Uso" value={usageLabel(vehicle.usageType)} /> : null}
        {!vehicle.brandName || !vehicle.modelName ? (
          <Text style={styles.hint}>Marca ou modelo informados por você.</Text>
        ) : null}
      </Card>

      <Card title="Quilometragem">
        <Text style={styles.km} testID="vehicle-km">
          {formatKm(vehicle.currentOdometer)}
        </Text>
        <Button label="Atualizar quilometragem" variant="secondary" onPress={() => setOdometerOpen(true)} />
        <Button
          label="Histórico do hodômetro e correções"
          variant="ghost"
          onPress={() => router.push({ pathname: '/vehicles/[id]/odometer', params: { id: vehicle.id } })}
        />
      </Card>

      <Button
        label="+ Registrar manutenção"
        onPress={() => router.push({ pathname: '/vehicles/[id]/maintenance/new', params: { id: vehicle.id } })}
      />

      <Card title="Manutenções e lembretes">
        <ListRow
          icon="construct-outline"
          title="Histórico de manutenções"
          subtitle={countLabel(counts.maintenances, 'manutenção', 'manutenções')}
          onPress={() => router.push({ pathname: '/vehicles/[id]/maintenance', params: { id: vehicle.id } })}
        />
        {recent.length ? (
          <View style={styles.recent}>
            <Text style={styles.hint}>Mais recentes</Text>
            {recent.map((m) => (
              <MaintenanceRow key={m.id} maintenance={m} onPress={() => router.push({ pathname: '/maintenances/[id]', params: { id: m.id } })} />
            ))}
          </View>
        ) : null}
        <ListRow
          icon="alarm-outline"
          title="Lembretes"
          subtitle={countLabel(counts.reminders, 'lembrete', 'lembretes')}
          onPress={() => router.push({ pathname: '/(tabs)/reminders', params: { veiculo: vehicle.id } })}
        />
        <Button
          label="+ Novo lembrete"
          variant="secondary"
          onPress={() => router.push({ pathname: '/reminders/new', params: { veiculo: vehicle.id } })}
        />
      </Card>

      <Button label="Editar veículo" onPress={() => router.push({ pathname: '/vehicles/[id]/edit', params: { id: vehicle.id } })} />
      <Button
        label="Excluir veículo"
        variant="ghost"
        onPress={() => {
          remove.reset();
          void dependents.refetch();
          setConfirming(true);
        }}
      />

      <ConfirmDialog
        visible={confirming}
        title={`Excluir ${title}?`}
        message={deletionWarning(counts)}
        confirmLabel="Excluir definitivamente"
        destructive
        loading={remove.isPending}
        error={remove.isError ? errorMessage(remove.error) : null}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => {
              setConfirming(false);
              router.dismissTo('/garage');
            },
          })
        }
      />
      <OdometerDialog vehicle={vehicle} visible={odometerOpen} onClose={() => setOdometerOpen(false)} />
    </Screen>
  );
}

function countLabel(n: number, one: string, many: string) {
  return n === 0 ? `Nenhum registro` : `${n} ${n === 1 ? one : many}`;
}

function Info({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, muted && { color: colors.textMuted }]}>{value}</Text>
    </View>
  );
}

/** Atualização manual do hodômetro: só valores maiores que o último registrado. */
function OdometerDialog({ vehicle, visible, onClose }: { vehicle: Vehicle; visible: boolean; onClose(): void }) {
  const update = useUpdateOdometer(vehicle.id);
  const { control, handleSubmit, reset } = useForm<OdometerUpdateInput>({
    resolver: zodResolver(odometerUpdateSchema),
    defaultValues: { odometer: '' },
  });
  const close = () => {
    reset({ odometer: '' });
    update.reset();
    onClose();
  };
  const submit = handleSubmit(({ odometer }) => update.mutate(parseKm(odometer), { onSuccess: close }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={update.isPending ? undefined : close} accessibilityLabel="Fechar">
        <Pressable style={styles.dialog} role="dialog" aria-label="Atualizar quilometragem" onPress={() => undefined}>
          <Text style={styles.dialogTitle} accessibilityRole="header">
            Atualizar quilometragem
          </Text>
          <Text style={styles.hint}>Último registro: {formatKm(vehicle.currentOdometer)}. O novo valor precisa ser maior.</Text>
          <FormTextField
            control={control}
            name="odometer"
            label="Nova quilometragem"
            keyboardType="number-pad"
            inputMode="numeric"
            testID="odometer-input"
            onSubmitEditing={() => void submit()}
          />
          {update.isError ? <Notice tone="danger" message={errorMessage(update.error)} /> : null}
          <Button label="Salvar quilometragem" onPress={() => void submit()} loading={update.isPending} />
          <Button label="Cancelar" variant="ghost" onPress={close} disabled={update.isPending} />
          <Text style={styles.hint}>Digitou errado antes? Use “Histórico do hodômetro e correções”: a correção pede um motivo e fica registrada.</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { ...typography.heading, color: colors.text },
  info: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 2 },
  infoLabel: { ...typography.body, color: colors.textMuted },
  infoValue: { ...typography.bodyStrong, color: colors.text, flexShrink: 1, textAlign: 'right' },
  km: { ...typography.title, color: colors.text },
  hint: { ...typography.caption, color: colors.textMuted },
  recent: { gap: spacing.xs, paddingLeft: spacing.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', padding: spacing.lg },
  dialog: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 460, alignSelf: 'center' },
  dialogTitle: { ...typography.heading, color: colors.text },
});
