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
    <ContentPage pageKey="contacts" locale={locale} title={page.title} sections={page.sections}>
      <p className="panel contact-box">
        {system.contactEmail ? (
          <>
            {page.email}: <a href={`mailto:${system.contactEmail}`}>{system.contactEmail}</a>
          </>
        ) : (
          page.noEmail
        )}
      </p>
    </ContentPage>
  );
}
