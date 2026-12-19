import { describe, expect, it } from 'vitest';
import { imageFileName, imageMarkdown, noteImageFiles, renameNoteImage } from './noteImages';

describe('images in notes', () => {
  it('writes a standard Markdown image, relative to the note in Notes/', () => {
    expect(imageMarkdown({ title: 'Feria [de] Huancayo', drive: { fileName: 'Feria de Huancayo (1)_2026.jpg' } })).toBe(
      '![Feria de Huancayo](../Feria%20de%20Huancayo%20%281%29_2026.jpg)',
    );
    expect(imageMarkdown({ title: 'x', drive: null })).toBeNull();
  });

  it('finds the image files a note shows, not web images or files in other folders', () => {
    const body = 'Ver ![Feria](../Feria%20de%20Huancayo_2026.jpg) y ![x](<../Otra foto.png>)\n![web](https://a.org/b.png) ![d](sub/c.png) ![e](Feria%20de%20Huancayo_2026.jpg)';
    expect(noteImageFiles(body)).toEqual(['Feria de Huancayo_2026.jpg', 'Otra foto.png']);
    expect(imageFileName('data:image/png;base64,xx')).toBeNull();
  });

  it('follows a renamed image, keeping its description', () => {
    const body = 'A ![Mi feria](../Feria_2026.jpg) y ![b](../Otra.png)';
    expect(renameNoteImage(body, 'Feria_2026.jpg', 'Feria de Huancayo_2026.jpg')).toBe('A ![Mi feria](../Feria%20de%20Huancayo_2026.jpg) y ![b](../Otra.png)');
  });
});
