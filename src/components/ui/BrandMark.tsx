import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '@/theme';

// Casa do logotipo provisório (gerada por scripts/generate-brand-assets.mjs).
const house = require('../../../assets/brand/house.png');

interface BrandMarkProps {
  size?: 'sm' | 'lg';
  onDark?: boolean;
}

export function BrandMark({ size = 'lg', onDark = true }: BrandMarkProps) {
  const width = size === 'lg' ? 128 : 40;
  return (
    <View style={[styles.row, size === 'lg' && styles.column]} accessibilityRole="header" accessibilityLabel="Minha Garagem">
      <Image source={house} style={{ width, height: width * (620 / 704) }} resizeMode="contain" />
      <Text
        style={[
          size === 'lg' ? styles.titleLg : styles.titleSm,
          { color: onDark ? colors.textOnBrand : colors.text },
        ]}
      >
        Minha Garagem
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  column: { flexDirection: 'column', gap: spacing.lg },
  titleLg: { ...typography.title, fontSize: 30 },
  titleSm: { ...typography.heading },
});
