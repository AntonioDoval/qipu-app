import { describe, expect, it } from 'vitest';
import type { RawLink } from './grab';
import { pdfLinks } from './pdfLinks';

const on = (url: string, links: [href: string, text?: string, frame?: boolean][], said: string[] = []) =>
  pdfLinks({ url, title: '', lang: '', contentType: 'text/html', canonical: '', metas: [], coins: '', empty: false, links: links.map(([href, text = '', frame = false]): RawLink => ({ href, text, frame })) }, said);

describe('where a page’s PDF is', () => {
  it('what the page says goes first, and its own button after it', () => {
    expect(on('https://j.org/article/view/254', [['/article/view/254/223', 'PDF'], ['/article/view/255/300', 'PDF']], ['/article/download/254/223'])).toEqual([
      'https://j.org/article/download/254/223',
      'https://j.org/article/view/254/223',
    ]);
  });
  it('without tags: a frame, the only link called PDF, or the only file', () => {
    expect(on('https://j.org/a', [['/files/a.pdf#page=2', '', true]])).toEqual(['https://j.org/files/a.pdf']);
    expect(on('https://j.org/a', [['/get?id=1', 'Descargar PDF'], ['/get?id=1#x', 'PDF']])).toEqual(['https://j.org/get?id=1']);
    expect(on('https://r.org/handle/1', [['/bitstream/1/2/libro.pdf', 'libro.pdf'], ['/bitstream/1/2/libro.pdf.txt', 'texto']])).toEqual(['https://r.org/bitstream/1/2/libro.pdf']);
  });
  it('leaves out what may be another work, and what is no web address', () => {
    expect(on('https://j.org/issue/47', [['/1.pdf', 'PDF'], ['/2.pdf', 'PDF']])).toEqual([]);
    expect(on('https://j.org/a', [['javascript:pdf()', 'PDF'], ['https://ads.org/x', 'Learn to make a PDF from any document, today and for free', false], ['https://ads.org/frame?download=1', '', true]])).toEqual([]);
  });
});
