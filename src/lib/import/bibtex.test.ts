import { describe, expect, it } from 'vitest';
import { latexToText, parseBibtex, parseFileField, parseNames } from './bibtex';

const SAMPLE = String.raw`
% Exported from Paperpile
@STRING{ca = "Current Anthropology"}

@ARTICLE{Alberti1974-xy,
  title     = "Reciprocidad e intercambio en los {Andes} peruanos",
  author    = "Alberti, Giorgio and Mayer, Enrique",
  journal   = ca,
  volume    =  15,
  number    =  2,
  pages     = "1--20",
  month     =  jun,
  year      =  1974,
  doi       = "10.1086/318444",
  keywords  = "reciprocidad; Andes",
  mendeley-tags = "andes/ayni; to-revisit",
  file      = "All Papers/A/Alberti and Mayer 1974 - Reciprocidad e intercambio.pdf"
}

@BOOK{De_la_Cadena2015-ab,
  title     = {Earth Beings: Ecologies of Practice across {Andean} Worlds},
  author    = {de la Cadena, Marisol},
  publisher = {Duke University Press},
  address   = {Durham},
  year      = {2015},
  isbn      = {9780822359449}
}

@INCOLLECTION{Pena2003,
  author    = {Pe{\~n}a, Jos{\'e} and Garc\'{\i}a M\"uller, Ana and {Instituto de Estudios Peruanos}},
  title     = {\emph{Ayni} y minga --- trabajo rec\'iproco},
  booktitle = {Economía andina},
  editor    = {Fran\c cois Lefebvre and Ludwig van Beethoven},
  year      = 2003,
  pages     = {45--67}
}

@misc{broken, title = {never closed
@phdthesis{Mayer1974, author = "Enrique Mayer", title = "The rules of the game", school = "Cornell University", year = "1974"}
`;

describe('parseBibtex', () => {
  const { entries, problems } = parseBibtex(SAMPLE);

  it('reads every good entry and reports the broken one', () => {
    expect(entries.map((e) => e.key)).toEqual(['Alberti1974-xy', 'De_la_Cadena2015-ab', 'Pena2003', 'Mayer1974']);
    expect(problems).toHaveLength(1);
    expect(problems[0].key).toBe('broken');
  });

  it('an article: macros, months, pages, DOI, labels, file path', () => {
    const a = entries[0];
    expect(a).toMatchObject({ type: 'article-journal', title: 'Reciprocidad e intercambio en los Andes peruanos', tags: ['andes/ayni', 'to-revisit'] });
    expect(a.csl).toMatchObject({
      author: [{ family: 'Alberti', given: 'Giorgio' }, { family: 'Mayer', given: 'Enrique' }],
      'container-title': 'Current Anthropology',
      issued: { 'date-parts': [[1974, 6]] },
      volume: '15',
      issue: '2',
      page: '1-20',
      DOI: '10.1086/318444',
      keyword: 'reciprocidad, Andes',
    });
    expect(a.files).toEqual(['All Papers/A/Alberti and Mayer 1974 - Reciprocidad e intercambio.pdf']);
  });

  it('a book with particles in the surname', () => {
    expect(entries[1].csl.author).toEqual([{ family: 'de la Cadena', given: 'Marisol' }]);
    expect(entries[1].csl).toMatchObject({ publisher: 'Duke University Press', 'publisher-place': 'Durham', ISBN: '9780822359449' });
  });

  it('accents, organisations, editors, chapter container', () => {
    const c = entries[2];
    expect(c.type).toBe('chapter');
    expect(c.title).toBe('Ayni y minga — trabajo recíproco');
    expect(c.csl.author).toEqual([{ family: 'Peña', given: 'José' }, { family: 'García Müller', given: 'Ana' }, { literal: 'Instituto de Estudios Peruanos' }]);
    expect(c.csl.editor).toEqual([{ given: 'François', family: 'Lefebvre' }, { given: 'Ludwig', family: 'van Beethoven' }]);
    expect(c.csl['container-title']).toBe('Economía andina');
  });

  it('thesis: school becomes the publisher', () => {
    expect(entries[3]).toMatchObject({ type: 'thesis', csl: { publisher: 'Cornell University', genre: 'PhD thesis', author: [{ given: 'Enrique', family: 'Mayer' }] } });
  });
});

describe('helpers', () => {
  it('latexToText', () => {
    expect(latexToText(String.raw`Bj{\o}rn {\L}ód\'z \ss{} 50\% \& Co.`)).toBe('Bjørn Łódź ß 50% & Co.');
    expect(latexToText(String.raw`\v{S}koda \c{C}ağ \"{\i}`)).toBe('Škoda Çağ ï');
  });
  it('names in "First Last" form with "others"', () => {
    expect(parseNames('Bronislaw Malinowski and others')).toEqual([{ given: 'Bronislaw', family: 'Malinowski' }]);
  });
  it('file fields of different programs', () => {
    expect(parseFileField(':C\\:/Papers/mayer.pdf:PDF')).toEqual(['C:/Papers/mayer.pdf']);
    expect(parseFileField('Full Text:files/12/Mayer 2002.pdf:application/pdf')).toEqual(['files/12/Mayer 2002.pdf']);
    expect(parseFileField('a.pdf;b.pdf')).toEqual(['a.pdf', 'b.pdf']);
  });
});
