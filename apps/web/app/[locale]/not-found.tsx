import Link from 'next/link';
import { getMessages } from '@/lib/i18n';

/** 404 page. It gets no route params, so the text is shown in both languages. */
export default function NotFound() {
  const uk = getMessages('uk').notFound;
  const en = getMessages('en').notFound;
  return (
    <div className="prose not-found">
      <h1>{uk.title}</h1>
      <p>{uk.text}</p>
      <p className="muted" lang="en">
        {en.title}. {en.text}
      </p>
      <Link href="/uk" className="btn btn-primary">
        {uk.home}
      </Link>
    </div>
  );
}
