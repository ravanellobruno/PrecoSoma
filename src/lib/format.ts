const pad = (n: number) => String(n).padStart(2, '0');

/** 123456 -> "R$ 1.234,56" */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}R$ ${reais},${pad(abs % 100)}`;
}

/** Timestamp (ms) -> "13/10/2026" */
export function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Timestamp (ms) -> "08:45" */
export function formatTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Timestamp (ms) -> "13/10/2026 às 08:45" */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function pluralize(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Where a purchase was made, for the lists that show it. */
export function placeLabel(place: string | null): string {
  return place ?? 'Sem local';
}

/** The category of a purchase, for the lists that show it. */
export function categoryLabel(category: string | null): string {
  return category ?? 'Sem categoria';
}
