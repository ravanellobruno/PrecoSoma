import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { RangeField } from '@/components/history-filters';
import { Loader } from '@/components/loader';
import { StatRow, StatSection, StatTile, StatTiles } from '@/components/stat-blocks';
import {
  listFinishedPurchases,
  listPurchasedItems,
  type PurchasedItem,
  type PurchaseSummary,
} from '@/db';
import { formatCents, formatDateTime, placeLabel, pluralize } from '@/lib/format';
import { computeStats, formatRatio } from '@/lib/stats';
import { useResetOnLeave } from '@/lib/reset-on-leave';
import { useScrollToTopOnFocus } from '@/lib/use-scroll-to-top-on-focus';
import { colors } from '@/theme';

function openPurchase(purchase: PurchaseSummary) {
  router.push(`/purchase/${purchase.id}`);
}

function openPrices(product: string) {
  router.navigate({ pathname: '/prices', params: { product, from: 'stats' } });
}

export default function StatsScreen() {
  const db = useSQLiteContext();
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTopOnFocus(scrollRef);
  const [data, setData] = useState<{ purchases: PurchaseSummary[]; items: PurchasedItem[] } | null>(
    null,
  );
  // Start of the first and last days; null leaves that end open.
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);

  useResetOnLeave(
    useCallback(() => {
      setFrom(null);
      setTo(null);
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      Promise.all([listFinishedPurchases(db), listPurchasedItems(db)]).then(
        ([purchases, items]) => setData({ purchases, items }),
      );
    }, [db]),
  );

  const stats = useMemo(
    () => (data === null ? null : computeStats(data.purchases, data.items, from, to)),
    [data, from, to],
  );

  if (data === null) return <Loader style={styles.screen} />;

  return (
    <ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.range}>
        <RangeField label="De" value={from} onChange={setFrom} maximumDate={to} />
        <RangeField label="Até" value={to} onChange={setTo} minimumDate={from} />
      </View>

      {stats === null ? (
        <View style={styles.empty}>
          <EmptyState
            title={data.purchases.length === 0 ? 'Nenhuma compra finalizada' : 'Nenhuma compra no período'}
            hint={
              data.purchases.length === 0
                ? 'As estatísticas aparecem aqui depois que você finalizar uma compra.'
                : 'Ajuste as datas ou limpe-as para ver todas as compras.'
            }
          />
        </View>
      ) : (
        <>
          <StatTiles>
            <StatTile label="Total gasto" value={formatCents(stats.totalCents)} />
            <StatTile label="Compras" value={String(stats.count)} />
          </StatTiles>

          <StatSection title="Compras">
            <StatRow
              first
              label="Maior total"
              title={stats.mostExpensive.name ?? formatDateTime(stats.mostExpensive.purchased_at)}
              detail={placeLabel(stats.mostExpensive.place)}
              value={formatCents(stats.mostExpensive.total_cents)}
              onPress={() => openPurchase(stats.mostExpensive)}
            />
            <StatRow
              label="Menor total"
              title={stats.cheapest.name ?? formatDateTime(stats.cheapest.purchased_at)}
              detail={placeLabel(stats.cheapest.place)}
              value={formatCents(stats.cheapest.total_cents)}
              onPress={() => openPurchase(stats.cheapest)}
            />
            <StatRow
              label="Com mais itens"
              title={stats.mostItems.name ?? formatDateTime(stats.mostItems.purchased_at)}
              detail={pluralize(stats.mostItems.item_count, 'item', 'itens')}
              value={formatCents(stats.mostItems.total_cents)}
              onPress={() => openPurchase(stats.mostItems)}
            />
          </StatSection>

          {stats.topByUnits.length > 0 && (
            <StatSection title="Produtos mais comprados">
              {stats.topByUnits.map((p, i) => (
                <StatRow
                  key={p.name}
                  first={i === 0}
                  label={`${i + 1}º`}
                  title={p.name}
                  detail={formatCents(p.spentCents)}
                  value={pluralize(p.units, 'un.', 'un.')}
                  onPress={() => openPrices(p.name)}
                />
              ))}
            </StatSection>
          )}

          {stats.topBySpent.length > 0 && (
            <StatSection title="Produtos com maior gasto">
              {stats.topBySpent.map((p, i) => (
                <StatRow
                  key={p.name}
                  first={i === 0}
                  label={`${i + 1}º`}
                  title={p.name}
                  detail={pluralize(p.units, 'unidade', 'unidades')}
                  value={formatCents(p.spentCents)}
                  onPress={() => openPrices(p.name)}
                />
              ))}
            </StatSection>
          )}

          {(stats.biggestRise || stats.biggestDrop) && (
            <StatSection title="Preços">
              {[stats.biggestRise, stats.biggestDrop].map((change, i) =>
                change === null ? null : (
                  <StatRow
                    key={i === 0 ? 'rise' : 'drop'}
                    first={i === 0 || stats.biggestRise === null}
                    label={i === 0 ? 'Maior alta' : 'Maior queda'}
                    title={change.name}
                    detail={`${formatCents(change.fromCents)} → ${formatCents(change.toCents)}`}
                    value={formatRatio(change.ratio)}
                    valueTone={i === 0 ? 'up' : 'down'}
                    valueDetail={`${i === 0 ? '+' : ''}${formatCents(change.toCents - change.fromCents)}`}
                    onPress={() => openPrices(change.name)}
                  />
                ),
              )}
            </StatSection>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 18, padding: 16, paddingTop: 4, paddingBottom: 32 },
  range: { flexDirection: 'row', gap: 10 },
  empty: { minHeight: 360 },
});
