'use client';

import { useEffect, useState } from 'react';
import { regenerateOverlayToken } from '@/app/[locale]/profile/actions';
import type { Messages } from '@/lib/i18n';

export function OverlayLink({ m, token }: { m: Messages; token: string | null }) {
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  // Blurred by default, so the secret link does not leak on stream.
  const [shown, setShown] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const o = m.overlay;
  const link = token ? `${origin}/overlay/${token}` : '';
  return (
    <section className="panel">
      <h2>{o.title}</h2>
      <p className="small muted">{o.hint}</p>
      {token && (
        <div className="row">
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className={`wide-input${shown ? '' : ' secret-blur'}`}
            aria-label={o.title}
          />
          <button type="button" className="btn btn-small" onClick={() => setShown((v) => !v)}>
            {shown ? o.hide : o.show}
          </button>
          <button
            className="btn btn-small"
            onClick={async () => {
              await navigator.clipboard.writeText(link).catch(() => undefined);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? m.room.copied : m.room.copy}
          </button>
        </div>
      )}
      <form action={regenerateOverlayToken} className="row" style={{ marginTop: 10 }}>
        <button className="btn btn-small">{token ? o.regenerate : o.generate}</button>
      </form>
    </section>
  );
}
