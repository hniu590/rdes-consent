import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import ConsentDocument, { type ConsentDocumentData } from '../components/ConsentDocument';

/** 把同意書畫成 A4 PDF（全程在瀏覽器裡完成，不上傳任何檔案） */
export async function renderConsentPdf(data: ConsentDocumentData): Promise<Blob> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;';
  document.body.appendChild(host);
  const root = createRoot(host);

  try {
    flushSync(() => root.render(createElement(ConsentDocument, { data })));
    // 等簽名圖片解碼完成
    await Promise.all(
      Array.from(host.querySelectorAll('img')).map((img) =>
        img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; }),
      ),
    );
    const target = host.firstElementChild as HTMLElement;
    const canvas = await html2canvas(target, { scale: 1.5, backgroundColor: '#ffffff', logging: false });
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
    const w = pdf.internal.pageSize.getWidth();
    const h = (canvas.height * w) / canvas.width;
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, w, h);
    return pdf.output('blob');
  } finally {
    root.unmount();
    host.remove();
  }
}

export const consentFileName = (d: { grade: number; cls: number; seat: number; studentName: string }) =>
  `${d.grade}年${d.cls}班_${String(d.seat).padStart(2, '0')}號_${d.studentName}_肖像授權同意書.pdf`.replace(/[\\/:*?"<>|]/g, '_');

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
