import type SignatureCanvas from 'react-signature-canvas';

/** 簽名筆畫數（避免只點一下就送出） */
export function signatureStrokeCount(pad: SignatureCanvas): number {
  const data = pad.toData();
  // 不同版本的資料格式不同：可能是點陣列，或 { points: [...] }
  const points = data.reduce((n, stroke) => {
    const s = stroke as unknown as { points?: unknown[] } | unknown[];
    return n + (Array.isArray(s) ? s.length : s.points?.length ?? 0);
  }, 0);
  return points >= 10 ? data.length : 0;
}

/**
 * 把簽名裁掉空白、縮成最大 600×240 的 PNG。
 * 結果通常只有 5～30 KB，直接存進資料庫，不另外上傳檔案。
 */
export function exportSignature(source: HTMLCanvasElement): string {
  const ctx = source.getContext('2d');
  if (!ctx) return source.toDataURL('image/png');
  const { width, height } = source;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return source.toDataURL('image/png');
  const pad = 12;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const scale = Math.min(1, 600 / cw, 240 / ch);
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(cw * scale));
  out.height = Math.max(1, Math.round(ch * scale));
  out.getContext('2d')!.drawImage(source, minX, minY, cw, ch, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}
