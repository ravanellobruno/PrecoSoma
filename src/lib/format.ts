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

/** Keeps up to 8 digits and shapes them as "dd/mm/aaaa" while typing. */
export function maskDate(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/**
 * "dd/mm/aaaa" -> timestamp (ms) at the start of that day, or at its last millisecond when
 * `endOfDay` is set. Null when the text is incomplete or not a real date.
 */
export function parseDate(text: string, endOfDay = false): number | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return endOfDay ? new Date(year, month - 1, day + 1).getTime() - 1 : date.getTime();
}

/** Keeps up to 4 digits and shapes them as "hh:mm" while typing. */
export function maskTime(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

/**
 * "dd/mm/aaaa" + "hh:mm" -> timestamp (ms). Null when either text is incomplete or not real.
 */
export function parseDateTime(date: string, time: string): number | null {
  const day = parseDate(date);
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (day === null || !match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  const result = new Date(day);
  result.setHours(hours, minutes, 0, 0);
  return result.getTime();
}

export function pluralize(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}
