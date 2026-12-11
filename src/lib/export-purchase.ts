import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { totalCents, type Item } from '@/db';
import { formatCents, formatDateTime } from '@/lib/format';

export type ExportFormat = 'pdf' | 'csv';

/** What is exported: the purchase as shown on screen, unsaved edits included. */
export type PurchaseExport = {
  name: string | null;
  place: string | null;
  purchasedAt: number;
  /** In the order shown on screen (newest first); exported in the order they were added. */
  items: Item[];
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "compra-2026-12-11-1718", so exports of different purchases do not overwrite each other. */
function baseFileName(purchasedAt: number): string {
  const d = new Date(purchasedAt);
  return `compra-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/** 1250 -> "12,50": a number a spreadsheet set to Portuguese reads as such. */
function decimal(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${pad(abs % 100)}`;
}

function csvField(value: string): string {
  return /[";\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Semicolon-separated, as Excel and Google Sheets expect in Brazil (the comma is the decimal
 * separator). Starts with a BOM so Excel opens the accents as UTF-8.
 */
export function purchaseCsv(purchase: PurchaseExport): string {
  const rows: string[][] = [
    ['Compra', purchase.name ?? ''],
    ['Local', purchase.place ?? ''],
    ['Data', formatDateTime(purchase.purchasedAt)],
    [],
    ['Descrição', 'Quantidade', 'Preço unitário', 'Subtotal'],
    ...[...purchase.items].reverse().map((item) => [
      item.description ?? '',
      // "Sem quantidade": the price is the total paid.
      item.by_weight ? '' : String(item.quantity),
      decimal(item.price_cents),
      decimal(item.price_cents * item.quantity),
    ]),
    [],
    ['Total', '', '', decimal(totalCents(purchase.items))],
  ];
  return '﻿' + rows.map((row) => row.map(csvField).join(';')).join('\r\n') + '\r\n';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function purchaseHtml(purchase: PurchaseExport): string {
  const details = [purchase.place, formatDateTime(purchase.purchasedAt)]
    .filter((part): part is string => !!part)
    .map(escapeHtml)
    .join(' · ');
  const rows = [...purchase.items]
    .reverse()
    .map(
      (item) => `
        <tr>
          <td>${item.description ? escapeHtml(item.description) : '<span class="muted">Sem descrição</span>'}</td>
          <td class="num">${item.by_weight ? '—' : item.quantity}</td>
          <td class="num">${item.by_weight ? '—' : formatCents(item.price_cents)}</td>
          <td class="num">${formatCents(item.price_cents * item.quantity)}</td>
        </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<style>
  @page { margin: 40px; }
  body { font-family: -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1c1c1e; font-size: 12px; margin: 0; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .details { color: #6b6b70; margin: 0 0 20px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 11px; color: #6b6b70; font-weight: 600; border-bottom: 1px solid #c8c8cc; padding: 6px 4px; }
  td { border-bottom: 1px solid #ebebee; padding: 7px 4px; vertical-align: top; }
  th:first-child { width: 55%; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  th.num { text-align: right; }
  .muted { color: #9a9aa0; }
  tfoot td { border-bottom: none; border-top: 2px solid #1c1c1e; font-weight: 700; font-size: 14px; padding-top: 10px; }
  .count { color: #6b6b70; margin-top: 12px; }
</style>
</head>
<body>
  <h1>${escapeHtml(purchase.name ?? 'Compra')}</h1>
  <p class="details">${details}</p>
  <table>
    <thead>
      <tr><th>Descrição</th><th class="num">Qtd.</th><th class="num">Preço</th><th class="num">Subtotal</th></tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr><td colspan="3">Total</td><td class="num">${formatCents(totalCents(purchase.items))}</td></tr>
    </tfoot>
  </table>
  <p class="count">${purchase.items.length} ${purchase.items.length === 1 ? 'item' : 'itens'}</p>
</body>
</html>`;
}

/** Writes the purchase as a PDF or CSV file and opens the system share sheet for it. */
export async function sharePurchase(purchase: PurchaseExport, format: ExportFormat) {
  const target = new File(Paths.cache, `${baseFileName(purchase.purchasedAt)}.${format}`);
  if (target.exists) target.delete();

  if (format === 'csv') {
    target.create();
    await target.write(purchaseCsv(purchase));
  } else {
    // A4 at 72 PPI. The PDF is written under a random name; moved so it is shared with a clear one.
    const { uri } = await Print.printToFileAsync({
      html: purchaseHtml(purchase),
      width: 595,
      height: 842,
    });
    await new File(uri).move(target);
  }

  await Sharing.shareAsync(target.uri, {
    mimeType: format === 'pdf' ? 'application/pdf' : 'text/csv',
    UTI: format === 'pdf' ? 'com.adobe.pdf' : 'public.comma-separated-values-text',
    dialogTitle: format === 'pdf' ? 'Compartilhar PDF' : 'Compartilhar CSV',
  });
}
