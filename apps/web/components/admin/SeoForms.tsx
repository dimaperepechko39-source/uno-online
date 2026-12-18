'use client';

import { useActionState } from 'react';
import { saveAnalyticsAction, saveSeoAction, saveTranslationsAction } from '@/app/[locale]/admin/actions';
import type { Messages } from '@/lib/i18n';
import type { SeoEntry, SystemSettings } from '@/lib/server/settings';

function Saved({ state, m }: { state: { ok: boolean; error?: string } | null; m: Messages }) {
  if (!state) return null;
  return state.ok ? <p className="notice">{m.admin.settings.saved}</p> : <p className="form-error">{state.error}</p>;
}

export function SeoForm({
  m,
  pageKey,
  locale,
  values,
  defaults,
}: {
  m: Messages;
  pageKey: string;
  locale: string;
  values: Partial<SeoEntry>;
  defaults: { title: string; description: string; h1: string; canonical: string; ogImage: string; index: boolean };
}) {
  const [state, action, pending] = useActionState(saveSeoAction.bind(null, pageKey, locale), null);
  const t = m.admin.seo;
  const text = (k: 'title' | 'description' | 'h1' | 'canonical' | 'ogTitle' | 'ogDescription' | 'ogImage', placeholder: string, long = false) => (
    <label>
      {t[k]}
      {long ? (
        <textarea name={k} rows={2} defaultValue={values[k] ?? ''} placeholder={placeholder} />
      ) : (
        <input name={k} defaultValue={values[k] ?? ''} placeholder={placeholder} />
      )}
    </label>
  );
  return (
    // key: a different page or language starts with fresh fields.
    <form key={`${pageKey}-${locale}`} action={action} className="form panel admin-form">
      <p className="hint">{t.hint}</p>
      {text('title', defaults.title)}
      {text('description', defaults.description, true)}
      {text('h1', defaults.h1)}
      {text('canonical', defaults.canonical)}
      <div className="grid-2">
        <label>
          {t.robots}
          <select name="robots" defaultValue={values.robots ?? ''}>
            <option value="">
              {t.byDefault} ({defaults.index ? 'index' : 'noindex'})
            </option>
            <option value="index">{t.index}</option>
            <option value="noindex">{t.noindex}</option>
          </select>
        </label>
        <label>
          {t.sitemap}
          <select name="sitemap" defaultValue={values.sitemap ?? ''}>
            <option value="">{t.byDefault}</option>
            <option value="yes">{t.yes}</option>
            <option value="no">{t.no}</option>
          </select>
        </label>
      </div>
      {text('ogTitle', values.title || defaults.title)}
      {text('ogDescription', values.description || defaults.description, true)}
      {text('ogImage', defaults.ogImage)}
      <label>
        {t.text}
        <textarea name="text" rows={6} defaultValue={values.text ?? ''} />
      </label>
      <Saved state={state} m={m} />
      <button className="btn btn-primary" disabled={pending}>
        {m.admin.settings.save}
      </button>
    </form>
  );
}

export function AnalyticsForm({ m, settings }: { m: Messages; settings: SystemSettings }) {
  const [state, action, pending] = useActionState(saveAnalyticsAction, null);
  const t = m.admin.seo;
  const field = (k: 'ga4Id' | 'gtmId' | 'gscVerification' | 'contactEmail', placeholder: string) => (
    <label>
      {t[k]}
      <input name={k} defaultValue={settings[k]} placeholder={placeholder} />
    </label>
  );
  return (
    <form action={action} className="form panel admin-form">
      <h2>{t.analytics}</h2>
      <p className="hint">{t.analyticsHint}</p>
      {field('ga4Id', 'G-XXXXXXXXXX')}
      {field('gtmId', 'GTM-XXXXXXX')}
      {field('gscVerification', '')}
      {field('contactEmail', 'hello@example.com')}
      <Saved state={state} m={m} />
      <button className="btn btn-primary" disabled={pending}>
        {m.admin.settings.save}
      </button>
    </form>
  );
}

export interface TranslationRow {
  path: string;
  values: Record<string, { text: string; builtIn: string; changed: boolean }>;
}

export function TranslationsForm({ m, rows, locales }: { m: Messages; rows: TranslationRow[]; locales: readonly string[] }) {
  const [state, action, pending] = useActionState(saveTranslationsAction, null);
  const t = m.admin.translations;
  return (
    <form action={action} className="admin-form translations">
      <input type="hidden" name="paths" value={JSON.stringify(rows.map((r) => r.path))} />
      <table className="admin-table">
        <thead>
          <tr>
            <th>{t.key}</th>
            {locales.map((l) => (
              <th key={l}>{l.toUpperCase()}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.path}>
              <td className="small">
                <code>{r.path}</code>
              </td>
              {locales.map((l) => {
                const v = r.values[l]!;
                return (
                  <td key={l}>
                    <textarea
                      name={`${l}:${r.path}`}
                      defaultValue={v.text}
                      rows={Math.min(6, Math.max(1, Math.ceil(v.text.length / 60)))}
                      title={v.changed ? `${t.default}: ${v.builtIn}` : undefined}
                    />
                    {v.changed && <span className="badge">{t.changed}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="sticky-save">
        <Saved state={state} m={m} />
        <button className="btn btn-primary" disabled={pending}>
          {t.save}
        </button>
      </div>
    </form>
  );
}
