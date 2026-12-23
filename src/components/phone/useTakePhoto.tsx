'use client';

// Opens the phone's camera and gives back the picture, with a name that says when it was taken
// (phones call every new picture "image.jpg").

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { photoFileName } from '@/lib/images';

/** Render `input` somewhere, and call `take` from a tap (phones open the camera only then). */
export function useTakePhoto(onPhoto: (file: File) => void) {
  const t = useTranslations('phone');
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      capture="environment"
      hidden
      aria-hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) onPhoto(new File([file], photoFileName(t('photo'), file, new Date()), { type: file.type }));
      }}
    />
  );
  return { input, take: () => ref.current?.click() };
}
