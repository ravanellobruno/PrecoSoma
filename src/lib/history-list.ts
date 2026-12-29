import { DESCRIPTION_SEPARATOR, type PurchaseSummary } from '@/db';

export type SortOrder = 'newest' | 'oldest' | 'highest' | 'lowest';

export const SORT_OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'newest', label: 'Mais recentes' },
  { value: 'oldest', label: 'Mais antigos' },
  { value: 'highest', label: 'Maior valor' },
  { value: 'lowest', label: 'Menor valor' },
];

export type PageSize = '5' | '10' | '50' | 'all';

export const PAGE_SIZE_OPTIONS: { value: PageSize; label: string }[] = [
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: '50', label: '50' },
  { value: 'all', label: 'Todos' },
];

export type Page<T> = { items: T[]; page: number; pageCount: number };

/** The items of one page; a page past the end shows the last one (e.g. after deleting). */
export function paginate<T>(list: T[], size: PageSize, page: number): Page<T> {
  if (size === 'all') return { items: list, page: 1, pageCount: 1 };
  const perPage = Number(size);
  const pageCount = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(Math.max(1, page), pageCount);
  return {
    items: list.slice((current - 1) * perPage, current * perPage),
    page: current,
    pageCount,
  };
}

export type HistoryView = {
  /** Any moment of the first and last days of the range; null leaves that end open. */
  from: number | null;
  to: number | null;
  place: string;
  category: string;
  /** Keeps the purchases whose name contains it. */
  name: string;
  /** Keeps the purchases with an item whose description contains it. */
  product: string;
  sort: SortOrder;
};

/** Midnight that starts the day of `ms`, or of the day `addDays` after it. */
export function startOfDay(ms: number, addDays = 0): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + addDays).getTime();
}

/** Lowercase and accent-free, so "Pão de Açúcar" is found by "pao". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** Applies every filter at once (a purchase must pass all of them), then the sort. */
export function viewPurchases(purchases: PurchaseSummary[], view: HistoryView): PurchaseSummary[] {
  const start = view.from === null ? null : startOfDay(view.from);
  const end = view.to === null ? null : startOfDay(view.to, 1) - 1;
  const place = normalize(view.place.trim());
  const category = normalize(view.category.trim());
  const name = normalize(view.name.trim());
  const product = normalize(view.product.trim());

  const list = purchases.filter(
    (p) =>
      (start === null || p.purchased_at >= start) &&
      (end === null || p.purchased_at <= end) &&
      (place === '' || normalize(p.place ?? '').includes(place)) &&
      (category === '' || normalize(p.category ?? '').includes(category)) &&
      (name === '' || normalize(p.name ?? '').includes(name)) &&
      (product === '' ||
        (p.descriptions ?? '')
          .split(DESCRIPTION_SEPARATOR)
          .some((description) => normalize(description).includes(product))),
  );

  // Ties in value fall back to the newest first, so the order is never left to chance.
  return list.sort((a, b) => {
    const newestFirst = b.purchased_at - a.purchased_at || b.id - a.id;
    switch (view.sort) {
      case 'oldest':
        return -newestFirst;
      case 'highest':
        return b.total_cents - a.total_cents || newestFirst;
      case 'lowest':
        return a.total_cents - b.total_cents || newestFirst;
      default:
        return newestFirst;
    }
  });
}
