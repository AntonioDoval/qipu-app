'use client';

// The part of a phone's screen that is not under the keyboard. iPhones lay the keyboard over the page
// without telling the page, so its size is read from the browser (visualViewport) and kept in two CSS
// variables, used by the frame and the sheets (.qipu-visible-area in globals.css).

import { useEffect } from 'react';

export function useVisibleArea(on: boolean) {
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return;
    const root = document.documentElement;
    const measure = () => {
      // Zoomed in with two fingers: the frame keeps its size.
      if (view.scale > 1.01) return;
      root.style.setProperty('--visible-top', `${Math.round(view.offsetTop)}px`);
      root.style.setProperty('--visible-height', `${Math.round(view.height)}px`);
      // With the keyboard up there is no home bar to stay clear of.
      root.toggleAttribute('data-keyboard', window.screen.height - view.height > 260 && isWriting());
    };
    const isWriting = () => {
      const el = document.activeElement;
      return el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
    };
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    document.addEventListener('focusin', measure);
    document.addEventListener('focusout', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
      document.removeEventListener('focusin', measure);
      document.removeEventListener('focusout', measure);
      root.style.removeProperty('--visible-top');
      root.style.removeProperty('--visible-height');
      root.removeAttribute('data-keyboard');
    };
  }, [on]);
}
