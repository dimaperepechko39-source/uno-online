'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

const KEY = 'uno-analytics-consent';

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

/** Sends a conversion event (sign_up, create_room…) to GA4 / Tag Manager, if the visitor allowed analytics. */
export function track(event: string, params: Record<string, string | number> = {}) {
  if (typeof window === 'undefined') return;
  window.gtag?.('event', event, params);
  window.dataLayer?.push({ event, ...params });
}

function load(ga4Id: string, gtmId: string) {
  window.dataLayer = window.dataLayer ?? [];
  if (gtmId) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
    document.head.appendChild(s);
  }
  if (ga4Id) {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`;
    document.head.appendChild(s);
    window.gtag = function gtag() {
      // gtag must push the arguments object itself.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', ga4Id);
  }
}

/**
 * Google Analytics 4 and Tag Manager. Nothing is loaded until the visitor clicks "Allow"
 * in the cookie banner; the choice is remembered in this browser.
 */
export function Analytics({
  ga4Id,
  gtmId,
  locale,
  t,
}: {
  ga4Id: string;
  gtmId: string;
  locale: string;
  t: { text: string; accept: string; decline: string; more: string };
}) {
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  const enabled = Boolean(ga4Id || gtmId);

  useEffect(() => {
    if (!enabled) return;
    const saved = localStorage.getItem(KEY);
    setChoice(saved);
    if (saved === 'granted') load(ga4Id, gtmId);
  }, [enabled, ga4Id, gtmId]);

  if (!enabled || choice !== null) return null;
  const decide = (value: 'granted' | 'denied') => {
    localStorage.setItem(KEY, value);
    setChoice(value);
    if (value === 'granted') load(ga4Id, gtmId);
  };
  return (
    <div className="consent" role="dialog" aria-live="polite">
      <p>
        {t.text} <Link href={`/${locale}/privacy`}>{t.more}</Link>
      </p>
      <div className="row">
        <button className="btn btn-small" onClick={() => decide('denied')}>
          {t.decline}
        </button>
        <button className="btn btn-small btn-primary" onClick={() => decide('granted')}>
          {t.accept}
        </button>
      </div>
    </div>
  );
}
