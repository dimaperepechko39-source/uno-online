import type { Metadata } from 'next';
import { getLocale, getMessages } from '@/lib/i18n';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const m = getMessages(getLocale((await params).locale));
  return { title: `${m.rules.title} · UNO Online` };
}

export default async function RulesPage({ params }: { params: Promise<{ locale: string }> }) {
  const m = getMessages(getLocale((await params).locale));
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
