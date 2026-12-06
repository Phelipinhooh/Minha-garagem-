import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, Text, View } from 'react-native';

import { OcrDataCard } from '@/components/maintenance/OcrDataCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { formatIsoDateBR } from '@/domain/dates';
import { categoryLabel, formatBRL, warrantyLabel } from '@/domain/maintenance';
import { formatKm } from '@/domain/vehicle';
import { pickCompressedImage } from '@/features/maintenance/useInvoiceOcr';
import {
  useDeleteMaintenance,
  useInvoiceUrl,
  useMaintenance,
  useRemoveInvoice,
  useReplaceInvoice,
} from '@/features/maintenance/useMaintenances';
import { useVehicle } from '@/features/vehicles/useVehicles';
import { errorMessage } from '@/services/errors';
import type { Maintenance } from '@/services/maintenance/maintenanceService';
import { colors, radius, spacing, typography } from '@/theme';

/** Detalhe da manutenção (seção 11.3): dados, itens, nota fiscal, dados do OCR, edição e exclusão. */
export default function MaintenanceDetailScreen() {
  const { id, saved, invoiceFailed } = useLocalSearchParams<{ id: string; saved?: string; invoiceFailed?: string }>();
  const maintenance = useMaintenance(id);

  if (maintenance.isPending) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }
  if (maintenance.isError || !maintenance.data) {
    return (
      <Screen scroll>
        <Notice tone="danger" message={maintenance.isError ? errorMessage(maintenance.error) : 'Manutenção não encontrada.'} />
        <Button label="Voltar para a Garagem" variant="secondary" onPress={() => router.dismissTo('/garage')} />
      </Screen>
    );
  }
  return <MaintenanceDetail maintenance={maintenance.data} saved={saved === '1'} invoiceFailed={invoiceFailed === '1'} />;
}

function MaintenanceDetail({ maintenance: m, saved, invoiceFailed }: { maintenance: Maintenance; saved: boolean; invoiceFailed: boolean }) {
  const vehicle = useVehicle(m.vehicleId);
  const invoiceUrl = useInvoiceUrl(m.invoice?.filePath);
  const replaceInvoice = useReplaceInvoice(m.id);
  const removeInvoice = useRemoveInvoice();
  const remove = useDeleteMaintenance(m);
  const [confirming, setConfirming] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const amount = formatBRL(m.amount);
  const warranty = warrantyLabel(
    {
      type: m.warrantyType,
      days: m.warrantyDays,
      months: m.warrantyMonths,
      odometer: m.warrantyOdometer,
      expirationDate: m.warrantyExpirationDate,
    },
    m.maintenanceDate,
    m.odometer,
  );

  async function attach() {
    setInvoiceError(null);
    try {
      const image = await pickCompressedImage(Platform.OS === 'web' ? 'library' : 'camera', () => setPicking(true));
      if (image) await replaceInvoice.mutateAsync(image.bytes);
    } catch (error) {
      setInvoiceError(errorMessage(error));
    } finally {
      setPicking(false);
    }
  }

  return (
    <Screen scroll contentStyle={styles.content}>
      <Stack.Screen options={{ title: m.itemName }} />
      {saved ? (
        <Notice
          tone="success"
          message={
            m.isRetroactive
              ? 'Manutenção salva no histórico. Como é anterior ao cadastro do veículo, o hodômetro atual não muda.'
              : `Manutenção salva. Hodômetro do veículo: ${formatKm(vehicle.data?.currentOdometer ?? m.odometer)}.`
          }
        />
      ) : null}
      {invoiceFailed ? (
        <Notice tone="warning" message="A manutenção foi salva, mas não foi possível anexar a foto da nota. Tente anexar de novo abaixo." />
      ) : null}

      <Card title={categoryLabel(m.categoryName, m.customType)}>
        <Text style={styles.title} accessibilityRole="header" testID="maintenance-title">
          {m.itemName}
        </Text>
        {m.itemBrand ? <Info label="Marca" value={m.itemBrand} /> : null}
        {m.itemModel ? <Info label="Modelo" value={m.itemModel} /> : null}
        <Info label="Data" value={formatIsoDateBR(m.maintenanceDate)} testID="maintenance-detail-date" />
        <Info label="Quilometragem" value={formatKm(m.odometer)} testID="maintenance-detail-km" />
        <Info label="Valor pago" value={amount || 'Não informado'} muted={!amount} testID="maintenance-detail-amount" />
        {m.workshopName ? <Info label="Oficina ou local" value={m.workshopName} testID="maintenance-detail-workshop" /> : null}
        <Info label="Garantia" value={warranty} testID="maintenance-detail-warranty" />
        {m.isRetroactive ? <Text style={styles.hint}>Registrada com data anterior ao cadastro do veículo.</Text> : null}
        {m.ocrReviewed ? <Text style={styles.hint}>Dados lidos da nota no aparelho e revisados por você.</Text> : null}
      </Card>

      {m.items.length ? (
        <Card title="Itens">
          {m.items.map((item) => (
            <View key={item.id} style={styles.item}>
              <Text style={styles.itemName}>
                {item.quantity && item.quantity !== 1 ? `${item.quantity}× ` : ''}
                {item.itemName}
                {item.itemBrand ? ` · ${item.itemBrand}` : ''}
              </Text>
              <Text style={styles.itemValue}>{formatBRL(item.totalAmount)}</Text>
            </View>
          ))}
          {amount ? <Text style={styles.hint}>Valores de cada item. O total pago é {amount}.</Text> : null}
        </Card>
      ) : null}

      {m.notes ? (
        <Card title="Observações">
          <Text style={styles.body}>{m.notes}</Text>
        </Card>
      ) : null}

      <Card title="Nota fiscal">
        {m.invoice ? (
          invoiceUrl.data ? (
            <Image source={{ uri: invoiceUrl.data }} style={styles.invoice} resizeMode="contain" accessibilityLabel="Foto da nota fiscal" testID="maintenance-invoice" />
          ) : (
            <ActivityIndicator color={colors.primary} />
          )
        ) : (
          <Text style={styles.hint}>Nenhuma foto de nota anexada.</Text>
        )}
        {invoiceError ? <Notice tone="danger" message={invoiceError} /> : null}
        {replaceInvoice.isError ? <Notice tone="danger" message={errorMessage(replaceInvoice.error)} /> : null}
        {removeInvoice.isError ? <Notice tone="danger" message={errorMessage(removeInvoice.error)} /> : null}
        <Button
          label={m.invoice ? 'Trocar foto da nota' : 'Anexar foto da nota'}
          variant="secondary"
          loading={picking || replaceInvoice.isPending}
          onPress={() => void attach()}
        />
        {m.invoice ? (
          <Button
            label="Remover foto da nota"
            variant="ghost"
            loading={removeInvoice.isPending}
            onPress={() => removeInvoice.mutate({ attachmentId: m.invoice!.id, path: m.invoice!.filePath })}
          />
        ) : null}
        <Text style={styles.hint}>A foto fica guardada de forma privada: só você consegue abrir.</Text>
      </Card>

      {m.ocr ? <OcrDataCard ocr={m.ocr} /> : null}

      <Button label="Editar manutenção" onPress={() => router.push({ pathname: '/maintenances/[id]/edit', params: { id: m.id } })} />
      <Button
        label="Excluir manutenção"
        variant="ghost"
        onPress={() => {
          remove.reset();
          setConfirming(true);
        }}
      />

      <ConfirmDialog
        visible={confirming}
        title="Excluir esta manutenção?"
        message={`A manutenção${m.invoice ? ', a foto da nota' : ''} e os itens serão apagados. A quilometragem registrada continua no histórico do hodômetro e o km atual do veículo não diminui.`}
        confirmLabel="Excluir manutenção"
        destructive
        loading={remove.isPending}
        error={remove.isError ? errorMessage(remove.error) : null}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => {
              setConfirming(false);
              router.dismissTo({ pathname: '/vehicles/[id]', params: { id: m.vehicleId } });
            },
          })
        }
      />
    </Screen>
  );
}

function Info({ label, value, muted, testID }: { label: string; value: string; muted?: boolean; testID?: string }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, muted && { color: colors.textMuted }]} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { ...typography.heading, color: colors.text },
  body: { ...typography.body, color: colors.text },
  info: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 2 },
  infoLabel: { ...typography.body, color: colors.textMuted },
  infoValue: { ...typography.bodyStrong, color: colors.text, flexShrink: 1, textAlign: 'right' },
  hint: { ...typography.caption, color: colors.textMuted },
  item: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.xs },
  itemName: { ...typography.body, color: colors.text, flex: 1 },
  itemValue: { ...typography.bodyStrong, color: colors.text },
  invoice: { width: '100%', height: 360, borderRadius: radius.md, backgroundColor: colors.background },
});
