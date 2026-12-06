import { StyleSheet, Text, View } from 'react-native';

import { DateField } from '@/components/forms/DateField';
import { SelectField, type SelectOption } from '@/components/forms/SelectField';
import { Card } from '@/components/ui/Card';
import { TextLink } from '@/components/ui/TextLink';
import { todayISO } from '@/domain/dates';
import { type HistoryFilters, filtersSummary, hasActiveFilters } from '@/domain/history';
import { categoryLabel } from '@/domain/maintenance';
import { colors, spacing, typography } from '@/theme';

const ALL_TYPES: SelectOption = { id: '', name: 'Todos os tipos' };

interface Props {
  filters: HistoryFilters;
  categories: { id: string; name: string; isSystem?: boolean }[];
  loadingCategories?: boolean;
  error: string | null;
  onChange(filters: HistoryFilters): void;
}

/** Filtros do histórico (seção 11.2): tipo, período inicial e final, combináveis, com "limpar". */
export function HistoryFiltersBar({ filters, categories, loadingCategories, error, onChange }: Props) {
  const selected = categories.find((c) => c.id === filters.categoryId);
  const active = hasActiveFilters(filters);
  return (
    <Card title="Filtros">
      <SelectField
        label="Tipo de manutenção"
        placeholder="Todos os tipos"
        options={[ALL_TYPES, ...categories.map((c) => ({ id: c.id, name: categoryLabel(c.name) }))]}
        displayValue={selected ? categoryLabel(selected.name) : ''}
        loading={loadingCategories}
        testID="history-filter-category"
        onSelect={(o) => onChange({ ...filters, categoryId: o.id || undefined })}
      />
      <View style={styles.dates}>
        <View style={styles.date}>
          <DateField
            label="De"
            value={filters.from ?? ''}
            max={filters.to || todayISO()}
            testID="history-filter-from"
            onChange={(v) => onChange({ ...filters, from: v || undefined })}
          />
        </View>
        <View style={styles.date}>
          <DateField
            label="Até"
            value={filters.to ?? ''}
            min={filters.from || undefined}
            max={todayISO()}
            testID="history-filter-to"
            onChange={(v) => onChange({ ...filters, to: v || undefined })}
          />
        </View>
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite" testID="history-filter-error">
          {error}
        </Text>
      ) : null}
      {active ? (
        <View style={styles.footer}>
          <Text style={styles.summary} numberOfLines={2} testID="history-filter-summary">
            {filtersSummary(filters, selected ? categoryLabel(selected.name) : null)}
          </Text>
          <TextLink label="Limpar filtros" onPress={() => onChange({})} testID="history-filter-clear" />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  dates: { flexDirection: 'row', gap: spacing.md },
  date: { flex: 1 },
  error: { ...typography.caption, color: colors.danger },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  summary: { ...typography.caption, color: colors.textMuted, flex: 1 },
});
