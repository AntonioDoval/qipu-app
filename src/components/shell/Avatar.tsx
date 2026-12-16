'use client';

// The person's Google profile picture, or their initials in a circle when there is none (or it
// does not load).

import { useState } from 'react';

export function Avatar({ name, url, size }: { name: string; url: string | null; size: number }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toLocaleUpperCase())
    .join('');

  if (url && !failed) {
    return (
      // A plain <img>: Google's picture is small and already sized. No referrer, which Google's
      // picture server sometimes refuses.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="shrink-0 rounded-full border border-dust object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-soft font-body font-medium text-accent"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {initials || '·'}
    </span>
  );
}
