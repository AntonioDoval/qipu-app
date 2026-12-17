import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractFromDocument } from './extract';
import { textToPdf, type PdfFonts } from './textToPdf';

const dir = join(process.cwd(), 'public/fonts/eb-garamond');
const font = (name: string) => new Uint8Array(readFileSync(join(dir, name)));
const fonts: PdfFonts = {
  regular: font('EBGaramond-Regular.ttf'),
  italic: font('EBGaramond-Italic.ttf'),
  bold: font('EBGaramond-Bold.ttf'),
  boldItalic: font('EBGaramond-BoldItalic.ttf'),
};

async function read(data: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: data.slice(), useWorkerFetch: false }).promise;
  return extractFromDocument(doc);
}

const header = { type: 'Entrevista', title: 'Feria dominical, marzo', authors: 'Doña Rosa', date: '2026-03' };

describe('textToPdf', () => {
  it('writes real, searchable text with every Spanish and Portuguese character', async () => {
    const text = [
      '# Diario de campo',
      '',
      'La señora **Ñusta** llegó a las 6:00 — con “papas” y ¿qué más? ¡Ollucos! Pingüino, acción, coração, mãe, põe… «ya».',
      'Segunda línea del mismo párrafo, con *cursiva* y oficina fiel.',
      '',
      '- uno',
      '- dos',
      '',
      '> Una cita larga.',
    ].join('\n');
    const result = await read(await textToPdf(text, header, fonts));
    expect(result.hasTextLayer).toBe(true);
    expect(result.pageCount).toBe(1);
    const page = result.pages[0].replace(/\s+/g, ' ');
    for (const bit of [
      'ENTREVISTA',
      'Feria dominical, marzo',
      'Doña Rosa · 2026-03',
      'Diario de campo',
      'La señora Ñusta llegó a las 6:00 — con “papas” y ¿qué más? ¡Ollucos! Pingüino, acción, coração, mãe, põe… «ya».',
      'Segunda línea del mismo párrafo, con cursiva y oficina fiel.',
      'uno',
      'Una cita larga.',
    ])
      expect(page).toContain(bit);
    expect(result.info.title).toBe('Feria dominical, marzo');
    expect(result.info.author).toBe('Doña Rosa');
  });

  it('flows a long text over numbered pages', async () => {
    const para = 'Había una vez, en la feria de Huancayo, una conversación sobre deudas, favores y reciprocidad entre compadres. ';
    const text = Array.from({ length: 60 }, (_, i) => `${i + 1}. párrafo. ${para.repeat(3)}`).join('\n\n');
    const result = await read(await textToPdf(text, header, fonts));
    expect(result.pageCount).toBeGreaterThan(3);
    result.pages.forEach((p, i) => expect(p.trim().endsWith(`\n${i + 1}`)).toBe(true));
    expect(result.pages.join(' ')).toContain('60. párrafo');
  });

  it('replaces characters the font cannot draw instead of failing', async () => {
    const result = await read(await textToPdf('Hola 漢字 mundo', { ...header, type: '' }, fonts));
    expect(result.pages[0]).toContain('Hola ?? mundo');
  });
});
