'use client';

import { useEffect, useRef, useState } from 'react';
import type { Messages } from '@/lib/i18n';

/** Vendor-prefixed Fullscreen API (older Safari on Mac and iPad). */
type FsDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

function fullscreenElement(): Element | null {
  const d = document as FsDocument;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
}

function nativeSupported(): boolean {
  const d = document as FsDocument;
  return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
}

/**
 * Shows the game table (the closest `.fs-root`) on the whole screen.
 * Uses the Fullscreen API where the browser has it. iPhone Safari has none for
 * pages, so there the table is laid over the whole page instead (the browser
 * bars stay; a site added to the home screen has none).
 */
export function FullscreenButton({ m }: { m: Messages }) {
  const button = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(false);

  const root = () => button.current?.closest<FsElement>('.fs-root') ?? null;

  useEffect(() => {
    const sync = () => {
      const el = root();
      setOn(!!el && (fullscreenElement() === el || el.classList.contains('fs-fallback')));
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    const onKey = (e: KeyboardEvent) => {
      const el = root();
      if (e.key === 'Escape' && el?.classList.contains('fs-fallback')) {
        el.classList.remove('fs-fallback');
        document.documentElement.classList.remove('fs-lock');
        sync();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      document.removeEventListener('keydown', onKey);
      // The table is going away (back to the room, a new game): undo the page lock.
      document.documentElement.classList.remove('fs-lock');
    };
  }, []);

  const toggle = async () => {
    const el = root();
    if (!el) return;
    const d = document as FsDocument;
    if (el.classList.contains('fs-fallback')) {
      el.classList.remove('fs-fallback');
      document.documentElement.classList.remove('fs-lock');
      setOn(false);
      return;
    }
    if (fullscreenElement()) {
      await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
      return;
    }
    if (nativeSupported()) {
      try {
        if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
        else await el.webkitRequestFullscreen?.();
        return;
      } catch {
        // Refused by the browser: fall back to covering the page.
      }
    }
    el.classList.add('fs-fallback');
    document.documentElement.classList.add('fs-lock');
    setOn(true);
  };

  const label = on ? m.game.fullscreenExit : m.game.fullscreen;
  return (
    <button ref={button} type="button" className="btn btn-small fs-toggle" onClick={toggle} aria-pressed={on} title={label}>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {on ? (
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        ) : (
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        )}
      </svg>
      <span className="fs-label">{label}</span>
    </button>
  );
}
