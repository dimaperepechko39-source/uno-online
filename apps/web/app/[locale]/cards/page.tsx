import type { Metadata } from 'next';
import { COLORS, type Card } from '@uno/engine';
import { CardBack, UnoCard } from '@/components/UnoCard';
import { cardName } from '@/lib/cardName';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata, pageSeo } from '@/lib/server/seo';
import { SeoText } from '@/components/content/ContentPage';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('cards', locale, { title: m.cards.title, description: m.pages.descriptions.cards });
}

export default async function CardsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const seo = await pageSeo('cards', locale);
  const numbers: Card[] = COLORS.flatMap((color) =>
    Array.from({ length: 10 }, (_, value) => ({ id: `${color}-${value}`, kind: 'number' as const, color, value })),
  );
  const actions: Card[] = COLORS.flatMap((color) =>
    (['skip', 'reverse', 'draw2'] as const).map((kind) => ({ id: `${color}-${kind}`, kind, color, value: null })),
  );
  const wilds: Card[] = [
    { id: 'wild', kind: 'wild', color: null, value: null },
    { id: 'wild4', kind: 'wild4', color: null, value: null },
  ];
  const group = (title: string, cards: Card[]) => (
    <section>
      <h2>{title}</h2>
      <div className="card-grid">
        {cards.map((c) => (
          <UnoCard key={c.id} card={c} width={80} title={cardName(c, m)} />
        ))}
      </div>
    </section>
  );
  return (
    <div className="prose wide">
      <h1>{seo.h1 ?? m.cards.title}</h1>
      <p>{m.cards.intro}</p>
      {group(m.cards.number, numbers)}
      {group(m.cards.actions, actions)}
      {group(m.cards.wilds, wilds)}
      <section>
        <h2>{m.cards.back}</h2>
        <div className="card-grid">
          <CardBack width={80} />
        </div>
      </section>
      <SeoText text={seo.text} />
    </div>
  );
}
