import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, touchTarget, typography } from '@/theme';

interface TextLinkProps {
  label: string;
  onPress(): void;
  onDark?: boolean;
  align?: 'left' | 'center';
  testID?: string;
}

/** Link de texto com área de toque mínima. */
export function TextLink({ label, onPress, onDark, align = 'center', testID }: TextLinkProps) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={[styles.root, { alignSelf: align === 'center' ? 'center' : 'flex-start' }]}
    >
      <Text style={[styles.text, onDark && { color: colors.textOnBrand }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: 4 },
  text: { ...typography.bodyStrong, color: colors.primary, textDecorationLine: 'underline' },
});
