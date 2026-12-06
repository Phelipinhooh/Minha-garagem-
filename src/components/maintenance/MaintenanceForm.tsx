import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';

import { Checkbox } from '@/components/forms/Checkbox';
import { DateField } from '@/components/forms/DateField';
import { FormTextField } from '@/components/forms/FormTextField';
import { SegmentedChoice } from '@/components/forms/SegmentedChoice';
import { SelectField } from '@/components/forms/SelectField';
import { TextField } from '@/components/forms/TextField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { TextLink } from '@/components/ui/TextLink';
import { todayISO } from '@/domain/dates';
import { isOtherCategory, warrantyLabel, warrantyTypeLabels, type WarrantyType } from '@/domain/maintenance';
import { invoiceToForm, ocrExtractedData, type SuggestedField } from '@/domain/ocr/invoiceToForm';
import { parseOdometer } from '@/domain/ocr/parseOdometer';
import { formatKm } from '@/domain/vehicle';
import { useCreateCategory, useMaintenanceCategories, type OcrToSave } from '@/features/maintenance/useMaintenances';
import { pickCompressedImage, useInvoiceOcr } from '@/features/maintenance/useInvoiceOcr';
import {
  buildMaintenanceSchema,
  toMaintenanceInput,
  type MaintenanceFormOutput,
  type MaintenanceFormValues,
  type MaintenanceInput,
  type OdometerContext,
} from '@/schemas/maintenance';
import { parseKm } from '@/schemas/vehicle';
import { errorMessage } from '@/services/errors';
import type { ImageBytes } from '@/services/image/readImageBytes';
import { ocrProvider } from '@/services/ocr/provider';
import { colors, radius, spacing, typography } from '@/theme';

export interface MaintenanceFormSubmit {
  input: MaintenanceInput;
  /** Foto da nota já comprimida (só no cadastro). */
  invoice: ImageBytes | null;
  /** Campos do OCR que o usuário revisou (nunca o texto bruto). */
  ocr: OcrToSave | null;
}

interface MaintenanceFormProps {
  mode: 'create' | 'edit';
  vehicleTypeId: string;
  initialValues: MaintenanceFormValues;
  initialCategoryName?: string;
  /** Cadastro: último km do veículo (validação imediata). */
  odometerContext?: OdometerContext | null;
  submitLabel: string;
  submitting?: boolean;
  submitError?: string | null;
  onSubmit(values: MaintenanceFormSubmit): void;
}

const warrantyOptions = (Object.keys(warrantyTypeLabels) as WarrantyType[]).map((value) => ({ value, label: warrantyTypeLabels[value] }));

/**
 * Registro e edição de manutenção (seções 10.1 a 10.7). A leitura da nota
 * (OCR no aparelho) só sugere: o usuário revisa, corrige e confirma antes
 * de salvar. O km é sempre digitável; a foto do painel só sugere o valor.
 */
export function MaintenanceForm({
  mode,
  vehicleTypeId,
  initialValues,
  initialCategoryName,
  odometerContext,
  submitLabel,
  submitting,
  submitError,
  onSubmit,
}: MaintenanceFormProps) {
  const today = todayISO();
  const schema = useMemo(
    () => buildMaintenanceSchema({ today, odometerContext: mode === 'create' ? odometerContext : null }),
    [today, mode, odometerContext],
  );
  const { control, handleSubmit, setValue, getValues, clearErrors, formState } = useForm<MaintenanceFormValues, unknown, MaintenanceFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });
  const items = useFieldArray({ control, name: 'items', keyName: 'fieldKey' });
  const [categoryId, categoryIsOther, maintenanceDate, odometer, warrantyType, warrantyValue, warrantyDate] = useWatch({
    control,
    name: ['categoryId', 'categoryIsOther', 'maintenanceDate', 'odometer', 'warrantyType', 'warrantyValue', 'warrantyDate'],
  });
  const watched = useWatch({ control });

  const categories = useMaintenanceCategories(vehicleTypeId);
  const createCategory = useCreateCategory();
  const [newCategoryOpen, setNewCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Campos preenchidos pelo OCR: mostram "Lido da nota, confira" até o usuário mudar.
  const [suggested, setSuggested] = useState<Partial<Record<SuggestedField, string>>>({});
  const [reviewed, setReviewed] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const ocr = useInvoiceOcr((draft) => {
    const s = invoiceToForm(draft, { today, currentItemName: getValues('itemName') });
    const marks: Partial<Record<SuggestedField, string>> = {};
    if (s.workshopName) setValue('workshopName', (marks.workshopName = s.workshopName));
    if (s.maintenanceDate) setValue('maintenanceDate', (marks.maintenanceDate = s.maintenanceDate));
    if (s.amount) setValue('amount', (marks.amount = s.amount));
    if (s.itemBrand) setValue('itemBrand', (marks.itemBrand = s.itemBrand));
    if (s.itemName) setValue('itemName', (marks.itemName = s.itemName));
    if (s.items.length) {
      items.replace(s.items);
      marks.items = 'yes';
    }
    setSuggested(marks);
    setReviewed(false);
    clearErrors();
  });

  const [odoState, setOdoState] = useState<{ busy: boolean; message: string | null; value: string | null }>({ busy: false, message: null, value: null });

  async function readOdometerPhoto(source: 'camera' | 'library') {
    try {
      const image = await pickCompressedImage(source, () => setOdoState({ busy: true, message: null, value: null }));
      if (!image) return;
      const text = (await ocrProvider.recognize(image.uri)).text;
      const km = parseOdometer(text, odometerContext?.lastOdometer);
      if (km === undefined) {
        setOdoState({ busy: false, message: 'Não identificamos a quilometragem na foto. Digite o valor do painel.', value: null });
      } else {
        setValue('odometer', String(km), { shouldValidate: true });
        setOdoState({ busy: false, message: null, value: String(km) });
      }
    } catch (error) {
      setOdoState({ busy: false, message: `${errorMessage(error)} Digite o valor do painel.`, value: null });
    }
  }

  const ocrApplied = Object.keys(suggested).length > 0;
  const badge = (field: SuggestedField, current: string | undefined) =>
    suggested[field] !== undefined && suggested[field] === current ? <Text style={styles.badge}>Lido da nota, confira</Text> : null;

  const categoryName =
    categories.data?.find((c) => c.id === categoryId)?.name ?? (categoryId === initialValues.categoryId ? initialCategoryName : undefined);

  const submit = handleSubmit((values) => {
    if (ocrApplied && !reviewed) {
      setReviewError('Confirme que você conferiu os dados lidos da nota.');
      return;
    }
    onSubmit({
      input: toMaintenanceInput(values),
      invoice: ocr.image?.bytes ?? null,
      ocr: ocrApplied && ocr.draft && ocr.provider ? { provider: ocr.provider, extractedData: ocrExtractedData(ocr.draft) } : null,
    });
  });

  const warrantyPreview =
    warrantyType !== 'none' && maintenanceDate && odometer
      ? warrantyLabel(
          {
            type: warrantyType,
            days: Number(warrantyValue) || null,
            months: Number(warrantyValue) || null,
            odometer: parseKm(warrantyValue || '0') || null,
            expirationDate: warrantyDate || null,
          },
          maintenanceDate,
          parseKm(odometer) || 0,
        )
      : null;
  const errors = formState.errors;

  return (
    <View style={styles.root}>
      {mode === 'create' ? (
        <Card title="Nota fiscal (opcional)">
          <Text style={styles.hint}>
            Fotografe a nota ou escolha uma imagem: a leitura acontece no próprio aparelho e só sugere os campos. Você confere tudo antes de salvar.
          </Text>
          {ocr.image ? <Image source={{ uri: ocr.image.uri }} style={styles.invoice} resizeMode="contain" accessibilityLabel="Foto da nota fiscal" /> : null}
          {Platform.OS !== 'web' ? (
            <Button label="Fotografar nota fiscal" variant="secondary" onPress={() => void ocr.pick('camera')} disabled={ocr.busy} />
          ) : null}
          <Button
            label={Platform.OS === 'web' ? (ocr.image ? 'Trocar foto da nota' : 'Fotografar ou escolher a nota') : 'Escolher da galeria'}
            variant="secondary"
            onPress={() => void ocr.pick('library')}
            loading={ocr.busy}
          />
          {ocr.status === 'reading' || ocr.status === 'preparing' ? (
            <Notice
              message={
                ocr.progress?.stage === 'recognizing'
                  ? `Lendo a nota no aparelho... ${ocr.progress.progress !== undefined ? Math.round(ocr.progress.progress * 100) + '%' : ''}`
                  : 'Preparando a leitura (no primeiro uso o leitor é baixado do próprio site e fica guardado)...'
              }
            />
          ) : null}
          {ocr.status === 'done' && ocr.draft ? (
            <Notice
              tone={ocrApplied ? 'success' : 'warning'}
              message={
                ocrApplied
                  ? `Leitura concluída em ${ocr.seconds?.toFixed(1)} s. Os campos marcados com “Lido da nota, confira” foram preenchidos: revise e corrija antes de salvar.${ocr.draft.missing.length ? ` Não consegui ler: ${ocr.draft.missing.join(', ')}. Preencha à mão ou tente ler de novo com a nota mais perto e bem iluminada.` : ''}`
                  : 'Não conseguimos identificar dados nesta foto. A foto continua anexada; preencha os campos manualmente.'
              }
            />
          ) : null}
          {ocr.error ? <Notice tone="danger" message={ocr.error} /> : null}
          {ocr.image && !ocr.busy ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="Ler de novo" variant="ghost" onPress={() => void ocr.reprocess()} />
              </View>
              <View style={styles.flex}>
                <Button
                  label="Remover foto"
                  variant="ghost"
                  onPress={() => {
                    ocr.clear();
                    setSuggested({});
                    setReviewed(false);
                  }}
                />
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      <Card title="Serviço">
        <SelectField
          label="Tipo de manutenção"
          placeholder="Escolha o tipo"
          options={categories.data ?? []}
          displayValue={categoryName ?? ''}
          loading={categories.isFetching}
          error={errors.categoryId?.message}
          testID="maintenance-category"
          manualLabel="Criar tipo personalizado"
          onSelect={(c) => {
            const category = categories.data?.find((x) => x.id === c.id);
            setValue('categoryId', c.id);
            setValue('categoryIsOther', isOtherCategory(category));
            if (!isOtherCategory(category)) setValue('customType', '');
            clearErrors(['categoryId', 'customType']);
          }}
          onManual={() => {
            createCategory.reset();
            setNewCategoryOpen(true);
          }}
        />
        {categories.isError ? <Notice tone="danger" message={errorMessage(categories.error)} /> : null}
        {newCategoryOpen ? (
          <View style={styles.inlineBox}>
            <TextField
              label="Nome do novo tipo"
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder="Ex.: Polimento"
              maxLength={80}
              testID="maintenance-new-category"
            />
            <Text style={styles.hint}>O tipo personalizado fica só na sua conta e vale para todos os seus veículos.</Text>
            {createCategory.isError ? <Notice tone="danger" message={errorMessage(createCategory.error)} /> : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label="Criar tipo"
                  variant="secondary"
                  loading={createCategory.isPending}
                  onPress={() =>
                    createCategory.mutate(newCategoryName, {
                      onSuccess: (c) => {
                        setValue('categoryId', c.id);
                        setValue('categoryIsOther', false);
                        setValue('customType', '');
                        clearErrors('categoryId');
                        setNewCategoryName('');
                        setNewCategoryOpen(false);
                      },
                    })
                  }
                />
              </View>
              <View style={styles.flex}>
                <Button label="Cancelar" variant="ghost" onPress={() => setNewCategoryOpen(false)} />
              </View>
            </View>
          </View>
        ) : null}
        {categoryIsOther ? (
          <FormTextField control={control} name="customType" label="Qual manutenção?" placeholder="Descreva o tipo" maxLength={80} testID="maintenance-custom-type" />
        ) : null}
        <FormTextField control={control} name="itemName" label="Peça ou serviço" placeholder="Ex.: Óleo 10W40, pastilha de freio" maxLength={120} testID="maintenance-item-name" />
        {badge('itemName', watched.itemName)}
        <View style={styles.row}>
          <View style={styles.flex}>
            <FormTextField control={control} name="itemBrand" label="Marca da peça (opcional)" maxLength={80} testID="maintenance-item-brand" />
            {badge('itemBrand', watched.itemBrand)}
          </View>
          <View style={styles.flex}>
            <FormTextField control={control} name="itemModel" label="Modelo da peça (opcional)" maxLength={80} testID="maintenance-item-model" />
          </View>
        </View>
      </Card>

      {items.fields.length ? (
        <Card title="Itens da nota">
          <Text style={styles.hint}>
            Marque os itens que fazem parte desta manutenção. Estes são os valores de cada item; o total pago fica em “Valor pago”.
          </Text>
          {items.fields.map((field, index) => (
            <View key={field.fieldKey} style={styles.item}>
              <Controller
                control={control}
                name={`items.${index}.selected`}
                render={({ field: f }) => (
                  <Checkbox checked={!!f.value} onChange={f.onChange} label={`Incluir ${field.name || 'item'}`} testID={`maintenance-item-${index}-selected`}>
                    <Text style={styles.itemTitle}>Incluir este item</Text>
                  </Checkbox>
                )}
              />
              <View style={styles.row}>
                <View style={styles.itemName}>
                  <FormTextField control={control} name={`items.${index}.name`} label="Item" maxLength={120} testID={`maintenance-item-${index}-name`} />
                </View>
                <View style={styles.itemAmount}>
                  <FormTextField control={control} name={`items.${index}.amount`} label="Valor (R$)" inputMode="decimal" keyboardType="decimal-pad" testID={`maintenance-item-${index}-amount`} />
                </View>
              </View>
              <TextLink label="Remover item" align="left" onPress={() => items.remove(index)} />
            </View>
          ))}
          {badge('items', suggested.items ? 'yes' : undefined)}
        </Card>
      ) : null}

      <Card title="Data e quilometragem">
        <Controller
          control={control}
          name="maintenanceDate"
          render={({ field, fieldState }) => (
            <DateField label="Data da manutenção" value={field.value} onChange={field.onChange} max={today} error={fieldState.error?.message} testID="maintenance-date" />
          )}
        />
        {badge('maintenanceDate', maintenanceDate)}
        <FormTextField
          control={control}
          name="odometer"
          label="Quilometragem do hodômetro"
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="Ex.: 26000"
          testID="maintenance-odometer"
        />
        {odoState.value && odoState.value === odometer ? <Text style={styles.badge}>Lido da foto do painel, confira</Text> : null}
        {mode === 'create' && odometerContext ? (
          <Text style={styles.hint}>
            Último registro: {formatKm(odometerContext.lastOdometer)}. O valor precisa ser maior (para uma manutenção antiga, informe a data dela).
          </Text>
        ) : (
          <Text style={styles.hint}>A alteração do km respeita a ordem das leituras e nunca reduz o hodômetro atual.</Text>
        )}
        {mode === 'create' && ocrProvider.isAvailable() ? (
          <Button
            label="Sugerir km pela foto do painel"
            variant="ghost"
            loading={odoState.busy}
            onPress={() => void readOdometerPhoto(Platform.OS === 'web' ? 'library' : 'camera')}
          />
        ) : null}
        {odoState.message ? <Notice tone="warning" message={odoState.message} /> : null}
      </Card>

      <Card title="Valor e local">
        <FormTextField control={control} name="amount" label="Valor pago (opcional)" placeholder="Ex.: 85,90" inputMode="decimal" keyboardType="decimal-pad" testID="maintenance-amount" />
        {badge('amount', watched.amount)}
        <FormTextField control={control} name="workshopName" label="Oficina ou local (opcional)" maxLength={120} testID="maintenance-workshop" />
        {badge('workshopName', watched.workshopName)}
      </Card>

      <Card title="Garantia">
        <Controller
          control={control}
          name="warrantyType"
          render={({ field }) => (
            <SegmentedChoice
              label="Tipo de garantia"
              options={warrantyOptions}
              value={field.value}
              onChange={(v) => {
                field.onChange(v ?? 'none');
                setValue('warrantyValue', '');
                setValue('warrantyDate', '');
              }}
              testIDPrefix="maintenance-warranty"
            />
          )}
        />
        {warrantyType === 'days' || warrantyType === 'months' || warrantyType === 'odometer' ? (
          <FormTextField
            control={control}
            name="warrantyValue"
            label={warrantyType === 'days' ? 'Prazo em dias' : warrantyType === 'months' ? 'Prazo em meses' : 'Quilometragem de garantia'}
            keyboardType="number-pad"
            inputMode="numeric"
            testID="maintenance-warranty-value"
          />
        ) : null}
        {warrantyType === 'date' ? (
          <Controller
            control={control}
            name="warrantyDate"
            render={({ field, fieldState }) => (
              <DateField label="Vencimento da garantia" value={field.value} onChange={field.onChange} min={maintenanceDate} error={fieldState.error?.message} testID="maintenance-warranty-date" />
            )}
          />
        ) : null}
        {warrantyPreview && warrantyPreview !== 'Sem garantia' ? (
          <Text style={styles.preview} testID="maintenance-warranty-preview">
            {warrantyPreview}
          </Text>
        ) : null}
      </Card>

      <Card title="Observações (opcional)">
        <FormTextField control={control} name="notes" label="Observações" multiline numberOfLines={4} maxLength={2000} style={styles.notes} testID="maintenance-notes" />
      </Card>

      {ocrApplied ? (
        <Checkbox
          checked={reviewed}
          onChange={(v) => {
            setReviewed(v);
            setReviewError(null);
          }}
          label="Conferi os dados lidos da nota e corrigi o que era preciso"
          error={reviewError ?? undefined}
          testID="maintenance-reviewed"
        />
      ) : null}
      {submitError ? <Notice tone="danger" message={submitError} /> : null}
      <Button label={submitLabel} onPress={submit} loading={submitting} disabled={ocr.busy || odoState.busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg, maxWidth: 640, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  hint: { ...typography.caption, color: colors.textMuted },
  badge: { ...typography.caption, color: colors.warning, fontWeight: '600' },
  preview: { ...typography.bodyStrong, color: colors.text },
  invoice: { width: '100%', height: 240, borderRadius: radius.md, backgroundColor: colors.background },
  inlineBox: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  item: { gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  itemTitle: { ...typography.body, color: colors.text },
  itemName: { flex: 2 },
  itemAmount: { flex: 1 },
  notes: { minHeight: 96, textAlignVertical: 'top', paddingVertical: spacing.sm },
});
