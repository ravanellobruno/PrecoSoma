import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AutocompleteInput,
  PRODUCTS,
  Suggestions,
  useAutocomplete,
} from '@/components/autocomplete';
import { BarChart } from '@/components/bar-chart';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { EmptyState } from '@/components/empty-state';
import { Loader } from '@/components/loader';
import { StatSection, StatTile, StatTiles } from '@/components/stat-blocks';
import { listPurchasedItems, type PurchasedItem } from '@/db';
import { categoryLabel, formatCents, formatDate, placeLabel } from '@/lib/format';
import { formatRatio, priceHistory, type PricePoint } from '@/lib/stats';
import { useResetOnLeave } from '@/lib/reset-on-leave';
import { useScrollToTopOnFocus } from '@/lib/use-scroll-to-top-on-focus';
import { colors, radius } from '@/theme';

/** 127 -> "+R$ 1,27"; -50 -> "-R$ 0,50"; 0 -> "R$ 0,00". */
function diffText(cents: number): string {
  return `${cents > 0 ? '+' : ''}${formatCents(cents)}`;
}

/** "20/06/26": short enough to fit under a bar. */
function shortDate(ms: number): string {
  return formatDate(ms).replace(/\/(\d{2})(\d{2})$/, '/$2');
}

/**
 * Every price paid for one product, over time. Opened from the statistics with `product`, it
 * starts with that product chosen.
 */
export default function PricesScreen() {
  const db = useSQLiteContext();
  const { product } = useLocalSearchParams<{ product?: string }>();
  const [text, setText] = useState(product ?? '');
  // A product handed over (from the statistics) replaces what is typed; opening the screen from
  // the menu hands over none, which empties the field.
  const [handedOver, setHandedOver] = useState(product);
  if (product !== handedOver) {
    setHandedOver(product);
    setText(product ?? '');
  }
  useResetOnLeave(
    useCallback(() => {
      setText('');
      // So the same product, handed over again, counts as a new one.
      setHandedOver(undefined);
    }, []),
  );

  const [items, setItems] = useState<PurchasedItem[] | null>(null);
  const listRef = useRef<FlatList<PricePoint>>(null);
  useScrollToTopOnFocus(listRef);
  useFocusEffect(
    useCallback(() => {
      listPurchasedItems(db).then(setItems);
    }, [db]),
  );

  const autocomplete = useAutocomplete(text, setText, PRODUCTS);
  const history = useMemo(() => (items === null ? [] : priceHistory(items, text)), [items, text]);
  // Newest first in the list; the chart reads oldest to newest.
  const newestFirst = useMemo(() => [...history].reverse(), [history]);

  const prices = history.map((p) => p.price_cents);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const first = history[0];
  const last = history[history.length - 1];
  const name = last?.description?.trim() ?? text.trim();
  // From the first price to the last; null with a single price.
  const change =
    history.length > 1 && first.price_cents > 0
      ? (last.price_cents - first.price_cents) / first.price_cents
      : null;

  return (
    <View style={styles.screen}>
      <DismissKeyboard style={styles.top}>
        <AutocompleteInput
          accessibilityLabel="Produto"
          style={styles.field}
          inputStyle={styles.fieldInput}
          value={text}
          onChangeText={setText}
          {...autocomplete.inputProps}
          open={autocomplete.suggestions.length > 0}
          listProps={autocomplete.listProps}
          onClear={() => setText('')}
          placeholder="Escolha um produto"
        />
        <Suggestions
          suggestions={autocomplete.suggestions}
          loading={autocomplete.loading}
          onChoose={autocomplete.choose}
        />
      </DismissKeyboard>

      <FlatList
        ref={listRef}
        style={styles.list}
        contentContainerStyle={history.length === 0 ? styles.emptyList : styles.listContent}
        data={newestFirst}
        keyExtractor={(p, i) => `${p.purchase_id}-${i}`}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          items === null ? (
            <Loader />
          ) : text.trim() === '' ? (
            <EmptyState
              title="Escolha um produto"
              hint="Digite o nome ou toque na seta para ver todos os preços que você pagou por ele."
            />
          ) : (
            <EmptyState
              title="Nenhuma compra com este produto"
              hint="Os preços aparecem aqui depois que uma compra com ele é finalizada."
            />
          )
        }
        ListHeaderComponent={
          history.length === 0 ? undefined : (
            <View style={styles.header}>
              <Text style={styles.title} numberOfLines={2}>
                {name}
              </Text>
              <StatTiles>
                <StatTile
                  label="Primeiro preço"
                  value={formatCents(first.price_cents)}
                  detail={`em ${formatDate(first.purchased_at)}`}
                />
                <StatTile
                  label="Último preço"
                  value={formatCents(last.price_cents)}
                  detail={`em ${formatDate(last.purchased_at)}`}
                />
                <VariationCard ratio={change} diffCents={last.price_cents - first.price_cents} />
                <StatTile narrow label="Menor preço" value={formatCents(min)} />
                <StatTile narrow label="Maior preço" value={formatCents(max)} />
                <StatTile
                  narrow
                  label="Preço médio"
                  value={formatCents(Math.round(prices.reduce((a, b) => a + b, 0) / prices.length))}
                />
              </StatTiles>

              <StatSection title="Preço ao longo do tempo">
                <View style={styles.chart}>
                  <BarChart
                    columnWidth={history.length > 6 ? 56 : undefined}
                    accessibilityLabel={`Gráfico do preço de ${name}`}
                    bars={history.map((p, i) => ({
                      key: `${p.purchase_id}-${i}`,
                      label: shortDate(p.purchased_at),
                      value: p.price_cents,
                      valueLabel: formatCents(p.price_cents).replace('R$ ', ''),
                      tone:
                        min === max
                          ? undefined
                          : p.price_cents === min
                            ? 'low'
                            : p.price_cents === max
                              ? 'high'
                              : undefined,
                    }))}
                  />
                </View>
              </StatSection>

              <Text style={styles.listTitle}>Todas as compras</Text>
            </View>
          )
        }
        renderItem={({ item }) => <PriceRow point={item} />}
      />
    </View>
  );
}

/** How the price went from the first purchase to the last: in percent and in reais, side by side. */
function VariationCard({ ratio, diffCents }: { ratio: number | null; diffCents: number }) {
  const tone = ratio === null || diffCents === 0 ? null : diffCents > 0 ? styles.up : styles.down;
  return (
    <View style={styles.variation}>
      <Text style={styles.variationLabel}>Variação (do primeiro para o último preço pago)</Text>
      {ratio === null ? (
        <Text style={styles.variationHint}>
          Aparece quando o produto tiver pelo menos 2 compras.
        </Text>
      ) : (
        <View style={styles.variationValues}>
          <View style={styles.variationPart}>
            <Text style={[styles.variationValue, tone]} numberOfLines={1} adjustsFontSizeToFit>
              {formatRatio(ratio)}
            </Text>
            <Text style={styles.variationCaption}>em porcentagem</Text>
          </View>
          <View style={styles.variationDivider} />
          <View style={styles.variationPart}>
            <Text style={[styles.variationValue, tone]} numberOfLines={1} adjustsFontSizeToFit>
              {diffText(diffCents)}
            </Text>
            <Text style={styles.variationCaption}>em reais</Text>
          </View>
        </View>
      )}
    </View>
  );
}

function PriceRow({ point }: { point: PricePoint }) {
  const diff = point.diffCents;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={() => router.push(`/purchase/${point.purchase_id}`)}>
      <View style={styles.rowText}>
        {point.purchase_name && (
          <Text style={styles.rowName} numberOfLines={1}>
            {point.purchase_name}
          </Text>
        )}
        <Text style={styles.rowDate}>{formatDate(point.purchased_at)}</Text>
        <Text style={styles.rowPlace} numberOfLines={1}>
          {placeLabel(point.place)}
        </Text>
        <Text style={styles.rowPlace} numberOfLines={1}>
          {categoryLabel(point.category)}
        </Text>
      </View>
      {/* Left blank when bought with no quantity. */}
      <Text style={styles.rowUnits} numberOfLines={1}>
        {point.by_weight ? '' : `${point.quantity} un.`}
      </Text>
      <View style={styles.rowPrices}>
        <Text style={styles.rowPrice}>{formatCents(point.price_cents)}</Text>
        {diff !== null && (
          <Text style={[styles.diff, diff > 0 ? styles.up : diff < 0 ? styles.down : null]}>
            {diff > 0 ? '▲ +' : diff < 0 ? '▼ ' : '= '}
            {diff === 0 ? 'igual' : formatCents(diff)}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { gap: 6, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  field: { height: 48, paddingHorizontal: 14 },
  fieldInput: { fontSize: 16 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingBottom: 32 },
  emptyList: { flexGrow: 1 },
  header: { gap: 14, paddingTop: 6, paddingBottom: 6 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  chart: { paddingVertical: 12 },
  listTitle: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  pressed: { opacity: 0.7, borderRadius: radius.md },
  // Four columns: the purchase takes two, then the units and the price. The widths do not depend
  // on the text, so the units line up from row to row.
  rowText: { flex: 1.8, gap: 2 },
  rowName: { fontSize: 14, color: colors.textSecondary },
  rowDate: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowPlace: { fontSize: 14, color: colors.textSecondary },
  rowUnits: {
    flex: 0.8,
    textAlign: 'center',
    fontSize: 14,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  rowPrices: { flex: 1.3, alignItems: 'flex-end', gap: 2 },
  rowPrice: { fontSize: 17, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  diff: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  up: { color: colors.danger },
  down: { color: colors.primary },
  variation: {
    flexBasis: '100%',
    gap: 8,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  variationLabel: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  variationValues: { flexDirection: 'row', alignItems: 'center' },
  variationPart: { flex: 1, alignItems: 'center', gap: 2 },
  variationValue: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  variationCaption: { fontSize: 13, color: colors.textSecondary },
  variationDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.border },
  variationHint: { fontSize: 13, color: colors.textSecondary },
});
