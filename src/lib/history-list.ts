import type { PurchaseSummary } from '@/db';
import { parseDate } from '@/lib/format';

export type SortKey = 'date' | 'place';

export type SortRule = { key: SortKey; ascending: boolean };

export type HistoryView = {
  /** "dd/mm/aaaa"; an incomplete or invalid date leaves that end of the range open. */
  from: string;
  to: string;
  place: string;
  /** In priority order: later rules only break ties of the earlier ones. Empty is the normal order. */
  sorts: SortRule[];
};

/** Lowercase and accent-free, so "Pão de Açúcar" is found by "pao". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/**
 * Applies every filter at once (a purchase must pass all of them), then the sort. A blank place
 * counts as the lowest text, so such purchases sit at one end of a place sort.
 */
export function viewPurchases(purchases: PurchaseSummary[], view: HistoryView): PurchaseSummary[] {
  const start = parseDate(view.from);
  const end = parseDate(view.to, true);
  const place = normalize(view.place.trim());

  const list = purchases.filter(
    (p) =>
      (start === null || p.purchased_at >= start) &&
      (end === null || p.purchased_at <= end) &&
      (place === '' || normalize(p.place ?? '').includes(place)),
  );

  // The normal order (newest first) always ends the chain, so ties are never left to chance.
  return list.sort((a, b) => {
    for (const { key, ascending } of view.sorts) {
      const direction = ascending ? 1 : -1;
      if (key === 'place') {
        const placeA = normalize((a.place ?? '').trim());
        const placeB = normalize((b.place ?? '').trim());
        if (placeA !== placeB) return placeA < placeB ? -direction : direction;
      } else if (a.purchased_at !== b.purchased_at) {
        return direction * (a.purchased_at - b.purchased_at);
      }
    }
    return b.purchased_at - a.purchased_at || b.id - a.id;
  });
}
