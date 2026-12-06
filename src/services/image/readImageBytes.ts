/** Web/PWA: lê a imagem local (blob:/data:) como Blob para upload. */
export interface ImageBytes {
  body: Blob | ArrayBuffer;
  size: number;
}

export async function readImageBytes(uri: string): Promise<ImageBytes> {
  const blob = await (await fetch(uri)).blob();
  return { body: blob, size: blob.size };
}
