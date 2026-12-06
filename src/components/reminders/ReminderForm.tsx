import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, Text } from 'react-native';

import { Checkbox } from '@/components/forms/Checkbox';
import { DateField } from '@/components/forms/DateField';
import { FormTextField } from '@/components/forms/FormTextField';
import { SelectField } from '@/components/forms/SelectField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { todayISO } from '@/domain/dates';
import { formatKm, vehicleTitle } from '@/domain/vehicle';
import { useMaintenanceCategories } from '@/features/maintenance/useMaintenances';
import { buildReminderSchema, toReminderInput, type ReminderFormValues, type ReminderInput } from '@/schemas/reminder';
import { errorMessage } from '@/services/errors';
import { notificationService } from '@/services/notifications';
import type { Vehicle } from '@/services/vehicles/vehicleService';
import { colors, spacing, typography } from '@/theme';

interface ReminderFormProps {
  mode: 'create' | 'edit';
  vehicles: Vehicle[];
  initialValues: ReminderFormValues;
  initialCategoryName?: string;
  submitLabel: string;
  submitting?: boolean;
  submitError?: string | null;
  onSubmit(input: ReminderInput): void;
}

/**
 * Lembrete simples (seção 12.1): veículo, tipo, descrição, data e/ou km
 * previstos. Pelo menos um critério de vencimento é obrigatório. O veículo
 * não muda na edição.
 */
export function ReminderForm({ mode, vehicles, initialValues, initialCategoryName, submitLabel, submitting, submitError, onSubmit }: ReminderFormProps) {
  const today = todayISO();
  const { control, handleSubmit, setValue, clearErrors, formState } = useForm<ReminderFormValues>({
    defaultValues: initialValues,
    // O schema depende do km do veículo escolhido: resolvido a cada envio.
    resolver: (values, context, options) => {
      const vehicle = vehicles.find((v) => v.id === values.vehicleId);
      return zodResolver(buildReminderSchema({ today, currentOdometer: vehicle?.currentOdometer ?? null }))(values, context, options);
    },
  });
  const { errors } = formState;
  const vehicleId = useWatch({ control, name: 'vehicleId' });
  const categoryId = useWatch({ control, name: 'categoryId' });
  const vehicle = useMemo(() => vehicles.find((v) => v.id === vehicleId), [vehicles, vehicleId]);
  const categories = useMaintenanceCategories(vehicle?.vehicleTypeId);
  const categoryName = categories.data?.find((c) => c.id === categoryId)?.name ?? (categoryId === initialValues.categoryId ? initialCategoryName : undefined);

  return (
    <>
      <Card title="Lembrete">
        <SelectField
          label="Veículo"
          placeholder="Escolha o veículo"
          options={vehicles.map((v) => ({ id: v.id, name: vehicleTitle(v) }))}
          displayValue={vehicle ? vehicleTitle(vehicle) : ''}
          disabled={mode === 'edit'}
          error={errors.vehicleId?.message}
          testID="reminder-vehicle"
          onSelect={(o) => {
            setValue('vehicleId', o.id);
            setValue('categoryId', ''); // o tipo depende do tipo de veículo
            clearErrors(['vehicleId', 'categoryId', 'targetOdometer']);
          }}
        />
        {vehicle ? <Text style={styles.hint}>Quilometragem atual: {formatKm(vehicle.currentOdometer)}.</Text> : null}
        <SelectField
          label="Tipo de manutenção"
          placeholder={vehicle ? 'Escolha o tipo' : 'Escolha o veículo primeiro'}
          options={categories.data ?? []}
          displayValue={categoryName ?? ''}
          disabled={!vehicle}
          loading={categories.isFetching}
          error={errors.categoryId?.message}
          testID="reminder-category"
          onSelect={(c) => {
            setValue('categoryId', c.id);
            clearErrors('categoryId');
          }}
        />
        {categories.isError ? <Notice tone="danger" message={errorMessage(categories.error)} /> : null}
        <FormTextField control={control} name="description" label="Descrição" placeholder="Ex.: Troca de óleo e filtro" maxLength={120} testID="reminder-description" />
      </Card>

      <Card title="Quando avisar">
        <Text style={styles.hint}>Informe a data, a quilometragem ou as duas. Com as duas, vale a que chegar primeiro.</Text>
        <Controller
          control={control}
          name="targetDate"
          render={({ field, fieldState }) => (
            <DateField label="Data prevista" value={field.value} onChange={field.onChange} min={today} error={fieldState.error?.message} testID="reminder-date" />
          )}
        />
        <FormTextField
          control={control}
          name="targetOdometer"
          label="Quilometragem prevista"
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="Ex.: 35.000"
          testID="reminder-odometer"
        />
      </Card>

      <Card title="Detalhes">
        <FormTextField control={control} name="notes" label="Observações (opcional)" multiline maxLength={1000} testID="reminder-notes" />
        <Controller
          control={control}
          name="notificationEnabled"
          render={({ field }) => (
            <Checkbox
              checked={field.value}
              onChange={field.onChange}
              label="Avisar neste aparelho"
              testID="reminder-notify"
            />
          )}
        />
        {!notificationService.supported ? (
          <Text style={styles.hint}>Na versão web (iPhone pela Tela de Início) não enviamos notificações nesta fase; o lembrete fica sempre visível na aba Lembretes.</Text>
        ) : null}
      </Card>

      {submitError ? <Notice tone="danger" message={submitError} /> : null}
      <Button label={submitLabel} onPress={handleSubmit((v) => onSubmit(toReminderInput(v)))} loading={submitting} testID="reminder-submit" />
    </>
  );
}

const styles = StyleSheet.create({
  hint: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.xs },
});
