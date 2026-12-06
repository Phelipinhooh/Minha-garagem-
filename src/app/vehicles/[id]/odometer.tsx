import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ActivityIndicator, Modal, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { formatDateTimeBR, formatIsoDateBR } from '@/domain/dates';
import { correctionBounds, readingSourceLabel } from '@/domain/history';
import { formatKm, vehicleTitle } from '@/domain/vehicle';
import { useCorrections, useCorrectReading, useReadings } from '@/features/odometer/useOdometer';
import { useVehicle } from '@/features/vehicles/useVehicles';
import { boundsHint, buildOdometerCorrectionSchema, type OdometerCorrectionValues } from '@/schemas/odometerCorrection';
import { parseKm } from '@/schemas/vehicle';
import { errorMessage } from '@/services/errors';
import type { OdometerReading } from '@/services/odometer/odometerService';
import { colors, radius, spacing, typography } from '@/theme';

/**
 * Histórico do hodômetro (D5, seções 8.6 e 11.4): todas as leituras do
 * veículo e a correção auditada de um registro errado. A correção é a única
 * forma de reduzir a quilometragem: exige motivo, respeita a ordem das
 * leituras vizinhas (regra no banco) e fica registrada.
 */
export default function OdometerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicle = useVehicle(id);
  const readings = useReadings(id);
  const corrections = useCorrections(id);
  const [editing, setEditing] = useState<OdometerReading | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const newestFirst = useMemo(() => [...(readings.data ?? [])].reverse(), [readings.data]);

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={readings.isRefetching} onRefresh={() => void Promise.all([readings.refetch(), corrections.refetch()])} />
      }
    >
      <Stack.Screen options={{ title: vehicle.data ? `Hodômetro · ${vehicleTitle(vehicle.data)}` : 'Hodômetro' }} />
      {vehicle.data ? (
        <Card title="Quilometragem atual">
          <Text style={styles.km} testID="odometer-current">
            {formatKm(vehicle.data.currentOdometer)}
          </Text>
          <Text style={styles.hint}>
            Encontrou um registro errado? Toque em “Corrigir” na leitura. A correção pede um motivo, mantém a ordem das leituras e fica
            registrada abaixo.
          </Text>
        </Card>
      ) : null}
      {done ? <Notice tone="success" message={done} /> : null}

      <Card title="Leituras">
        {readings.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {readings.isError ? <Notice tone="danger" message={errorMessage(readings.error)} /> : null}
        {newestFirst.map((r) => (
          <View key={r.id} style={styles.reading} testID={`odometer-reading-${r.odometer}`}>
            <View style={styles.readingBody}>
              <Text style={styles.readingKm}>{formatKm(r.odometer)}</Text>
              <Text style={styles.meta}>
                {formatIsoDateBR(r.readingDate)} · {readingSourceLabel(r.sourceType)}
                {r.maintenanceItemName ? ` · ${r.maintenanceItemName}` : ''}
              </Text>
            </View>
            <Button
              label="Corrigir"
              variant="ghost"
              onPress={() => {
                setDone(null);
                setEditing(r);
              }}
              testID={`odometer-correct-${r.odometer}`}
            />
          </View>
        ))}
      </Card>

      <Card title="Correções registradas">
        {corrections.data && corrections.data.length === 0 ? <Text style={styles.hint}>Nenhuma correção até agora.</Text> : null}
        {(corrections.data ?? []).map((c) => (
          <View key={c.id} style={styles.correction} testID="odometer-correction">
            <Text style={styles.readingKm}>
              {formatKm(c.oldValue)} → {formatKm(c.newValue)}
            </Text>
            <Text style={styles.meta}>
              Leitura de {formatIsoDateBR(c.readingDate)} · corrigida em {formatDateTimeBR(c.createdAt)}
            </Text>
            <Text style={styles.reason}>Motivo: {c.reason}</Text>
          </View>
        ))}
      </Card>

      {editing ? (
        <CorrectionDialog
          reading={editing}
          readings={readings.data ?? []}
          onClose={() => setEditing(null)}
          onDone={(current) => {
            setEditing(null);
            setDone(`Correção registrada. Quilometragem atual do veículo: ${formatKm(current)}.`);
          }}
        />
      ) : null}
    </Screen>
  );
}

function CorrectionDialog({
  reading,
  readings,
  onClose,
  onDone,
}: {
  reading: OdometerReading;
  readings: OdometerReading[];
  onClose(): void;
  onDone(currentOdometer: number): void;
}) {
  const bounds = useMemo(() => correctionBounds(readings, reading.id), [readings, reading.id]);
  const correct = useCorrectReading();
  const [confirming, setConfirming] = useState<{ km: number; reason: string } | null>(null);
  const { control, handleSubmit } = useForm<OdometerCorrectionValues>({
    resolver: zodResolver(buildOdometerCorrectionSchema(reading.odometer, bounds)),
    defaultValues: { odometer: '', reason: '' },
  });
  const review = handleSubmit(({ odometer, reason }) => {
    correct.reset();
    setConfirming({ km: parseKm(odometer), reason: reason.trim() });
  });
  const confirm = () =>
    confirming &&
    correct.mutate(
      { readingId: reading.id, newValue: confirming.km, reason: confirming.reason },
      { onSuccess: (r) => onDone(r.currentOdometer) },
    );
  const close = correct.isPending ? undefined : onClose;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Fechar">
        <Pressable style={styles.dialog} role="dialog" aria-label="Corrigir leitura do hodômetro" onPress={() => undefined}>
          <Text style={styles.dialogTitle} accessibilityRole="header">
            Corrigir leitura
          </Text>
          <Text style={styles.hint}>
            Leitura de {formatIsoDateBR(reading.readingDate)} ({readingSourceLabel(reading.sourceType)}): {formatKm(reading.odometer)}.
          </Text>
          {!confirming ? (
            <>
              <Text style={styles.hint} testID="odometer-bounds">
                Para manter a ordem das leituras, {boundsHint(bounds)}.
              </Text>
              <FormTextField
                control={control}
                name="odometer"
                label="Quilometragem correta"
                keyboardType="number-pad"
                inputMode="numeric"
                testID="odometer-correction-value"
              />
              <FormTextField
                control={control}
                name="reason"
                label="Motivo da correção"
                placeholder="Ex.: digitei um número a mais na nota"
                multiline
                maxLength={500}
                testID="odometer-correction-reason"
              />
              <Button label="Revisar correção" onPress={() => void review()} />
              <Button label="Cancelar" variant="ghost" onPress={onClose} />
            </>
          ) : (
            <>
              <Text style={styles.confirm} testID="odometer-correction-summary">
                {formatKm(reading.odometer)} → {formatKm(confirming.km)}
              </Text>
              <Text style={styles.reason}>Motivo: {confirming.reason}</Text>
              <Text style={styles.hint}>
                A correção fica registrada com o motivo e não pode ser apagada.
                {reading.maintenanceItemName ? ' O km da manutenção vinculada também muda.' : ''}
                {confirming.km < reading.odometer ? ' Se esta for a maior leitura, o km atual do veículo diminui.' : ''}
              </Text>
              {correct.isError ? <Notice tone="danger" message={errorMessage(correct.error)} /> : null}
              <Button label="Confirmar correção" onPress={() => void confirm()} loading={correct.isPending} testID="odometer-correction-confirm" />
              <Button label="Voltar" variant="ghost" onPress={() => setConfirming(null)} disabled={correct.isPending} />
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 720, width: '100%', alignSelf: 'center' },
  km: { ...typography.title, color: colors.text },
  hint: { ...typography.caption, color: colors.textMuted },
  reading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  readingBody: { flex: 1, gap: 2 },
  readingKm: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
  correction: { gap: 2, paddingVertical: spacing.xs },
  reason: { ...typography.body, color: colors.text },
  confirm: { ...typography.heading, color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', padding: spacing.lg },
  dialog: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 460, alignSelf: 'center' },
  dialogTitle: { ...typography.heading, color: colors.text },
});
