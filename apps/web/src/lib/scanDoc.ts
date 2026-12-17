import { parseDocScan, type DocScan } from '@role/core';

/**
 * Lê a foto de um documento no próprio aparelho (OCR em português) e devolve o que deu para entender.
 * A foto não é enviada a lugar nenhum: só o leitor e o dicionário de português são baixados na primeira vez.
 */
export async function scanDocPhoto(file: Blob, onProgress?: (pct: number) => void): Promise<DocScan & { text: string }> {
  const image = await prepare(file);
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('por', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress?.(Math.round(m.progress * 100));
    }
  });
  try {
    const { data } = await worker.recognize(image);
    return { ...parseDocScan(data.text), text: data.text };
  } finally {
    void worker.terminate();
  }
}

/** Reduz para no máximo 2000 px e passa para tons de cinza com mais contraste: o OCR erra menos. */
async function prepare(file: Blob): Promise<Blob | HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.filter = 'grayscale(1) contrast(1.4)';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}
