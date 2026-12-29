import { router, useFocusEffect } from 'expo-router';
import { Drawer } from 'expo-router/drawer';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { EmptyState } from '@/components/empty-state';
import { HeaderLink } from '@/components/header-link';
import { Loader } from '@/components/loader';
import {
  countFilters,
  FiltersButton,
  HistoryFiltersModal,
  NO_FILTERS,
  type Filters,
} from '@/components/history-filters';
import { alertImportFailed, ImportButton } from '@/components/import-button';
import { Pagination } from '@/components/pagination';
import { Select } from '@/components/select';
import {
  addFinishedPurchase,
  deletePurchases,
  listFinishedPurchases,
  type PurchaseSummary,
} from '@/db';
import { categoryLabel, formatCents, formatDateTime, placeLabel, pluralize } from '@/lib/format';
import {
  paginate,
  SORT_OPTIONS,
  viewPurchases,
  type PageSize,
  type SortOrder,
} from '@/lib/history-list';
import { describeImport, type PurchaseImport } from '@/lib/import-purchase';
import { useResetOnLeave } from '@/lib/reset-on-leave';
import { useScrollToTopOnFocus } from '@/lib/use-scroll-to-top-on-focus';
import { colors, radius } from '@/theme';

export default function HistoryScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [purchases, setPurchases] = useState<PurchaseSummary[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<SortOrder>('newest');
  const [pageSize, setPageSize] = useState<PageSize>('all');
  const [page, setPage] = useState(1);
  const listRef = useRef<FlatList<PurchaseSummary>>(null);
  useScrollToTopOnFocus(listRef);
  // False until the list has loaded for the first time: until then only the loader shows.
  const [loaded, setLoaded] = useState(false);

  useResetOnLeave(
    useCallback(() => {
      setFilters(NO_FILTERS);
      setSort('newest');
      setPageSize('all');
      setPage(1);
      setSelectedIds([]);
    }, []),
  );

  const load = useCallback(async () => {
    const list = await listFinishedPurchases(db);
    setPurchases(list);
    setLoaded(true);
    // Drop selections of purchases that no longer exist (e.g. deleted from their own screen).
    setSelectedIds((ids) => ids.filter((id) => list.some((p) => p.id === id)));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const visible = useMemo(
    () => viewPurchases(purchases, { ...filters, sort }),
    [purchases, filters, sort],
  );

  const current = useMemo(() => paginate(visible, pageSize, page), [visible, pageSize, page]);
  const pageItems = current.items;

  // Only purchases on screen can be selected, so nothing is deleted by accident: those hidden by
  // the filter or on another page are left out.
  const selected = useMemo(
    () => selectedIds.filter((id) => pageItems.some((p) => p.id === id)),
    [selectedIds, pageItems],
  );
  const allSelected = pageItems.length > 0 && selected.length === pageItems.length;

  // A new filter, order or page size starts over from the first page.
  function changeFilters(next: Filters) {
    setFilters(next);
    setPage(1);
  }

  function changeSort(next: SortOrder) {
    setSort(next);
    setPage(1);
  }

  function changePageSize(next: PageSize) {
    setPageSize(next);
    setPage(1);
    setSelectedIds([]);
  }

  function goToPage(next: number) {
    setPage(next);
    setSelectedIds([]);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }

  function toggle(id: number) {
    setSelectedIds(selected.includes(id) ? selected.filter((i) => i !== id) : [...selected, id]);
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : pageItems.map((p) => p.id));
  }

  /** Asks to confirm, then deletes: the checked purchases, or one from its own trash button. */
  function handleDelete(ids: number[]) {
    const one = ids.length === 1 ? purchases.find((p) => p.id === ids[0]) : undefined;
    const title = one
      ? `Excluir compra de ${formatDateTime(one.purchased_at)}?`
      : `Excluir ${pluralize(ids.length, 'compra', 'compras')}?`;
    Alert.alert(title, 'Esta ação não pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await deletePurchases(db, ids);
          // Deleting one by its trash button keeps the others checked.
          setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
          await load();
        },
      },
    ]);
  }

  /** Once confirmed, adds the purchase read from a file to the list, which stays on screen. */
  function confirmImport(purchase: PurchaseImport) {
    Alert.alert('Importar compra?', describeImport(purchase), [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Importar',
        onPress: async () => {
          try {
            await addFinishedPurchase(db, purchase);
          } catch (error) {
            alertImportFailed(error);
            return;
          }
          await load();
          Alert.alert('Compra importada com sucesso');
        },
      },
    ]);
  }

  return (
    <View style={styles.screen}>
      <Drawer.Screen
        options={{
          headerRight: () => (
            <View style={styles.headerActions}>
              <ImportButton onPick={confirmImport} />
              <HeaderLink label="Nova compra" href="/" />
            </View>
          ),
        }}
      />
      {purchases.length > 0 && (
        <View style={styles.filterBar}>
          <FiltersButton filters={filters} onPress={() => setFiltersOpen(true)} />
          {countFilters(filters) > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar filtros"
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}
              onPress={() => changeFilters(NO_FILTERS)}>
              <Text style={styles.clearFilters}>Limpar filtros</Text>
            </Pressable>
          )}
        </View>
      )}
      {purchases.length > 0 && (
        <>
          <View style={styles.listBar}>
            <View style={styles.selectAll}>
              {visible.length > 0 && (
                <>
                  <Checkbox
                    label="Selecionar todas as compras"
                    size="small"
                    checked={allSelected ? true : selected.length > 0 ? 'mixed' : false}
                    onPress={toggleAll}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={toggleAll}
                    style={styles.selectLabel}>
                    <Text style={styles.selectText} numberOfLines={1}>
                      Selecionar todos
                      {selected.length > 0 && (
                        <Text style={styles.selectCount}> ({selected.length})</Text>
                      )}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
            <Select
              label="Ordenar por"
              value={sort}
              options={SORT_OPTIONS}
              onChange={changeSort}
              style={styles.sortSelect}
            />
          </View>
        </>
      )}

      <FlatList
        ref={listRef}
        contentContainerStyle={visible.length === 0 ? styles.emptyList : styles.list}
        data={pageItems}
        keyExtractor={(p) => String(p.id)}
        ListEmptyComponent={
          !loaded ? (
            <Loader />
          ) : purchases.length === 0 ? (
            <EmptyState
              title="Nenhuma compra finalizada"
              hint="As compras finalizadas aparecem aqui com a data. Toque em Importar para trazer uma exportada em PDF ou Excel."
            />
          ) : (
            <EmptyState
              title="Nenhuma compra no período"
              hint="Ajuste os filtros ou toque em Limpar filtros para ver todas."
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
                  {item.name && (
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                  )}
                  <Text style={styles.date}>{formatDateTime(item.purchased_at)}</Text>
                  <Text style={[styles.place, !item.place && styles.noPlace]} numberOfLines={1}>
                    {placeLabel(item.place)}
                  </Text>
                  <Text style={[styles.place, !item.category && styles.noPlace]} numberOfLines={1}>
                    {categoryLabel(item.category)}
                  </Text>
                  <Text style={styles.meta}>{pluralize(item.item_count, 'item', 'itens')}</Text>
                </View>
                <Text style={styles.total}>{formatCents(item.total_cents)}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Excluir compra de ${formatDateTime(item.purchased_at)}`}
                hitSlop={8}
                style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
                onPress={() => handleDelete([item.id])}>
                <SymbolView
                  name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                  tintColor={colors.danger}
                  size={18}
                />
              </Pressable>
            </View>
          );
        }}
      />

      {(visible.length > 0 || selected.length > 0) && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {visible.length > 0 && (
            <Pagination
              pageSizeLabel="Compras por página"
              pageSize={pageSize}
              onChangePageSize={changePageSize}
              page={current.page}
              pageCount={current.pageCount}
              onChangePage={goToPage}
            />
          )}
          {selected.length > 0 && (
            <Button
              label={`Excluir ${pluralize(selected.length, 'compra', 'compras')}`}
              variant="danger"
              icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
              onPress={() => handleDelete(selected)}
            />
          )}
        </View>
      )}

      {filtersOpen && (
        <HistoryFiltersModal
          filters={filters}
          onChange={changeFilters}
          resultCount={visible.length}
          onClose={() => setFiltersOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 18, marginRight: 16 },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  clearFilters: { fontSize: 14, fontWeight: '600', color: colors.primary },
  listBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 16,
    paddingTop: 10,
    paddingBottom: 2,
  },
  selectAll: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    // Centers the smaller box over the 20pt ones in the cards below.
    paddingLeft: 34,
    // Nudged down without making the row taller.
    top: 2,
  },
  selectLabel: { flex: 1 },
  selectText: { fontSize: 14, fontWeight: '500', color: colors.text },
  selectCount: { color: colors.textSecondary },
  sortSelect: { width: 156 },
  list: { padding: 16, gap: 8 },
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
  cardBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 10,
  },
  deleteButton: {
    width: 40,
    height: 40,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  cardInfo: { flex: 1, gap: 1 },
  name: { fontSize: 14, fontWeight: '500', color: colors.text },
  date: { fontSize: 15, fontWeight: '600', color: colors.text },
  // The place and the category.
  place: { fontSize: 14, fontWeight: '500', color: colors.text },
  noPlace: { fontWeight: '400', color: colors.textSecondary },
  meta: { fontSize: 14, color: colors.textSecondary },
  total: { fontSize: 18, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  // Pinned below the list and drawn above it, so the cards scroll underneath.
  footer: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    zIndex: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: -2 },
  },
});
