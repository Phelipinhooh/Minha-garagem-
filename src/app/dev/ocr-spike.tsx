import { Asset } from 'expo-asset';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { ocrLimits } from '@/config/app';
import { mergeDocuments, parseDocument } from '@/domain/ocr/parseDocument';
import { countSuggestedFields, type InvoiceDraft } from '@/domain/ocr/parseInvoice';
import { pickImage } from '@/services/image/pickImage';
import { prepareImageForOcr } from '@/services/image/prepareImage';
import { ocrProvider } from '@/services/ocr/provider';
import type { OcrProgress } from '@/services/ocr/types';
import { colors, radius, spacing, typography } from '@/theme';

// Nota fiscal FICTÍCIA (dados sintéticos) gerada para testes: scripts/generate-synthetic-invoice.mjs
const syntheticInvoice = require('../../../assets/dev/nota-ficticia.jpg');

interface SpikeResult {
  run: number;
  seconds: number;
  provider: string;
  draft: InvoiceDraft;
  lines: string[];
}

/**
 * Spike da Etapa 1 (somente fora de produção): mede tempo e qualidade do OCR
 * no aparelho. Nada é salvo nem enviado: a imagem e o texto ficam só na tela.
 */
export default function OcrSpikeScreen() {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [result, setResult] = useState<SpikeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runCount, setRunCount] = useState(0);
  const busy = progress !== null;

  useEffect(() => () => void ocrProvider.dispose(), []);

  async function run(uri: string, width: number, height: number) {
    setError(null);
    setResult(null);
    setImageUri(uri);
    setProgress({ stage: 'loading' });
    const started = Date.now();
    const run = runCount + 1;
    setRunCount(run);
    try {
      const prepared = await prepareImageForOcr(uri, width, height);
      const ocr = await ocrProvider.recognize(prepared.uri, setProgress);
      setResult({
        run,
        seconds: (Date.now() - started) / 1000,
        provider: ocr.provider,
        draft: mergeDocuments((ocr.passes ?? [ocr.text]).map(parseDocument)),
        lines: ocr.lines,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na leitura. O preenchimento manual continua disponível.');
    } finally {
      setProgress(null);
    }
  }

  // Direto do toque (o Safari do iPhone só abre o seletor assim); nada fica
  // "ocupado" enquanto o seletor está aberto.
  async function pick(source: 'camera' | 'library') {
    try {
      const asset = await pickImage(source);
      if (asset) await run(asset.uri, asset.width, asset.height);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a foto.');
    }
  }

  async function runSynthetic() {
    const asset = Asset.fromModule(syntheticInvoice);
    await asset.downloadAsync();
    await run(asset.localUri ?? asset.uri, asset.width ?? 1200, asset.height ?? 1700);
  }

  const withinTarget = result ? result.seconds <= ocrLimits.targetSecondsPerPhoto : false;

  return (
    <Screen scroll>
      <Notice
        tone="info"
        title="Teste de leitura de nota (desenvolvimento)"
        message={`Leitura 100% no aparelho (${ocrProvider.id}). Nada é salvo ou enviado. Use apenas notas fictícias. Meta: até ${ocrLimits.targetSecondsPerPhoto} s por foto.`}
      />
      {!ocrProvider.isAvailable() ? (
        <Notice tone="warning" message="Leitura automática indisponível neste aparelho/build. O preenchimento manual sempre existe." />
      ) : null}

      <View style={styles.actions}>
        <Button label="Usar nota fictícia de exemplo" onPress={() => void runSynthetic()} disabled={busy} />
        <Button label="Fotografar" variant="secondary" onPress={() => void pick('camera')} disabled={busy} />
        <Button label="Escolher da galeria" variant="secondary" onPress={() => void pick('library')} disabled={busy} />
      </View>

      {busy ? (
        <Notice
          message={
            progress?.stage === 'recognizing'
              ? `Lendo a nota... ${progress.progress !== undefined ? Math.round(progress.progress * 100) + '%' : ''}`
              : 'Preparando a leitura (o primeiro uso baixa o leitor, depois fica em cache)...'
          }
        />
      ) : null}
      {error ? <Notice tone="danger" message={error} /> : null}

      {imageUri ? <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="contain" /> : null}

      {result ? (
        <View style={styles.card} testID="ocr-result">
          <Text style={styles.label}>Leitura nº {result.run}</Text>
          <Text style={styles.metric} testID="ocr-seconds">
            Tempo total: {result.seconds.toFixed(1)} s {withinTarget ? '(dentro da meta)' : '(acima da meta)'}
          </Text>
          <Text style={styles.label}>Campos sugeridos: {countSuggestedFields(result.draft)} de 4</Text>
          <Field label="Emitente" value={result.draft.issuerName} />
          <Field label="Data" value={result.draft.date} />
          <Field
            label="Total pago"
            value={result.draft.totalAmount?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          />
          <Text style={styles.label}>Itens identificados: {result.draft.items.length}</Text>
          {result.draft.items.map((item, i) => (
            <Text key={i} style={styles.item}>
              • {item.description}
              {item.totalAmount !== undefined
                ? ` — ${item.totalAmount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
                : ''}
            </Text>
          ))}
          <Text style={styles.label}>Texto reconhecido ({result.lines.length} linhas, só nesta tela):</Text>
          <Text style={styles.raw}>{result.lines.join('\n')}</Text>
        </View>
      ) : null}
    </Screen>
  );
}

function Field({ label, value }: { label: string; value?: string }) {
  return (
    <Text style={styles.field}>
      <Text style={styles.label}>{label}: </Text>
      {value ?? <Text style={styles.empty}>não identificado (preencher manualmente)</Text>}
    </Text>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.md },
  preview: { width: '100%', height: 240, backgroundColor: colors.surface, borderRadius: radius.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  metric: { ...typography.heading, color: colors.text },
  label: { ...typography.bodyStrong, color: colors.text },
  field: { ...typography.body, color: colors.text },
  empty: { color: colors.textMuted, fontStyle: 'italic' },
  item: { ...typography.body, color: colors.text },
  raw: { ...typography.caption, color: colors.textMuted, fontFamily: 'monospace' },
});
