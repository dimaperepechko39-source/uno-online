import { ChatFilterForm } from '@/components/admin/ChatFilterForm';
import { getLocale, getMessages } from '@/lib/i18n';
import { requireStaff } from '@/lib/server/admin';
import { getChatFilter } from '@/lib/server/chatFilter';

export default async function AdminChat({ params }: { params: Promise<{ locale: string }> }) {
  const locale = getLocale((await params).locale);
  const m = getMessages(locale);
  await requireStaff(locale);
  return (
    <>
      <h1>{m.admin.chatFilter.title}</h1>
      <ChatFilterForm m={m} settings={await getChatFilter()} />
    </>
  );
}
