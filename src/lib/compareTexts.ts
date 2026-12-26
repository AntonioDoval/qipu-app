// Two versions of a note, side by side: where they are the same and where they differ, by lines.

export type Part = { same: string[] } | { mine: string[]; theirs: string[] };

/** More comparisons than this would stop the page: the middle is then shown as one difference. */
const MOST = 4_000_000;

export function compareTexts(mine: string, theirs: string): Part[] {
  const [a, b] = [mine.split('\n'), theirs.split('\n')];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const parts: Part[] = [];
  const add = (part: Part) => {
    const last = parts[parts.length - 1];
    if ('same' in part) {
      if (!part.same.length) return;
      if (last && 'same' in last) last.same.push(...part.same);
      else parts.push({ same: [...part.same] });
    } else if (part.mine.length || part.theirs.length) {
      if (last && 'mine' in last) {
        last.mine.push(...part.mine);
        last.theirs.push(...part.theirs);
      } else parts.push({ mine: [...part.mine], theirs: [...part.theirs] });
    }
  };
  add({ same: a.slice(0, start) });
  const [x, y] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  if (x.length * y.length > MOST) add({ mine: x, theirs: y });
  else {
    // The longest run of lines that both have, in order. common[i][j]: of what is left from i and j on.
    const width = y.length + 1;
    const common = new Uint32Array((x.length + 1) * width);
    for (let i = x.length - 1; i >= 0; i--) {
      for (let j = y.length - 1; j >= 0; j--) {
        common[i * width + j] = x[i] === y[j] ? common[(i + 1) * width + j + 1] + 1 : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
      }
    }
    let [i, j] = [0, 0];
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) {
        add({ same: [x[i]] });
        i++;
        j++;
      } else if (j >= y.length || (i < x.length && common[(i + 1) * width + j] >= common[i * width + j + 1])) add({ mine: [x[i++]], theirs: [] });
      else add({ mine: [], theirs: [y[j++]] });
    }
  }
  add({ same: a.slice(a.length - end) });
  return parts;
}

/** Which sides of each difference go into the note (by its place among the parts). */
export type Ticked = Record<number, { mine: boolean; theirs: boolean }>;

/** A line of a list, a quote or a table: the next one goes right under it. */
const IN_BLOCK = /^\s*(?:[-*+>|]|\d+[.)])/;

/** The note made of what both have and the passages ticked, in order. Where both are, this one's goes first. */
export function combineTexts(parts: Part[], ticked: Ticked): string {
  return parts
    .flatMap((p, i) => {
      if ('same' in p) return p.same;
      const { mine, theirs } = ticked[i] ?? { mine: true, theirs: true };
      const [first, second] = [mine ? p.mine : [], theirs ? p.theirs : []];
      const [last, next] = [first[first.length - 1], second[0]];
      // Two paragraphs, not one: Markdown joins lines that follow each other.
      const apart = !!last?.trim() && !!next?.trim() && !(IN_BLOCK.test(last) && IN_BLOCK.test(next));
      return [...first, ...(apart ? [''] : []), ...second];
    })
    .join('\n');
}
