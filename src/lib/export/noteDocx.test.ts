import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { docxFileName, noteDocx } from './noteDocx';
import type { NoteDocument } from './noteDocument';

// fflate comes with docx (which zips the file with it); here it opens the file again to look inside.
async function parts(doc: NoteDocument): Promise<Record<string, string>> {
  const zip = unzipSync(new Uint8Array(await (await noteDocx(doc)).arrayBuffer()));
  return Object.fromEntries(Object.entries(zip).filter(([name]) => name.endsWith('.xml')).map(([name, bytes]) => [name, strFromU8(bytes)]));
}
const text = (xml: string) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');

describe('a note as a Word file', () => {
  it('has the title, headings, footnotes, lists and the reference list', async () => {
    const files = await parts({
      title: 'Ayni y don',
      blocks: [
        { t: 'h', level: 2, c: [{ t: 'text', v: 'Intro' }] },
        { t: 'p', c: [{ t: 'text', v: 'El don obliga' }, { t: 'note', c: [{ t: 'text', v: 'Marcel Mauss, ' }, { t: 'em', c: [{ t: 'text', v: 'Essai' }] }, { t: 'text', v: ', 81.' }] }, { t: 'text', v: '.' }] },
        { t: 'list', ordered: true, start: 1, items: [[{ t: 'p', c: [{ t: 'text', v: 'uno' }] }], [{ t: 'p', c: [{ t: 'text', v: 'dos' }] }]] },
        { t: 'quote', c: [{ t: 'p', c: [{ t: 'em', c: [{ t: 'text', v: 'Otra nota' }] }] }] },
      ],
      references: { heading: 'Referencias', entries: [[{ t: 'text', v: 'Mauss, M. (1925). ' }, { t: 'em', c: [{ t: 'text', v: 'Essai' }] }]], hangingIndent: true },
    });
    const body = files['word/document.xml'];
    expect(text(body)).toBe('Ayni y donIntroEl don obliga.unodosOtra notaReferenciasMauss, M. (1925). Essai');
    expect(body).toContain('<w:pStyle w:val="Title"/>');
    expect(body).toContain('<w:pStyle w:val="Heading2"/>');
    expect(body).toMatch(/<w:footnoteReference w:id="1"\/>/);
    expect(body).toMatch(/<w:numId w:val="\d+"\/>/);
    expect(body).toMatch(/<w:ind w:left="720" w:hanging="720"\/>/);
    expect(text(files['word/footnotes.xml'])).toContain('Marcel Mauss, Essai, 81.');
    expect(files['word/footnotes.xml']).toContain('<w:i/>');
  });

  it('is named after the note', () => {
    expect(docxFileName('Ayni / don: notas', 'Sin título')).toBe('Ayni - don- notas.docx');
    expect(docxFileName('  ', 'Sin título')).toBe('Sin título.docx');
  });
});
