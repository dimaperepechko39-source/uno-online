import type { Metadata } from 'next';
import { ContentPage, type Section } from '@/components/content/ContentPage';
import { getLocale, getMessages } from '@/lib/i18n';
import { pageMetadata } from '@/lib/server/seo';
import { getSiteSettings } from '@/lib/server/site';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  return pageMetadata('rules', locale, { title: m.rules.title, description: m.pages.descriptions.rules });
}

/** Rules text from the admin panel: blank lines separate paragraphs, a block starting with "# " is a heading. */
function parseCustomRules(text: string): Section[] {
  const sections: Section[] = [];
  for (const block of text.split(/\n\s*\n/)) {
    if (block.startsWith('# ')) sections.push({ h: block.slice(2).trim(), p: [] });
    else if (sections.length) (sections.at(-1)!.p as string[]).push(block);
    else sections.push({ h: '', p: [block] });
  }
  return sections;
}

export default async function RulesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  const custom = (await getSiteSettings()).system.rulesText[locale].trim();
  return (
    <ContentPage
      pageKey="rules"
      locale={locale}
      title={m.rules.title}
      sections={
        custom
          ? parseCustomRules(custom)
          : [
              ...m.rules.sections.map((x, i) => (i === 0 ? { ...x, part: m.rules.partRules } : x)),
              ...m.rules.site.map((x, i) => (i === 0 ? { ...x, part: m.rules.partSite } : x)),
            ]
      }
      lead={m.pages.descriptions.rules}
      layout="doc"
    />
  );
}
