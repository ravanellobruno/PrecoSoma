import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { AddItemForm } from '@/components/add-item-form';
import { Button } from '@/components/button';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { EditItemModal } from '@/components/edit-item-modal';
import { EmptyState } from '@/components/empty-state';
import { Loader } from '@/components/loader';
import { ItemRow } from '@/components/item-row';
import { PurchaseDateFields, PurchaseNamePlaceFields } from '@/components/purchase-fields';
import { TotalCard } from '@/components/total-card';
import {
  addItem,
  clearItems,
  deleteItem,
  ensureCurrentPurchaseId,
  finishPurchase,
  getCurrentPurchase,
  getSpendingLimit,
  listItems,
  totalCents,
  updateItem,
  updatePurchase,
  type Item,
  type Purchase,
} from '@/db';
import { formatCents, pluralize } from '@/lib/format';
import { colors } from '@/theme';

export default function CurrentPurchaseScreen() {
  const db = useSQLiteContext();
  // The keyboard is measured from the top of the screen, the layout from below the header.
  const headerHeight = useHeaderHeight();
  // Set by the camera screen to hand over to typing ("Digitar preço"); changes on every use.
  const { focusPrice } = useLocalSearchParams<{ focusPrice?: string }>();

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  // False until the list has loaded for the first time: until then only the loader shows.
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  // Changes whenever the fields must show another purchase; starting one by typing must not.
  const [fieldsKey, setFieldsKey] = useState(0);
  // Saves of the date/place run one after the other, so the last text typed is the one stored.
  const saveQueue = useRef(Promise.resolve());

  // The total last shown, and of which purchase, to notice when it goes over the spending limit.
  const lastTotal = useRef<{ purchaseId: number | null; cents: number } | null>(null);

  // `reloadFields` makes the date/place fields start over from the stored purchase.
  const refresh = useCallback(async (reloadFields = false) => {
    const current = await getCurrentPurchase(db);
    const list = current === null ? [] : await listItems(db, current.id);
    setPurchase(current);
    setItems(list);
    setLoaded(true);
    if (reloadFields) setFieldsKey((key) => key + 1);

    // Warns once, when the total goes from below the limit to it or above (by adding or editing
    // items, here or on the camera screen); buying goes on either way.
    const previous = lastTotal.current;
    const next = { purchaseId: current?.id ?? null, cents: totalCents(list) };
    lastTotal.current = next;
    // A purchase started just now (by its first item) comes from R$ 0,00; another one (the last
    // was finished) is not compared.
    const before =
      previous === null
        ? null
        : previous.purchaseId === next.purchaseId
          ? previous.cents
          : previous.purchaseId === null
            ? 0
            : null;
    if (before === null) return;
    const limit = await getSpendingLimit(db);
    if (limit.alert && limit.cents > 0 && before < limit.cents && next.cents >= limit.cents) {
      Alert.alert(
        'Limite de gastos atingido',
        `A compra chegou a ${formatCents(next.cents)}. O limite é de ${formatCents(limit.cents)}.`,
        [
          { text: 'Aumentar saldo', onPress: () => router.navigate('/limit?from=purchase') },
          { text: 'OK', style: 'cancel' },
        ],
      );
    }
  }, [db]);

  // Reload whenever the screen is shown (e.g. after returning from the history).
  useFocusEffect(
    useCallback(() => {
      refresh(true);
    }, [refresh]),
  );

  const total = totalCents(items);
  const purchaseId = purchase?.id ?? null;

  // The purchase only exists once something is saved to it, so the first edit starts it.
  function handleChangePurchase(changes: {
    purchasedAt?: number;
    place?: string | null;
    name?: string | null;
  }) {
    saveQueue.current = saveQueue.current.then(async () => {
      await updatePurchase(db, await ensureCurrentPurchaseId(db), changes);
      await refresh();
    });
  }

  async function handleSave(changes: {
    description: string | null;
    priceCents: number;
    quantity: number;
  }) {
    if (!editing) return;
    await updateItem(db, editing.id, changes);
    setEditing(null);
    await refresh();
  }

  function handleDelete(item: Item) {
    Alert.alert('Remover item?', item.description ?? undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          await deleteItem(db, item.id);
          await refresh();
        },
      },
    ]);
  }

  function handleClear() {
    if (purchaseId === null) return;
    const count = pluralize(items.length, 'item será removido', 'itens serão removidos');
    Alert.alert('Limpar itens?', `${count} da compra.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Limpar',
        style: 'destructive',
        onPress: async () => {
          await clearItems(db, purchaseId);
          await refresh();
        },
      },
    ]);
  }

  function handleFinish() {
    if (purchaseId === null) return;
    Alert.alert('Finalizar compra?', `Total de ${formatCents(total)} será salvo no histórico.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Finalizar',
        onPress: async () => {
          await saveQueue.current;
          await finishPurchase(db, purchaseId);
          await refresh(true);
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={styles.screen}>
      <View style={styles.content}>
        {/* Taps around the fields close the keyboard; the list does that on its own (and a
            wrapper around it would take its scroll gesture). */}
        <DismissKeyboard>
          <TotalCard
            totalCents={total}
            itemCount={items.length}
            onClear={handleClear}
            action={
              <Button
                label="Finalizar"
                variant="info"
                disabled={items.length === 0}
                onPress={handleFinish}
                style={styles.finishButton}
              />
            }
          />

          <PurchaseNamePlaceFields
            key={`name-place-${fieldsKey}`}
            name={purchase?.name ?? null}
            place={purchase?.place ?? null}
            onChangeName={(name) => handleChangePurchase({ name })}
            onChangePlace={(place) => handleChangePurchase({ place })}
          />

          <PurchaseDateFields
            key={`date-${fieldsKey}`}
            purchasedAt={purchase?.purchased_at ?? null}
            onChangeDate={(purchasedAt) => handleChangePurchase({ purchasedAt })}
          />
        </DismissKeyboard>

        <FlatList
          style={styles.list}
          contentContainerStyle={items.length === 0 ? styles.emptyList : styles.listContent}
          data={items}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            !loaded ? (
              <Loader />
            ) : (
              <EmptyState
                title="Nenhum produto ainda"
                hint={
                  Platform.OS !== 'web'
                    ? 'Leia o preço pela câmera ou digite abaixo e toque em Adicionar.'
                    : 'Informe o preço abaixo e toque em Adicionar.'
                }
              />
            )
          }
          renderItem={({ item }) => (
            <ItemRow
              item={item}
              onEdit={() => setEditing(item)}
              onDelete={() => handleDelete(item)}
            />
          )}
        />

        <AddItemForm
          focusPrice={focusPrice}
          onAdd={async (item) => {
            await addItem(db, item);
            await refresh();
          }}
        />

        {editing && (
          <EditItemModal item={editing} onSave={handleSave} onClose={() => setEditing(null)} />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 4, backgroundColor: colors.background },
  // Inside the keyboard padding: the form's suggestions float over this view, not over that.
  content: { flex: 1 },

  finishButton: { minHeight: 36, paddingHorizontal: 14 },

  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingVertical: 4 },
  emptyList: { flexGrow: 1 },
});
