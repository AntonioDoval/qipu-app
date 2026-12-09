import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { crc32, uniqueNames, zip } from './zip';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(bytes('123456789')).toString(16)).toBe('cbf43926');
  });

  it('makes repeated names unique', () => {
    expect(uniqueNames(['Mayer_2002.pdf', 'mayer_2002.pdf', 'Notas.md', 'Mayer_2002.pdf'])).toEqual([
      'Mayer_2002.pdf',
      'mayer_2002 (2).pdf',
      'Notas.md',
      'Mayer_2002 (3).pdf',
    ]);
  });

  it('writes a .zip that unzip opens, with accented names', async () => {
    const blob = zip([
      { name: 'Méda_2007.pdf', data: bytes('%PDF-1.4 uno') },
      { name: 'Reunión con Ñusta.md', data: bytes('# Hola\n') },
    ]);
    const dir = mkdtempSync(join(tmpdir(), 'qipu-zip-'));
    const file = join(dir, 'a.zip');
    writeFileSync(file, new Uint8Array(await blob.arrayBuffer()));
    let unzip = true;
    try {
      execFileSync('unzip', ['-v'], { stdio: 'ignore' });
    } catch {
      unzip = false;
    }
    if (!unzip) return; // no unzip on this machine: nothing to check it with
    execFileSync('unzip', ['-q', file, '-d', dir]);
    expect(readFileSync(join(dir, 'Méda_2007.pdf'), 'utf8')).toBe('%PDF-1.4 uno');
    expect(readFileSync(join(dir, 'Reunión con Ñusta.md'), 'utf8')).toBe('# Hola\n');
  });
});
