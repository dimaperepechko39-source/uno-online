import type { Metadata } from 'next';
import { ContentPage } from '@/components/content/ContentPage';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';
import { getSiteSettings } from '@/lib/server/site';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  return pageMetadata('contacts', locale, getMessages(locale).pages.contacts);
}

export default async function ContactsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const page = getMessages(locale).pages.contacts;
  const { system } = await getSiteSettings();
  return (
    <ContentPage pageKey="contacts" locale={locale} title={page.title} lead={page.description} sections={[]} cta={false}>
      <div className="contact-grid">
        {page.sections.map((s) => (
          <section key={s.h} className="info-card c-blue">
            <h2>{s.h}</h2>
            {s.p.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
        ))}
        <section className="contact-box">
          <span className="contact-icon" aria-hidden="true">
            ✉
          </span>
          <h2>{page.email}</h2>
          {system.contactEmail ? (
            <a href={`mailto:${system.contactEmail}`} className="contact-mail">
              {system.contactEmail}
            </a>
          ) : (
            <p className="muted">{page.noEmail}</p>
          )}
        </section>
      </div>
    </ContentPage>
  );
}
