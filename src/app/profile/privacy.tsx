import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { appVersion } from '@/config/app';
import { privacyContactLabel } from '@/config/legal';
import { exportFileName } from '@/domain/export/buildExport';
import { useServices } from '@/features/services';
import { errorMessage } from '@/services/errors';
import { saveExportFile } from '@/services/export/saveExport';
import { colors, typography } from '@/theme';

/** Direitos do titular (LGPD, art. 18): acesso/portabilidade, correção e exclusão. */
export default function PrivacyScreen() {
  const services = useServices();
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'danger' | 'success'; message: string } | null>(null);

  const onExport = async () => {
    setExporting(true);
    setFeedback(null);
    try {
      const now = new Date();
      const data = await services!.export.build(appVersion, now);
      await saveExportFile(exportFileName(now), JSON.stringify(data, null, 2));
      setFeedback({
        tone: 'success',
        message: Platform.OS === 'web' ? 'Arquivo gerado. Confira a pasta de downloads.' : 'Arquivo gerado.',
      });
    } catch (error) {
      setFeedback({ tone: 'danger', message: errorMessage(error) });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <Card title="Acessar e exportar meus dados">
        <Text style={styles.text}>
          Gera no seu aparelho um arquivo JSON com seu perfil, consentimentos, veículos, quilometragens, manutenções,
          lembretes e categorias próprias. As fotos não vão no arquivo, só a referência a elas.
        </Text>
        {feedback ? <Notice tone={feedback.tone} message={feedback.message} /> : null}
        <Button label="Exportar meus dados" onPress={() => void onExport()} loading={exporting} />
      </Card>

      <Card title="Corrigir meus dados">
        <Text style={styles.text}>
          O nome se corrige no Perfil. Veículos, manutenções e lembretes se corrigem nas próprias telas; a quilometragem
          tem uma correção própria, que guarda o motivo. Para qualquer outro dado, use o {privacyContactLabel}.
        </Text>
      </Card>

      <Card title="Excluir minha conta">
        <Text style={styles.text}>
          A exclusão apaga seu perfil, veículos, manutenções, quilometragens, lembretes, resultados de leitura e todas as
          fotos e notas fiscais. Não dá para desfazer. Recomendamos exportar seus dados antes.
        </Text>
        <Notice
          tone="warning"
          message={`A exclusão pelo app ainda não está disponível nesta versão de testes. Enquanto isso, peça a exclusão pelo ${privacyContactLabel}.`}
        />
        <Button label="Excluir minha conta" variant="secondary" disabled onPress={() => undefined} />
      </Card>

      <Button label="Ler a Política de Privacidade" variant="ghost" onPress={() => router.push('/legal/privacy')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 720, width: '100%', alignSelf: 'center' },
  text: { ...typography.body, color: colors.text },
});
