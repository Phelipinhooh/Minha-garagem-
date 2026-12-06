import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { vehicleTypeIcon } from '@/domain/vehicle';
import { colors, radius } from '@/theme';

interface VehiclePhotoProps {
  /** URL assinada (temporária) ou URI local recém-escolhida. */
  uri?: string | null;
  /** Caminho estável no Storage: chave do cache em disco (a URL assinada muda). */
  cacheKey?: string | null;
  typeCode?: string | null;
  /** Lado em px (miniatura) ou 'wide' (largura total, no detalhe e no formulário). */
  size?: number | 'wide';
  label?: string;
}

/** Foto do veículo ou, sem foto, o ícone do tipo. */
export function VehiclePhoto({ uri, cacheKey, typeCode, size = 72, label = 'Foto do veículo' }: VehiclePhotoProps) {
  const wide = size === 'wide';
  const box = wide ? styles.wide : { width: size, height: size };
  if (!uri) {
    return (
      <View style={[styles.placeholder, box]} accessibilityElementsHidden>
        <Ionicons name={vehicleTypeIcon(typeCode)} size={wide ? 64 : size * 0.5} color={colors.textMuted} />
      </View>
    );
  }
  return (
    <Image
      source={cacheKey ? { uri, cacheKey } : { uri }}
      style={[styles.image, box]}
      contentFit="cover"
      transition={150}
      accessibilityLabel={label}
      cachePolicy="disk"
    />
  );
}

const styles = StyleSheet.create({
  wide: { width: '100%', aspectRatio: 16 / 10, maxHeight: 320 },
  placeholder: { borderRadius: radius.md, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  image: { borderRadius: radius.md, backgroundColor: colors.border },
});
