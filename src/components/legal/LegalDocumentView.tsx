import { StyleSheet, Text, View } from 'react-native';

import { Notice } from '@/components/ui/Notice';
import { DRAFT_NOTICE, type LegalDocument } from '@/content/legal';
import { parseMarkdown } from '@/domain/markdown';
import { colors, spacing, typography } from '@/theme';

/** Exibe um documento jurídico (Termos/Privacidade) a partir do markdown. */
export function LegalDocumentView({ document }: { document: LegalDocument }) {
  const blocks = parseMarkdown(document.markdown);
  return (
    <View style={styles.root}>
      <Notice tone="warning" message={DRAFT_NOTICE} />
      {blocks.map((block, i) => {
        if (block.type === 'h1') {
          return (
            <Text key={i} style={styles.h1} accessibilityRole="header">
              {block.text}
            </Text>
          );
        }
        if (block.type === 'h2') {
          return (
            <Text key={i} style={styles.h2} accessibilityRole="header">
              {block.text}
            </Text>
          );
        }
        if (block.type === 'list') {
          return (
            <View key={i} style={styles.list}>
              {block.items.map((item, j) => (
                <View key={j} style={styles.item}>
                  <Text style={styles.body}>•</Text>
                  <Text style={[styles.body, styles.itemText]}>{item}</Text>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Text key={i} style={styles.body}>
            {block.text}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  h1: { ...typography.title, color: colors.text },
  h2: { ...typography.heading, color: colors.text, marginTop: spacing.sm },
  body: { ...typography.body, color: colors.text, lineHeight: 24 },
  list: { gap: spacing.xs },
  item: { flexDirection: 'row', gap: spacing.sm },
  itemText: { flex: 1 },
});
