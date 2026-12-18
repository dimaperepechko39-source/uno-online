import Link from 'next/link';
import { CardBack, UnoCard } from '@/components/UnoCard';
import { getLocale, getMessages } from '@/lib/i18n';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-cards" aria-hidden="true">
          <UnoCard card={{ id: 'h1', kind: 'number', color: 'red', value: 7 }} width={96} className="fan fan-1" />
          <UnoCard card={{ id: 'h2', kind: 'skip', color: 'blue', value: null }} width={96} className="fan fan-2" />
          <UnoCard card={{ id: 'h3', kind: 'wild4', color: null, value: null }} width={96} className="fan fan-3" />
          <UnoCard card={{ id: 'h4', kind: 'draw2', color: 'green', value: null }} width={96} className="fan fan-4" />
          <CardBack width={96} className="fan fan-5" />
        </div>
        <h1>
          <span className="logo-uno big">UNO</span> Online
        </h1>
        <p className="tagline">{m.home.tagline}</p>
        <div className="hero-actions">
          <Link href={`/${locale}/demo`} className="btn btn-primary">
            {m.home.playDemo}
          </Link>
          <Link href={`/${locale}/rules`} className="btn">
            {m.home.readRules}
          </Link>
        </div>
        <p className="muted">{m.home.soon}</p>
      </section>
      <section className="features">
        {m.home.features.map((f) => (
          <article key={f.title} className="feature">
            <h2>{f.title}</h2>
            <p>{f.text}</p>
          </article>
        ))}
      </section>
      <p className="stage-note">{m.home.stageNote}</p>
    </div>
  );
}
