import { zodResolver } from '@hookform/resolvers/zod';
import * as ImagePicker from 'expo-image-picker';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { FormTextField } from '@/components/forms/FormTextField';
import { SegmentedChoice } from '@/components/forms/SegmentedChoice';
import { SelectField } from '@/components/forms/SelectField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { imageLimits } from '@/config/app';
import { OTHER_TYPE_CODE, usageLabels, type UsageType } from '@/domain/vehicle';
import { useCatalogBrands, useCatalogModels, useCatalogTypes } from '@/features/vehicles/useVehicles';
import { buildVehicleSchema, toVehicleInput, type VehicleFormOutput, type VehicleFormValues } from '@/schemas/vehicle';
import { errorMessage } from '@/services/errors';
import { prepareImageForUpload } from '@/services/image/prepareImageForUpload';
import type { ImageBytes } from '@/services/image/readImageBytes';
import type { VehicleInput } from '@/services/vehicles/vehicleService';
import { colors, spacing, typography } from '@/theme';

import { VehiclePhoto } from './VehiclePhoto';

export interface VehicleFormSubmit {
  input: VehicleInput;
  odometer: number;
  /** Foto nova (comprimida); null = remover; undefined = manter. */
  photo: ImageBytes | null | undefined;
}

interface VehicleFormProps {
  mode: 'create' | 'edit';
  initialValues: VehicleFormValues;
  /** Nomes do catálogo já conhecidos (edição), antes de as listas carregarem. */
  initialNames?: { brand?: string | null; model?: string | null };
  initialPhoto?: { uri?: string; cacheKey?: string | null } | null;
  submitLabel: string;
  submitting?: boolean;
  submitError?: string | null;
  onSubmit(values: VehicleFormSubmit): void;
}

const usageOptions = (Object.keys(usageLabels) as UsageType[]).map((value) => ({ value, label: usageLabels[value] }));

/**
 * Cadastro e edição de veículo (seções 8.2 a 8.6). Marca e modelo vêm do
 * catálogo ou são digitados (D6), sem alterar o catálogo oficial.
 */
export function VehicleForm({
  mode,
  initialValues,
  initialNames,
  initialPhoto,
  submitLabel,
  submitting,
  submitError,
  onSubmit,
}: VehicleFormProps) {
  const schema = useMemo(() => buildVehicleSchema(new Date().getFullYear(), { requireOdometer: mode === 'create' }), [mode]);
  const { control, handleSubmit, setValue, clearErrors, formState } = useForm<VehicleFormValues, unknown, VehicleFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });
  const [typeId, typeCode, brandId, modelId] = useWatch({
    control,
    name: ['vehicleTypeId', 'vehicleTypeCode', 'brandId', 'modelId'],
  });
  const [brandManual, setBrandManual] = useState(!initialValues.brandId && !!initialValues.customBrand);
  const [modelManual, setModelManual] = useState(!initialValues.modelId && !!initialValues.customModel);

  const types = useCatalogTypes();
  const brands = useCatalogBrands(typeId || null);
  const models = useCatalogModels(brandId);

  const [photo, setPhoto] = useState<{ bytes: ImageBytes; uri: string } | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const brandName = brands.data?.find((b) => b.id === brandId)?.name ?? (brandId === initialValues.brandId ? initialNames?.brand : null);
  const modelName = models.data?.find((m) => m.id === modelId)?.name ?? (modelId === initialValues.modelId ? initialNames?.model : null);

  const selectType = (id: string | null) => {
    const type = types.data?.find((t) => t.id === id);
    if (!type || type.id === typeId) return;
    setValue('vehicleTypeId', type.id);
    setValue('vehicleTypeCode', type.code);
    setValue('brandId', null);
    setValue('customBrand', '');
    setValue('modelId', null);
    setValue('customModel', '');
    setBrandManual(false);
    setModelManual(false);
    clearErrors('vehicleTypeId');
  };

  async function pickPhoto(source: 'camera' | 'library') {
    setPhotoError(null);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setPhotoError('Sem permissão para usar a câmera. Você pode escolher uma foto da galeria.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
      const picked = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = picked.canceled ? undefined : picked.assets[0];
      if (!asset) return;
      setPhotoBusy(true);
      const prepared = await prepareImageForUpload(asset.uri, asset.width, asset.height, {
        maxSidePx: imageLimits.vehiclePhotoMaxSidePx,
        maxBytes: imageLimits.vehiclePhotoMaxBytes,
      });
      setPhoto({ bytes: { body: prepared.body, size: prepared.size }, uri: prepared.uri });
      setPhotoRemoved(false);
    } catch (error) {
      setPhotoError(errorMessage(error));
    } finally {
      setPhotoBusy(false);
    }
  }

  const submit = handleSubmit((values) => {
    onSubmit({
      input: toVehicleInput(values),
      odometer: Number(values.odometer.replace(/\./g, '')) || 0,
      photo: photo ? photo.bytes : photoRemoved ? null : undefined,
    });
  });

  const shownPhoto = photo ? { uri: photo.uri, cacheKey: null } : photoRemoved ? null : initialPhoto;
  const errors = formState.errors;

  return (
    <View style={styles.root}>
      <Card title="Tipo">
        <SegmentedChoice
          label="Tipo de veículo"
          options={(types.data ?? []).map((t) => ({ value: t.id, label: t.code === OTHER_TYPE_CODE ? 'Outros' : t.name }))}
          value={typeId || null}
          onChange={selectType}
          error={errors.vehicleTypeId?.message}
          testIDPrefix="vehicle-type"
        />
        {types.isError ? <Notice tone="danger" message={errorMessage(types.error)} /> : null}
        {typeCode === OTHER_TYPE_CODE ? (
          <FormTextField control={control} name="otherTypeDescription" label="Qual tipo?" placeholder="Ex.: quadriciclo, trator" testID="vehicle-other-type" />
        ) : null}
      </Card>

      <Card title="Marca e modelo">
        {brandManual ? (
          <FormTextField control={control} name="customBrand" label="Marca" testID="vehicle-custom-brand" />
        ) : (
          <SelectField
            label="Marca"
            placeholder={typeId ? 'Escolha a marca' : 'Escolha o tipo primeiro'}
            options={brands.data ?? []}
            displayValue={brandName ?? ''}
            loading={brands.isFetching}
            disabled={!typeId}
            error={errors.customBrand?.message}
            testID="vehicle-brand"
            onSelect={(b) => {
              setValue('brandId', b.id);
              setValue('customBrand', '');
              setValue('modelId', null);
              setValue('customModel', '');
              setModelManual(false);
              clearErrors(['customBrand', 'customModel']);
            }}
            onManual={() => {
              setValue('brandId', null);
              setValue('modelId', null);
              setBrandManual(true);
              setModelManual(true); // sem marca do catálogo, o modelo também é digitado
            }}
          />
        )}
        {modelManual || brandManual ? (
          <FormTextField control={control} name="customModel" label="Modelo" testID="vehicle-custom-model" />
        ) : (
          <SelectField
            label="Modelo"
            placeholder={brandId ? 'Escolha o modelo' : 'Escolha a marca primeiro'}
            options={models.data ?? []}
            displayValue={modelName ?? ''}
            loading={models.isFetching}
            disabled={!brandId}
            error={errors.customModel?.message}
            testID="vehicle-model"
            onSelect={(m) => {
              setValue('modelId', m.id);
              setValue('customModel', '');
              clearErrors('customModel');
            }}
            onManual={() => {
              setValue('modelId', null);
              setModelManual(true);
            }}
          />
        )}
        {brandManual || modelManual ? (
          <Text style={styles.hint}>
            Informado por você: fica só no seu veículo e não altera a lista oficial.
          </Text>
        ) : null}
        {brandManual || modelManual ? (
          <Button
            label="Voltar para a lista"
            variant="ghost"
            onPress={() => {
              if (brandManual) {
                setBrandManual(false);
                setValue('customBrand', '');
              }
              setModelManual(false);
              setValue('customModel', '');
            }}
          />
        ) : null}
      </Card>

      <Card title="Dados">
        <View style={styles.row}>
          <View style={styles.flex}>
            <FormTextField control={control} name="manufactureYear" label="Ano de fabricação" keyboardType="number-pad" inputMode="numeric" maxLength={4} testID="vehicle-year" />
          </View>
          <View style={styles.flex}>
            <FormTextField control={control} name="modelYear" label="Ano/modelo (opcional)" keyboardType="number-pad" inputMode="numeric" maxLength={4} testID="vehicle-model-year" />
          </View>
        </View>
        <FormTextField control={control} name="engineDescription" label="Cilindrada ou motorização (opcional)" placeholder="Ex.: 1.0, 160 cc" testID="vehicle-engine" />
        <FormTextField
          control={control}
          name="licensePlate"
          label="Placa (opcional)"
          placeholder="ABC-1234 ou ABC1D23"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          testID="vehicle-plate"
        />
        {mode === 'create' ? (
          <FormTextField control={control} name="odometer" label="Quilometragem atual" keyboardType="number-pad" inputMode="numeric" placeholder="Ex.: 25000" testID="vehicle-odometer" />
        ) : (
          <Text style={styles.hint}>A quilometragem é atualizada na tela do veículo, em “Atualizar quilometragem”.</Text>
        )}
        <Controller
          control={control}
          name="usageType"
          render={({ field }) => (
            <SegmentedChoice label="Tipo de uso (opcional)" options={usageOptions} value={field.value} onChange={field.onChange} allowClear testIDPrefix="vehicle-usage" />
          )}
        />
      </Card>

      <Card title="Foto (opcional)">
        <VehiclePhoto uri={shownPhoto?.uri} cacheKey={shownPhoto?.cacheKey} typeCode={typeCode} size="wide" />
        {photoError ? <Notice tone="danger" message={photoError} /> : null}
        {Platform.OS !== 'web' ? (
          <Button label="Tirar foto" variant="secondary" onPress={() => void pickPhoto('camera')} disabled={photoBusy} />
        ) : null}
        <Button
          label={Platform.OS === 'web' ? 'Escolher foto' : 'Escolher da galeria'}
          variant="secondary"
          onPress={() => void pickPhoto('library')}
          loading={photoBusy}
        />
        {shownPhoto?.uri ? (
          <Button
            label="Remover foto"
            variant="ghost"
            onPress={() => {
              setPhoto(null);
              setPhotoRemoved(mode === 'edit' && !!initialPhoto?.uri);
            }}
          />
        ) : null}
        <Text style={styles.hint}>A foto é reduzida no aparelho e fica guardada de forma privada, só para você.</Text>
      </Card>

      {submitError ? <Notice tone="danger" message={submitError} /> : null}
      <Button label={submitLabel} onPress={submit} loading={submitting} disabled={photoBusy} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg, maxWidth: 640, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  hint: { ...typography.caption, color: colors.textMuted },
});
