// A note as a Word file (.docx), from the document made in noteDocument.ts. It uses Word's own
// styles (Title, Heading 1–6, footnotes, lists), so the person's template or a journal's style can
// restyle it in one step. The same file, converted by Drive, becomes a Google Doc.
// Built with the `docx` library (MIT); this module is large, so screens load it only when exporting.

import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  FootnoteReferenceRun,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type ILevelsOptions,
  type INumberingOptions,
  type ParagraphChild,
} from 'docx';
import { DOCUMENT_COLORS } from '@/lib/tokens';
import type { DocBlock, DocInline, NoteDocument } from './noteDocument';

/** The Word file's MIME type. */
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type Marks = { italics?: boolean; bold?: boolean; strike?: boolean };
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const FONT = 'Times New Roman';
const CODE_FONT = 'Courier New';
const INDENT = 720; // half an inch, in twentieths of a point

/** A file name from the note's title (characters file systems refuse become "-"). */
export function docxFileName(title: string, untitled: string): string {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 180);
  return `${clean || untitled}.docx`;
}

/** A picture ready for the document: its bytes (JPG or PNG) and size in pixels. */
export interface DocPicture {
  type: 'jpg' | 'png';
  data: Uint8Array;
  width: number;
  height: number;
}

/** Pictures are at most the text's width (6 inches at 96 pixels an inch) and 8 inches tall. */
const MAX_PICTURE = { width: 576, height: 768 };

/** `pictures` gives each image's picture by its destination; one without a picture keeps its description. */
export async function noteDocx(doc: NoteDocument, pictures: (src: string) => DocPicture | undefined = () => undefined): Promise<Blob> {
  const footnotes: Record<number, { children: Paragraph[] }> = {};
  let nextNote = 1;
  const numbering: INumberingOptions['config'][number][] = [];

  const runs = (list: DocInline[], marks: Marks = {}): ParagraphChild[] =>
    list.flatMap((x): ParagraphChild[] => {
      switch (x.t) {
        case 'text':
          return [new TextRun({ text: x.v, ...marks })];
        case 'br':
          return [new TextRun({ text: '', break: 1 })];
        case 'code':
          return [new TextRun({ text: x.v, font: CODE_FONT, ...marks })];
        case 'em':
          return runs(x.c, { ...marks, italics: !marks.italics });
        case 'strong':
          return runs(x.c, { ...marks, bold: true });
        case 'del':
          return runs(x.c, { ...marks, strike: true });
        case 'image': {
          const pic = pictures(x.src);
          if (!pic) return x.alt ? [new TextRun({ text: x.alt, ...marks })] : [];
          const scale = Math.min(1, MAX_PICTURE.width / pic.width, MAX_PICTURE.height / pic.height);
          return [
            new ImageRun({
              type: pic.type,
              data: pic.data,
              transformation: { width: Math.round(pic.width * scale), height: Math.round(pic.height * scale) },
              altText: { name: x.alt || 'image', title: x.alt, description: x.alt },
            }),
          ];
        }
        case 'link':
          return [new ExternalHyperlink({ link: x.href, children: runs(x.c, marks).filter((r): r is TextRun => r instanceof TextRun) })];
        case 'note': {
          const id = nextNote++;
          footnotes[id] = { children: [new Paragraph({ children: runs(x.c) })] };
          return [new FootnoteReferenceRun(id)];
        }
      }
    });

  const orderedLevels = (start: number): ILevelsOptions[] =>
    [0, 1, 2, 3, 4, 5].map((level) => ({
      level,
      format: level % 2 === 0 ? LevelFormat.DECIMAL : LevelFormat.LOWER_LETTER,
      text: `%${level + 1}.`,
      start: level === 0 ? start : 1,
      alignment: AlignmentType.START,
      style: { paragraph: { indent: { left: INDENT * (level + 1), hanging: 360 } } },
    }));

  /** Inside how many quotes, and in which list item (its numbering, or null for bullets; done once its mark is written). */
  type Place = { quote: number; list: { ordered: string | null; level: number; done: boolean } | null };
  const paragraphs = (list: DocBlock[], at: Place = { quote: 0, list: null }): (Paragraph | Table)[] =>
    list.flatMap((b): (Paragraph | Table)[] => {
      const indent = at.quote ? { left: INDENT * at.quote, right: INDENT * at.quote } : undefined;
      switch (b.t) {
        case 'p': {
          // Only the first paragraph of a list item carries its number or bullet; the rest line up with it.
          const item = at.list;
          const asItem = !item
            ? indent
              ? { indent }
              : {}
            : item.done
              ? { indent: { left: INDENT * (item.level + 1) } }
              : item.ordered
                ? { numbering: { reference: item.ordered, level: item.level } }
                : { bullet: { level: item.level } };
          if (item) item.done = true;
          return [new Paragraph({ children: runs(b.c), ...asItem })];
        }
        case 'h':
          return [new Paragraph({ children: runs(b.c), heading: HEADINGS[Math.min(Math.max(b.level, 1), 6) - 1] })];
        case 'quote':
          return paragraphs(b.c, { ...at, quote: at.quote + 1 });
        case 'list': {
          const level = at.list ? at.list.level + 1 : 0;
          let reference: string | null = null;
          if (b.ordered) {
            reference = `ol${numbering.length}`;
            numbering.push({ reference, levels: orderedLevels(b.start) });
          }
          return b.items.flatMap((item) => paragraphs(item.length ? item : [{ t: 'p', c: [] }], { ...at, list: { ordered: reference, level, done: false } }));
        }
        case 'code':
          return [
            new Paragraph({
              children: b.v.split('\n').map((line, i) => new TextRun({ text: line, font: CODE_FONT, size: 20, ...(i > 0 ? { break: 1 } : {}) })),
              ...(indent ? { indent } : {}),
            }),
          ];
        case 'hr':
          return [new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: DOCUMENT_COLORS.rule, space: 1 } } })];
        case 'table': {
          const row = (cells: DocInline[][], header: boolean) =>
            new TableRow({
              tableHeader: header,
              children: cells.map((c) => new TableCell({ children: [new Paragraph({ children: header ? runs(c, { bold: true }) : runs(c) })] })),
            });
          const rows = [...(b.head.length ? [row(b.head, true)] : []), ...b.rows.map((r) => row(r, false))];
          return rows.length ? [new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }), new Paragraph({ children: [] })] : [];
        }
      }
    });

  const body: (Paragraph | Table)[] = [
    ...(doc.title ? [new Paragraph({ children: [new TextRun(doc.title)], heading: HeadingLevel.TITLE })] : []),
    ...paragraphs(doc.blocks),
  ];
  if (doc.references) {
    body.push(new Paragraph({ children: [new TextRun(doc.references.heading)], heading: HeadingLevel.HEADING_1 }));
    for (const entry of doc.references.entries) {
      body.push(new Paragraph({ children: runs(entry), ...(doc.references.hangingIndent ? { indent: { left: INDENT, hanging: INDENT } } : {}) }));
    }
  }

  const heading = (size: number, italics = false) => ({
    run: { font: FONT, size, bold: !italics, italics, color: DOCUMENT_COLORS.text },
    paragraph: { spacing: { before: 240, after: 120 } },
  });
  const file = new Document({
    creator: 'Qipu',
    title: doc.title,
    styles: {
      default: {
        document: { run: { font: FONT, size: 24, color: DOCUMENT_COLORS.text }, paragraph: { spacing: { after: 160, line: 276 } } },
        title: { run: { font: FONT, size: 36, bold: true, color: DOCUMENT_COLORS.text }, paragraph: { spacing: { after: 240 } } },
        heading1: heading(30),
        heading2: heading(26),
        heading3: heading(24),
        heading4: heading(24, true),
        heading5: heading(24, true),
        heading6: heading(24, true),
        hyperlink: { run: { color: DOCUMENT_COLORS.link, underline: {} } },
        footnoteText: { run: { font: FONT, size: 20 }, paragraph: { spacing: { after: 0 } } },
      },
    },
    numbering: { config: numbering },
    footnotes,
    sections: [{ children: body }],
  });
  return Packer.toBlob(file);
}
