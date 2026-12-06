/** Web/PWA: entrega o JSON como download de arquivo (nada sai do aparelho). */
export async function saveExportFile(fileName: string, json: string): Promise<void> {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Dá tempo ao navegador de iniciar o download antes de liberar a URL.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
