import type { Card } from '@uno/engine';
import type { Messages } from './i18n';

/** Human-readable card name for logs and accessibility, e.g. "червоний 7". */
export function cardName(card: Card, m: Messages): string {
  if (card.kind === 'wild' || card.kind === 'wild4') return m.cards.names[card.kind];
  const color = m.colors[card.color!];
  const what = card.kind === 'number' ? String(card.value) : m.cards.names[card.kind];
  return `${color} ${what}`;
}
