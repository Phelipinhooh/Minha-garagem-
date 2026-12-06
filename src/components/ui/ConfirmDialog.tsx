import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

import { Button } from './Button';
import { Notice } from './Notice';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm(): void;
  onCancel(): void;
  loading?: boolean;
  error?: string | null;
  destructive?: boolean;
}

/**
 * Confirmação em modal, igual no Android e na web (o Alert com botões do
 * React Native não funciona na web).
 */
export function ConfirmDialog({ visible, title, message, confirmLabel, onConfirm, onCancel, loading, error, destructive }: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={loading ? undefined : onCancel} accessibilityLabel="Fechar">
        <Pressable style={styles.card} role="alertdialog" aria-label={title} onPress={() => undefined}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>
          {error ? <Notice tone="danger" message={error} /> : null}
          <View style={[styles.actions, destructive && styles.destructive]}>
            <Button label={confirmLabel} onPress={onConfirm} loading={loading} />
          </View>
          <Button label="Cancelar" variant="ghost" onPress={onCancel} disabled={loading} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', padding: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  title: { ...typography.heading, color: colors.text },
  message: { ...typography.body, color: colors.text },
  actions: { marginTop: spacing.sm },
  destructive: {},
});
