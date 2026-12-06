/** Android: lê o arquivo local gerado pelo manipulador de imagem. */
import { File } from 'expo-file-system';

export interface ImageBytes {
  body: Blob | ArrayBuffer;
  size: number;
}

export async function readImageBytes(uri: string): Promise<ImageBytes> {
  const buffer = await new File(uri).arrayBuffer();
  return { body: buffer, size: buffer.byteLength };
}
