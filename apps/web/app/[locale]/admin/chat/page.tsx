import { ChatFilterForm } from '@/components/admin/ChatFilterForm';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireStaff } from '@/lib/server/admin';
import { chatFilterIsShared, getChatFilter } from '@/lib/server/chatFilter';
import { SSO_URL } from '@/lib/server/env';

export default async function AdminChat({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  await requireStaff(locale);
  if (await chatFilterIsShared()) {
    // One list for every game: edited in the shared admin on web.if.ua.
    return (
      <>
        <h1>{m.admin.chatFilter.title}</h1>
        <p className="notice">{m.admin.chatFilter.shared}</p>
        <p>
          <a className="btn btn-primary" href={`${SSO_URL}/admin/chat`} target="_top">
            {m.admin.chatFilter.openShared}
          </a>
        </p>
      </>
    );
  }
  return (
    <>
      <h1>{m.admin.chatFilter.title}</h1>
      <ChatFilterForm m={m} settings={await getChatFilter()} />
    </>
  );
}
