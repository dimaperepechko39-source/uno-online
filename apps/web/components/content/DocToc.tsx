'use client';

import { useEffect, useRef, useState } from 'react';

type Item = { id: string; h: string; part?: string };

/** Table of contents that highlights the section currently being read. */
export function DocToc({ items }: { items: Item[] }) {
  const [active, setActive] = useState(items[0]?.id ?? '');
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const els = items
      .map((it) => document.getElementById(it.id))
      .filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      // The active section is the last one whose top passed the upper third of the screen.
      const line = window.innerHeight * 0.3;
      let current = els[0].id;
      for (const el of els) {
        if (el.getBoundingClientRect().top <= line) current = el.id;
        else break;
      }
      // At the very bottom, the last section wins even if it is short.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = els[els.length - 1].id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);

  useEffect(() => {
    const link = navRef.current?.querySelector<HTMLElement>(`a[href="#${CSS.escape(active)}"]`);
    const nav = navRef.current;
    if (!link || !nav || nav.scrollHeight <= nav.clientHeight) return;
    const top = link.offsetTop - nav.clientHeight / 2;
    nav.scrollTo({ top, behavior: 'smooth' });
  }, [active]);

  // Split the list where a new part (e.g. "How to play on the site") begins.
  const groups: { part?: string; start: number; items: Item[] }[] = [];
  items.forEach((it, i) => {
    if (!groups.length || it.part) groups.push({ part: it.part, start: i + 1, items: [] });
    groups[groups.length - 1].items.push(it);
  });

  return (
    <nav className="doc-toc" aria-label="toc" ref={navRef}>
      {groups.map((g) => (
        <div key={g.items[0].id}>
          {g.part && <p className="doc-toc-part">{g.part}</p>}
          <ol start={g.start}>
            {g.items.map((it) => (
              <li key={it.id} className={it.id === active ? 'active' : undefined}>
                <a href={`#${it.id}`} aria-current={it.id === active ? 'location' : undefined}>
                  {it.h}
                </a>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </nav>
  );
}
