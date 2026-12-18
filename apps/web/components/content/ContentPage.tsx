import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import type { PageKey } from '@/lib/seo';
import { pageSeo } from '@/lib/server/seo';

export interface Section {
  h: string;
  p: readonly string[];
}

/** SEO text from the admin panel: blank lines separate paragraphs. */
export function SeoText({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <section className="seo-text">
      {text.split(/\n\s*\n/).map((block, i) => (
        <p key={i} className="pre-line">
          {block}
        </p>
      ))}
    </section>
  );
}

/** A text page (about, FAQ, privacy…): H1, sections, then the admin's SEO text. */
export async function ContentPage({
  pageKey,
  locale,
  title,
  sections,
  note,
  children,
}: {
  pageKey: PageKey;
  locale: Locale;
  title: string;
  sections: readonly Section[];
  note?: string;
  children?: ReactNode;
}) {
  const seo = await pageSeo(pageKey, locale);
  return (
    <article className="prose">
      <h1>{seo.h1 ?? title}</h1>
      {note && <p className="muted">{note}</p>}
      {sections.map((s) => (
        <section key={s.h || s.p[0]}>
          {s.h && <h2>{s.h}</h2>}
          {s.p.map((p) => (
            <p key={p} className="pre-line">
              {p}
            </p>
          ))}
        </section>
      ))}
      {children}
      <SeoText text={seo.text} />
    </article>
  );
}

/** Structured data for search engines (schema.org). */
export function JsonLd({ data }: { data: object }) {
  // JSON.stringify output with "<" escaped cannot break out of the script tag.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
