import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, spacing, touchTarget, typography } from '@/theme';

export interface SelectOption {
  id: string;
  name: string;
}

interface SelectFieldProps {
  label: string;
  placeholder: string;
  options: SelectOption[];
  /** Texto exibido no campo (item do catálogo ou valor manual). */
  displayValue: string;
  onSelect(option: SelectOption): void;
  /** "Não encontrei, digitar": libera o campo manual. */
  onManual?(): void;
  manualLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  error?: string;
  testID?: string;
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Seletor com busca (catálogo de marcas e modelos), igual no Android e na web. */
export function SelectField({
  label,
  placeholder,
  options,
  displayValue,
  onSelect,
  onManual,
  manualLabel = 'Não encontrei, vou digitar',
  loading,
  disabled,
  error,
  testID,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return q ? options.filter((o) => normalize(o.name).includes(q)) : options;
  }, [options, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        testID={testID}
        role="button"
        aria-label={`${label}: ${displayValue || placeholder}`}
        aria-disabled={disabled}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.trigger, error ? styles.triggerError : null, disabled && styles.disabled]}
      >
        <Text style={[styles.value, !displayValue && styles.placeholder]} numberOfLines={1}>
          {displayValue || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {/* Na web, o modal prende o foco durante a animação de saída: o que se
          digita logo depois de escolher se perderia. Sem animação, não há atraso. */}
      <Modal visible={open} animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={close}>
        <SafeAreaView style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.headerTitle} accessibilityRole="header">
              {label}
            </Text>
            <Pressable onPress={close} role="button" aria-label="Fechar" style={styles.close}>
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar"
            placeholderTextColor={colors.textMuted}
            aria-label={`Buscar ${label.toLowerCase()}`}
            autoFocus
            style={styles.search}
            testID={testID ? `${testID}-search` : undefined}
          />
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                role="button"
                aria-label={item.name}
                onPress={() => {
                  onSelect(item);
                  close();
                }}
                style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
              >
                <Text style={styles.itemText}>{item.name}</Text>
              </Pressable>
            )}
            ListEmptyComponent={
              <Text style={styles.empty}>{loading ? 'Carregando…' : 'Nada encontrado na lista.'}</Text>
            }
            ListFooterComponent={
              onManual ? (
                <Pressable
                  role="button"
                  aria-label={manualLabel}
                  onPress={() => {
                    onManual();
                    close();
                  }}
                  style={styles.manual}
                  testID={testID ? `${testID}-manual` : undefined}
                >
                  <Ionicons name="create-outline" size={20} color={colors.primary} />
                  <Text style={styles.manualText}>{manualLabel}</Text>
                </Pressable>
              ) : undefined
            }
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  label: { ...typography.bodyStrong, color: colors.text },
  trigger: {
    minHeight: touchTarget,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  triggerError: { borderColor: colors.danger },
  disabled: { opacity: 0.5 },
  value: { ...typography.body, color: colors.text, flex: 1 },
  placeholder: { color: colors.textMuted },
  error: { ...typography.caption, color: colors.danger },
  modal: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  headerTitle: { ...typography.heading, color: colors.text, flex: 1 },
  close: { minWidth: touchTarget, minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
  search: {
    ...typography.body,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    minHeight: touchTarget,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: spacing.md,
  },
  item: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  itemText: { ...typography.body, color: colors.text },
  empty: { ...typography.body, color: colors.textMuted, padding: spacing.lg },
  manual: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg, minHeight: touchTarget },
  manualText: { ...typography.bodyStrong, color: colors.primary },
});
