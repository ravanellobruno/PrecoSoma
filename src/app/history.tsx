import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { EmptyState } from '@/components/empty-state';
import { deletePurchases, listFinishedPurchases, type PurchaseSummary } from '@/db';
import { formatCents, formatDateTime, maskDate, pluralize } from '@/lib/format';
import { viewPurchases, type SortKey, type SortRule } from '@/lib/history-list';
import { colors, radius } from '@/theme';

export default function HistoryScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [purchases, setPurchases] = useState<PurchaseSummary[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [placeFilter, setPlaceFilter] = useState('');
  // Both orders can be on at once; the one turned on first has priority.
  const [sorts, setSorts] = useState<SortRule[]>([]);

  const load = useCallback(async () => {
    const list = await listFinishedPurchases(db);
    setPurchases(list);
    // Drop selections of purchases that no longer exist (e.g. deleted from their own screen).
    setSelectedIds((ids) => ids.filter((id) => list.some((p) => p.id === id)));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const visible = useMemo(
    () => viewPurchases(purchases, { from, to, place: placeFilter, sorts }),
    [purchases, from, to, placeFilter, sorts],
  );
  const filtering = from !== '' || to !== '' || placeFilter !== '';

  // Each press moves a button on: first order, then the opposite order, then off.
  // Dates start from the newest, places from A to Z.
  function sortBy(key: SortKey) {
    const firstAscending = key === 'place';
    setSorts((current) => {
      const rule = current.find((r) => r.key === key);
      if (!rule) return [...current, { key, ascending: firstAscending }];
      if (rule.ascending === firstAscending) {
        return current.map((r) => (r.key === key ? { key, ascending: !firstAscending } : r));
      }
      return current.filter((r) => r.key !== key);
    });
  }

  // Purchases hidden by the filter are never selected, so they can't be deleted by accident.
  const selected = useMemo(
    () => selectedIds.filter((id) => visible.some((p) => p.id === id)),
    [selectedIds, visible],
  );
  const allSelected = visible.length > 0 && selected.length === visible.length;

  function toggle(id: number) {
    setSelectedIds(selected.includes(id) ? selected.filter((i) => i !== id) : [...selected, id]);
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : visible.map((p) => p.id));
  }

  function handleDeleteSelected() {
    const count = pluralize(selected.length, 'compra', 'compras');
    Alert.alert(`Excluir ${count}?`, 'Esta ação não pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await deletePurchases(db, selected);
          setSelectedIds([]);
          await load();
        },
      },
    ]);
  }

  return (
    <View style={styles.screen}>
      {purchases.length > 0 && (
        <>
          <View style={styles.filterBar}>
            <DateField label="De" value={from} onChange={setFrom} />
            <DateField label="Até" value={to} onChange={setTo} />
          </View>
          <View style={styles.filterBar}>
            <TextInput
              accessibilityLabel="Filtrar por local da compra"
              style={[styles.dateInput, styles.placeFilter]}
              value={placeFilter}
              onChangeText={setPlaceFilter}
              placeholder="Filtrar por local"
              placeholderTextColor={colors.textSecondary}
              returnKeyType="done"
            />
            {filtering && (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  setFrom('');
                  setTo('');
                  setPlaceFilter('');
                }}>
                <Text style={styles.clearFilter}>Limpar</Text>
              </Pressable>
            )}
          </View>
          <View style={styles.filterBar}>
            <Text style={styles.dateLabel}>Ordenar por</Text>
            <SortChip label="Data" sortKey="date" sorts={sorts} onPress={sortBy} />
            <SortChip label="Local" sortKey="place" sorts={sorts} onPress={sortBy} />
          </View>
        </>
      )}

      {visible.length > 0 && (
        <View style={styles.selectBar}>
          <Checkbox
            label="Selecionar todas as compras"
            checked={allSelected ? true : selected.length > 0 ? 'mixed' : false}
            onPress={toggleAll}
          />
          <Pressable accessibilityRole="button" onPress={toggleAll} style={styles.selectLabel}>
            <Text style={styles.selectText}>Selecionar todos</Text>
          </Pressable>
          {selected.length > 0 && (
            <Text style={styles.selectCount}>
              {pluralize(selected.length, 'selecionada', 'selecionadas')}
            </Text>
          )}
        </View>
      )}

      <FlatList
        contentContainerStyle={visible.length === 0 ? styles.emptyList : styles.list}
        data={visible}
        keyExtractor={(p) => String(p.id)}
        ListEmptyComponent={
          purchases.length === 0 ? (
            <EmptyState
              title="Nenhuma compra finalizada"
              hint="As compras finalizadas aparecem aqui com a data."
            />
          ) : (
            <EmptyState
              title="Nenhuma compra no período"
              hint="Ajuste os filtros ou toque em Limpar para ver todas."
            />
          )
        }
        renderItem={({ item }) => {
          const checked = selected.includes(item.id);
          return (
            <View style={[styles.card, checked && styles.cardChecked]}>
              <Checkbox
                label={`Selecionar compra de ${formatDateTime(item.purchased_at)}`}
                checked={checked}
                onPress={() => toggle(item.id)}
              />
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
                onPress={() => router.push(`/purchase/${item.id}`)}>
                <View style={styles.cardInfo}>
                  <Text style={styles.date}>{formatDateTime(item.purchased_at)}</Text>
                  {item.place && (
                    <Text style={styles.place} numberOfLines={1}>
                      {item.place}
                    </Text>
                  )}
                  <Text style={styles.meta}>{pluralize(item.item_count, 'item', 'itens')}</Text>
                </View>
                <Text style={styles.total}>{formatCents(item.total_cents)}</Text>
              </Pressable>
            </View>
          );
        }}
      />

      {selected.length > 0 && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button
            label={`Excluir ${pluralize(selected.length, 'compra', 'compras')}`}
            variant="danger"
            onPress={handleDeleteSelected}
          />
        </View>
      )}
    </View>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.dateField}>
      <Text style={styles.dateLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={`Data ${label === 'De' ? 'inicial' : 'final'}`}
        style={styles.dateInput}
        value={value}
        onChangeText={(text) => onChange(maskDate(text))}
        placeholder="dd/mm/aaaa"
        placeholderTextColor={colors.textSecondary}
        keyboardType="number-pad"
        maxLength={10}
      />
    </View>
  );
}

function SortChip({
  label,
  sortKey,
  sorts,
  onPress,
}: {
  label: string;
  sortKey: SortKey;
  sorts: SortRule[];
  onPress: (key: SortKey) => void;
}) {
  const index = sorts.findIndex((r) => r.key === sortKey);
  const active = index >= 0;
  // The priority number only matters when both orders are on.
  const priority = sorts.length > 1 ? `${index + 1}º ` : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`Ordenar por ${label.toLowerCase()}`}
      style={[styles.chip, active && styles.chipActive]}
      onPress={() => onPress(sortKey)}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>
        {active ? `${priority}${label} ${sorts[index].ascending ? '↑' : '↓'}` : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  dateField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateLabel: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  dateInput: {
    flex: 1,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontSize: 15,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  placeFilter: { flex: 1 },
  chip: {
    paddingHorizontal: 14,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipText: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  chipTextActive: { fontWeight: '600', color: colors.primary },
  clearFilter: { fontSize: 14, fontWeight: '600', color: colors.primary },
  selectBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 32,
    paddingTop: 12,
    paddingBottom: 4,
  },
  selectLabel: { flex: 1 },
  selectText: { fontSize: 16, fontWeight: '500', color: colors.text },
  selectCount: { fontSize: 14, color: colors.textSecondary },
  list: { padding: 16, gap: 10 },
  emptyList: { flexGrow: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    gap: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardChecked: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  cardBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  pressed: { opacity: 0.7 },
  cardInfo: { flex: 1, gap: 2 },
  date: { fontSize: 16, fontWeight: '600', color: colors.text },
  place: { fontSize: 14, fontWeight: '500', color: colors.text },
  meta: { fontSize: 14, color: colors.textSecondary },
  total: { fontSize: 18, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
