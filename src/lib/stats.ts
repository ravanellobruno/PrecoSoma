import type { PurchasedItem, PurchaseSummary } from '@/db';
import { normalize, startOfDay } from '@/lib/history-list';

export type ProductStat = { name: string; units: number; spentCents: number };

/** How the unit price of a product went from its first purchase to its last, in the period. */
export type PriceChange = { name: string; fromCents: number; toCents: number; ratio: number };

export type Stats = {
  count: number;
  totalCents: number;
  mostExpensive: PurchaseSummary;
  cheapest: PurchaseSummary;
  mostItems: PurchaseSummary;
  topByUnits: ProductStat[];
  topBySpent: ProductStat[];
  biggestRise: PriceChange | null;
  biggestDrop: PriceChange | null;
};

const TOP_PRODUCTS = 10;

/**
 * Statistics of the purchases (and their items) made from the day of `from` to the day of `to`
 * (either end open when null); null when there are none.
 */
export function computeStats(
  allPurchases: PurchaseSummary[],
  allItems: PurchasedItem[],
  from: number | null,
  to: number | null,
): Stats | null {
  const start = from === null ? null : startOfDay(from);
  const end = to === null ? null : startOfDay(to, 1) - 1;
  const inRange = (ms: number) => (start === null || ms >= start) && (end === null || ms <= end);
  const purchases = allPurchases.filter((p) => inRange(p.purchased_at));
  const items = allItems.filter((i) => inRange(i.purchased_at));
  if (purchases.length === 0) return null;

  const totalCents = purchases.reduce((sum, p) => sum + p.total_cents, 0);
  const pick = (better: (a: PurchaseSummary, b: PurchaseSummary) => boolean) =>
    purchases.reduce((best, p) => (better(p, best) ? p : best));

  return {
    count: purchases.length,
    totalCents,
    mostExpensive: pick((a, b) => a.total_cents > b.total_cents),
    cheapest: pick((a, b) => a.total_cents < b.total_cents),
    mostItems: pick((a, b) => a.item_count > b.item_count),
    ...productStats(items),
  };
}

function productStats(items: PurchasedItem[]) {
  // Items come oldest first, so the last spelling seen (the newest) names the product.
  const byProduct = new Map<string, ProductStat & { prices: number[] }>();
  for (const item of items) {
    const name = item.description?.trim();
    if (!name) continue;
    const key = normalize(name);
    const entry = byProduct.get(key) ?? { name, units: 0, spentCents: 0, prices: [] };
    entry.name = name;
    entry.units += item.quantity;
    entry.spentCents += item.price_cents * item.quantity;
    entry.prices.push(item.price_cents);
    byProduct.set(key, entry);
  }
  const products = [...byProduct.values()];
  const top = (score: (p: ProductStat) => number) =>
    [...products]
      .sort((a, b) => score(b) - score(a))
      .slice(0, TOP_PRODUCTS)
      .map(({ name, units, spentCents }) => ({ name, units, spentCents }));

  const changes: PriceChange[] = products
    .filter((p) => p.prices.length > 1 && p.prices[0] > 0)
    .map((p) => {
      const fromCents = p.prices[0];
      const toCents = p.prices[p.prices.length - 1];
      return { name: p.name, fromCents, toCents, ratio: (toCents - fromCents) / fromCents };
    });
  const rises = changes.filter((c) => c.ratio > 0).sort((a, b) => b.ratio - a.ratio);
  const drops = changes.filter((c) => c.ratio < 0).sort((a, b) => a.ratio - b.ratio);

  return {
    topByUnits: top((p) => p.units),
    topBySpent: top((p) => p.spentCents),
    biggestRise: rises[0] ?? null,
    biggestDrop: drops[0] ?? null,
  };
}

/** One purchase of a product, with how its unit price moved since the purchase before. */
export type PricePoint = PurchasedItem & { diffCents: number | null };

/** Every purchase of the product (named ignoring case and accents), oldest first. */
export function priceHistory(items: PurchasedItem[], product: string): PricePoint[] {
  const key = normalize(product.trim());
  if (key === '') return [];
  let previous: number | null = null;
  return items
    .filter((i) => normalize(i.description?.trim() ?? '') === key)
    .map((item) => {
      const diffCents: number | null = previous === null ? null : item.price_cents - previous;
      previous = item.price_cents;
      return { ...item, diffCents };
    });
}

/** "+12,5%" / "-3%" / "0%" */
export function formatRatio(ratio: number): string {
  const pct = Math.round(ratio * 1000) / 10;
  const text = String(Math.abs(pct)).replace('.', ',');
  return `${pct > 0 ? '+' : pct < 0 ? '-' : ''}${text}%`;
}
