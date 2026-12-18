import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '../globals.css';

export const metadata: Metadata = { title: 'UNO Online overlay', robots: { index: false, follow: false } };

/** Bare page for OBS: no header, transparent background. */
export default function OverlayLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk">
      <body className="overlay-body">{children}</body>
    </html>
  );
}
