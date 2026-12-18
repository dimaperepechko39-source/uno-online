import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Card, Color } from '@uno/engine';
import { CardBack, ColorMark, UnoCard } from '@/components/UnoCard';
import { getMessages, type Locale } from '@/lib/i18n';
import { publicPage, type PageKey } from '@/lib/seo';
import { pageSeo } from '@/lib/server/seo';
import { getSession } from '@/lib/server/session';

export interface Section {
  h: string;
  p: readonly string[];
  /** Card pictures under the text: codes like "red-7", "blue-skip", "wild4". */
  cards?: readonly { show: readonly string[]; caption?: string }[];
  /** Starts a new part of a long page (a big heading before this section). */
  part?: string;
}

function cardFromCode(code: string, i: number): Card | null {
  if (code === 'wild' || code === 'wild4') return { id: `x${i}`, kind: code, color: null, value: null };
  const [color, rest] = code.split('-') as [Color, string];
  if (!COLORS.includes(color) || rest === undefined) return null;
  if (rest === 'skip' || rest === 'reverse' || rest === 'draw2') return { id: `x${i}`, kind: rest, color, value: null };
  const value = Number(rest);
  return Number.isInteger(value) && value >= 0 && value <= 9 ? { id: `x${i}`, kind: 'number', color, value } : null;
}

function CardRows({ rows }: { rows: NonNullable<Section['cards']> }) {
  return (
    <div className="rule-cards">
      {rows.map((row, r) => (
        <figure key={r} className="rule-cards-row">
          <div className="rule-cards-set">
            {row.show.map((code, i) => {
              const card = cardFromCode(code, i);
              return card ? <UnoCard key={i} card={card} width={58} /> : null;
            })}
          </div>
          {row.caption && <figcaption className="muted small">{row.caption}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

/**
 * How the sections are laid out:
 *  cards — a grid of colour cards (About),
 *  steps — a numbered path (How to play),
 *  faq   — questions that open on click (FAQ),
 *  doc   — long text with a table of contents (Rules, Privacy, Terms).
 */
export type Layout = 'cards' | 'steps' | 'faq' | 'doc';

const COLORS: Color[] = ['red', 'blue', 'green', 'yellow'];
const colorAt = (i: number) => COLORS[i % COLORS.length]!;

/** A round colour badge with the colour-blind shape, or a number. */
function Badge({ color, label }: { color: Color; label?: string | number }) {
  return (
    <span className={`badge-dot c-${color}`} aria-hidden="true">
      {label ?? (
        <svg viewBox="0 0 20 20" width="18" height="18">
          <ColorMark color={color} x={10} y={10} size={11} />
        </svg>
      )}
    </span>
  );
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

function slug(text: string, i: number) {
  return `s${i + 1}-${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
}

function Sections({ layout, sections }: { layout: Layout; sections: readonly Section[] }) {
  if (layout === 'cards') {
    return (
      <div className="info-cards">
        {sections.map((s, i) => (
          <section key={s.h} className={`info-card c-${colorAt(i)}`}>
            <Badge color={colorAt(i)} />
            <h2>{s.h}</h2>
            {s.p.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
        ))}
      </div>
    );
  }
  if (layout === 'steps') {
    let n = 0;
    return (
      <ol className="steps">
        {sections.map((s, i) => {
          const m = s.h.match(/^(\d+)\.\s*(.*)$/);
          if (m) n = Number(m[1]);
          return (
            <li key={s.h} className={`step c-${colorAt(i)} ${m ? '' : 'step-extra'}`}>
              <Badge color={colorAt(i)} label={m ? n : '★'} />
              <div>
                <h2>{m ? m[2] : s.h}</h2>
                {s.p.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }
  if (layout === 'faq') {
    return (
      <div className="faq">
        {sections.map((s, i) => (
          <details key={s.h} className={`faq-item c-${colorAt(i)}`} open={i === 0}>
            <summary>
              <Badge color={colorAt(i)} />
              <h2>{s.h}</h2>
              <span className="faq-toggle" aria-hidden="true" />
            </summary>
            <div className="faq-answer">
              {s.p.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    );
  }
  return (
    <div className="doc">
      {sections.length > 3 && (
        <nav className="doc-toc" aria-label="toc">
          <ol>
            {sections
              .filter((s) => s.h)
              .map((s, i) => (
                <li key={s.h}>
                  <a href={`#${slug(s.h, i)}`}>{s.h}</a>
                </li>
              ))}
          </ol>
        </nav>
      )}
      <div className="doc-body">
        {sections.map((s, i) => (
          <section key={s.h || s.p[0]} id={s.h ? slug(s.h, i) : undefined}>
            {s.part && <p className="doc-part">{s.part}</p>}
            {s.h && (
              <h2>
                <Badge color={colorAt(i)} />
                {s.h}
              </h2>
            )}
            {s.p.map((p) => (
              <p key={p} className="pre-line">
                {p}
              </p>
            ))}
            {s.cards && <CardRows rows={s.cards} />}
          </section>
        ))}
      </div>
    </div>
  );
}

/** The decorative fan of cards in the page header, different for every page. */
function HeroCards({ seed }: { seed: number }) {
  const c = (i: number) => colorAt(seed + i);
  return (
    <div className="page-hero-cards" aria-hidden="true">
      <UnoCard card={{ id: 'p1', kind: 'number', color: c(0), value: (seed * 3 + 1) % 10 }} width={70} className="ph ph-1" />
      <UnoCard card={{ id: 'p2', kind: seed % 2 ? 'reverse' : 'skip', color: c(1), value: null }} width={70} className="ph ph-2" />
      <UnoCard card={{ id: 'p3', kind: seed % 3 ? 'wild' : 'wild4', color: null, value: null }} width={70} className="ph ph-3" />
      <CardBack width={70} className="ph ph-4" />
    </div>
  );
}

/** A text page (about, FAQ, privacy…): header, sections, call to action, then the admin's SEO text. */
export async function ContentPage({
  pageKey,
  locale,
  title,
  lead,
  sections,
  layout = 'doc',
  note,
  cta = true,
  children,
}: {
  pageKey: PageKey;
  locale: Locale;
  title: string;
  lead?: string;
  sections: readonly Section[];
  layout?: Layout;
  note?: string;
  cta?: boolean;
  children?: ReactNode;
}) {
  const [seo, session] = await Promise.all([pageSeo(pageKey, locale), cta ? getSession() : null]);
  const m = getMessages(locale);
  const seed = ['about', 'howToPlay', 'faq', 'contacts', 'privacy', 'terms', 'rules', 'cards'].indexOf(pageKey) + 1;
  const related = (['about', 'howToPlay', 'rules', 'faq'] as const).filter((k) => k !== pageKey);
  const label = (k: (typeof related)[number]) => (k === 'rules' ? m.nav.rules : m.footerLinks[k]);
  return (
    <article className={`content-page layout-${layout}`}>
      <header className={`page-hero c-${colorAt(seed)}`}>
        <div>
          <h1>{seo.h1 ?? title}</h1>
          {lead && <p className="page-lead">{lead}</p>}
          {note && <p className="page-note">{note}</p>}
        </div>
        <HeroCards seed={seed} />
      </header>
      <Sections layout={layout} sections={sections} />
      {children}
      {cta && (
        <aside className="cta">
          <div>
            <h2>{m.pages.cta.title}</h2>
            <p>{m.pages.cta.text}</p>
          </div>
          <div className="cta-actions">
            {session ? (
              <Link href={`/${locale}`} className="btn btn-primary">
                {m.pages.cta.play}
              </Link>
            ) : (
              <Link href={`/${locale}/register`} className="btn btn-primary">
                {m.pages.cta.register}
              </Link>
            )}
            <Link href={`/${locale}/demo`} className="btn">
              {m.pages.cta.demo}
            </Link>
          </div>
        </aside>
      )}
      <nav className="related" aria-label={m.pages.more}>
        <span className="muted">{m.pages.more}:</span>
        {related.map((k) => (
          <Link key={k} href={`/${locale}${publicPage(k).path}`}>
            {label(k)}
          </Link>
        ))}
      </nav>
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
