/** Public pages that search engines may see. Paths are added after /uk or /en. */
export const PUBLIC_PAGES = [
  { key: 'home', path: '', index: true },
  { key: 'about', path: '/about', index: true },
  { key: 'rules', path: '/rules', index: true },
  { key: 'howToPlay', path: '/how-to-play', index: true },
  { key: 'faq', path: '/faq', index: true },
  { key: 'cards', path: '/cards', index: true },
  { key: 'rating', path: '/rating', index: true },
  { key: 'contacts', path: '/contacts', index: true },
  { key: 'privacy', path: '/privacy', index: true },
  { key: 'terms', path: '/terms', index: true },
  { key: 'register', path: '/register', index: true },
  { key: 'demo', path: '/demo', index: false },
] as const;

export type PageKey = (typeof PUBLIC_PAGES)[number]['key'];

export function publicPage(key: PageKey) {
  return PUBLIC_PAGES.find((p) => p.key === key)!;
}
