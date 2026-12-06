/**
 * Paleta central. Cores da marca medidas no logotipo provisório
 * (assets/brand/logo-source.png). Nunca usar códigos de cor direto nas telas.
 */
export const palette = {
  navy900: '#0F172A',
  navy800: '#131C2F',
  navy700: '#1C2739',
  navy600: '#2A3650',
  orange500: '#F66837',
  orange600: '#E0552A',
  pink500: '#EC4899',
  white: '#FFFFFF',
  gray50: '#F6F7F9',
  gray100: '#E7E8EA',
  gray300: '#C4C9D2',
  gray500: '#6B7385',
  gray700: '#3D4454',
  green600: '#1F9D55',
  red600: '#D93B3B',
  amber600: '#C27A06',
} as const;

export const colors = {
  brandBackground: palette.navy800,
  brandGradient: [palette.orange500, palette.pink500] as const,
  background: palette.gray50,
  surface: palette.white,
  border: palette.gray100,
  text: palette.navy900,
  textMuted: palette.gray500,
  textOnBrand: palette.white,
  textOnBrandMuted: palette.gray300,
  primary: palette.orange500,
  primaryPressed: palette.orange600,
  onPrimary: palette.white,
  success: palette.green600,
  warning: palette.amber600,
  danger: palette.red600,
} as const;
