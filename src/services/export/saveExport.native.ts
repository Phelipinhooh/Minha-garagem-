/**
 * Android: grava o JSON no cache do app e abre o compartilhamento do sistema
 * (salvar em Arquivos, enviar para o próprio e-mail etc.). O arquivo
 * temporário fica só no cache do aparelho.
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { AppError } from '@/services/errors';

export async function saveExportFile(fileName: string, json: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(json);
  if (!(await Sharing.isAvailableAsync())) {
    throw new AppError('Compartilhamento indisponível neste aparelho.', 'sharing_unavailable');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Salvar meus dados do Minha Garagem',
  });
}
