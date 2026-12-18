import Link from 'next/link';
import { TranslationsForm, type TranslationRow } from '@/components/admin/SeoForms';
import { flattenMessages, format, getBuiltInMessages, getLocale, getMessages, LOCALES } from '@/lib/i18n';
import { requireStaff } from '@/lib/server/admin';
import { loadTranslations } from '@/lib/server/settings';

const LIMIT = 150;

export default async function AdminTranslations({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ section?: string; q?: string }>;
}) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  await requireStaff(locale, true);
  const t = m.admin.translations;
  const { section = 'home', q = '' } = await searchParams;
  const overrides = await loadTranslations();
  const builtIn = Object.fromEntries(LOCALES.map((l) => [l, flattenMessages(getBuiltInMessages(l))]));
  const sections = Object.keys(getBuiltInMessages('uk'));
  const term = q.trim().toLowerCase();
  const all = Object.keys(builtIn.uk!).filter((path) => {
    if (term) {
      return path.toLowerCase().includes(term) || LOCALES.some((l) => (overrides[l]?.[path] ?? builtIn[l]![path] ?? '').toLowerCase().includes(term));
    }
    return section === '*' || path.split('.')[0] === section;
  });
  const rows: TranslationRow[] = all.slice(0, LIMIT).map((path) => ({
    path,
    values: Object.fromEntries(
      LOCALES.map((l) => {
        const base = builtIn[l]![path] ?? '';
        const own = overrides[l]?.[path];
        return [l, { text: own ?? base, builtIn: base, changed: own !== undefined }];
      }),
    ),
  }));
  const changedCount = LOCALES.reduce((n, l) => n + Object.keys(overrides[l] ?? {}).length, 0);
  return (
    <>
      <h1>{m.admin.nav.translations}</h1>
      <p className="hint">{t.hint}</p>
      <form className="row admin-search">
        <input name="q" defaultValue={q} placeholder={t.search} />
        <input type="hidden" name="section" value={section} />
        <button className="btn btn-small">{m.admin.users.find}</button>
      </form>
      <div className="row tabs">
        <strong>{t.section}:</strong>
        {sections.map((s) => (
          <Link key={s} href={`?section=${s}`} className={!term && s === section ? 'tab active' : 'tab'}>
            {s}
          </Link>
        ))}
        {changedCount > 0 && (
          <span className="badge">
            {t.changed}: {changedCount}
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="muted">{t.none}</p>
      ) : (
        <>
          {all.length > LIMIT && <p className="hint">{format(t.tooMany, { n: LIMIT })}</p>}
          <TranslationsForm key={`${section}-${q}`} m={m} rows={rows} locales={LOCALES} />
        </>
      )}
    </>
  );
}
