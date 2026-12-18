import { notFound } from 'next/navigation';

/** Any unknown address under /uk or /en: show our 404 page (with the site header) and a 404 status. */
export default function CatchAll() {
  notFound();
}
