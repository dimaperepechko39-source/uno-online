import type { Metadata } from 'next';
import { getLocale, getMessages } from '@/lib/i18n';
import { getSiteSettings } from '@/lib/server/site';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const m = getMessages(getLocale((await params).locale));
  return { title: `${m.rules.title} · UNO Online` };
}

export default async function RulesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const custom = (await getSiteSettings()).system.rulesText[locale].trim();
  if (custom) {
    // Plain text from the admin panel: blank lines separate paragraphs, a line starting with "# " is a heading.
    return (
      <article className="prose">
        <h1>{m.rules.title}</h1>
        {custom.split(/\n\s*\n/).map((block, i) =>
          block.startsWith('# ') ? <h2 key={i}>{block.slice(2)}</h2> : <p key={i} className="pre-line">{block}</p>,
        )}
      </article>
    );
  }
  return (
    <article className="prose">
      <h1>{m.rules.title}</h1>
      <p className="muted">{m.rules.draft}</p>
      {m.rules.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.p.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
      ))}
    </article>
  );
}
