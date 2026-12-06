import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { formatDateTimeBR, formatIsoDateBR } from '@/domain/dates';
import { formatBRL } from '@/domain/maintenance';
import { hasOcrContent, type StoredOcr } from '@/domain/ocr/storedOcr';
import { colors, spacing, typography } from '@/theme';

/**
 * Dados reconhecidos pelo OCR (seção 11.3): o que foi lido da foto da nota,
 * no aparelho, e revisado pelo usuário antes de salvar. Não são dados
 * certificados; o texto bruto da nota nunca é guardado.
 */
export function OcrDataCard({ ocr }: { ocr: StoredOcr }) {
  const content = hasOcrContent(ocr);
  return (
    <Card title="Dados lidos da nota (OCR no aparelho)">
      <View testID="maintenance-ocr">
        {ocr.issuerName ? <Row label="Emitente" value={ocr.issuerName} /> : null}
        {ocr.date ? <Row label="Data na nota" value={formatIsoDateBR(ocr.date)} /> : null}
        {ocr.totalAmount !== null ? <Row label="Total na nota" value={formatBRL(ocr.totalAmount)} /> : null}
        {ocr.brand ? <Row label="Marca" value={ocr.brand} /> : null}
        {ocr.items.length ? (
          <View style={styles.items}>
            <Text style={styles.label}>Itens identificados ({ocr.items.length})</Text>
            {ocr.items.map((item, i) => (
              <View key={i} style={styles.item}>
                <Text style={styles.itemName}>
                  {item.quantity && item.quantity !== 1 ? `${item.quantity}× ` : ''}
                  {item.description}
                </Text>
                {item.totalAmount !== null ? <Text style={styles.value}>{formatBRL(item.totalAmount)}</Text> : null}
              </View>
            ))}
          </View>
        ) : null}
        {!content ? <Text style={styles.hint}>A leitura não identificou campos nesta nota.</Text> : null}
      </View>
      <Text style={styles.hint}>
        Lido em {formatDateTimeBR(ocr.processedAt)} por {ocr.providerLabel}
        {ocr.reviewedByUser ? ', revisado por você' : ''}.
      </Text>
      <Text style={styles.hint} testID="maintenance-ocr-disclaimer">
        São informações lidas da foto e revisadas por você ao salvar; não são dados certificados. Os campos da manutenção acima são os que valem.
      </Text>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 2 },
  label: { ...typography.body, color: colors.textMuted },
  value: { ...typography.bodyStrong, color: colors.text, flexShrink: 1, textAlign: 'right' },
  items: { gap: spacing.xs, paddingTop: spacing.xs },
  item: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  itemName: { ...typography.body, color: colors.text, flex: 1 },
  hint: { ...typography.caption, color: colors.textMuted },
});
