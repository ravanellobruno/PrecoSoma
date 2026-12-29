import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Drawer } from 'expo-router/drawer';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { AddItemForm } from '@/components/add-item-form';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { EditItemModal } from '@/components/edit-item-modal';
import { EmptyState } from '@/components/empty-state';
import { HeaderLink } from '@/components/header-link';
import { alertImportFailed, ImportButton } from '@/components/import-button';
import { Loader } from '@/components/loader';
import { ItemRow } from '@/components/item-row';
import { PurchaseDateFields, PurchaseNamePlaceFields } from '@/components/purchase-fields';
import { TotalCard } from '@/components/total-card';
import {
  addItem,
  clearItems,
  copyToCurrentPurchase,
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
  type NewItemFields,
  type Purchase,
} from '@/db';
import { formatCents, pluralize } from '@/lib/format';
import { describeImportItems, type PurchaseImport } from '@/lib/import-purchase';
import { useScrollToTopOnFocus } from '@/lib/use-scroll-to-top-on-focus';
import { colors } from '@/theme';

export default function CurrentPurchaseScreen() {
  const db = useSQLiteContext();
  // The keyboard is measured from the top of the screen, the layout from below the header.
  const headerHeight = useHeaderHeight();
  // Set by the camera screen to hand over to typing ("Digitar preço"); changes on every use.
  const { focusPrice } = useLocalSearchParams<{ focusPrice?: string }>();

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const listRef = useRef<FlatList<Item>>(null);
  useScrollToTopOnFocus(listRef);
  // False until the list has loaded for the first time: until then only the loader shows.
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  // Changes whenever the fields must show another purchase; starting one by typing must not.
  const [fieldsKey, setFieldsKey] = useState(0);
  // True while the camera screen is over this one: coming back from it is not a new visit.
  const cameraOpen = useRef(false);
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
        `A compra ${next.cents > limit.cents ? 'passou do' : 'chegou ao'} limite de ${formatCents(limit.cents)}.`,
        [
          { text: 'Alterar limite', onPress: () => router.navigate('/limit?from=purchase') },
          { text: 'OK', style: 'cancel' },
        ],
      );
    }
  }, [db]);

  // Reload whenever the screen is shown (e.g. after returning from the history). Each visit, and
  // each start of the app, moves the purchase in progress to the current date and time.
  useFocusEffect(
    useCallback(() => {
      const newVisit = !cameraOpen.current;
      cameraOpen.current = false;
      saveQueue.current = saveQueue.current.then(async () => {
        if (newVisit) {
          const current = await getCurrentPurchase(db);
          // With no purchase yet, the fields show the current time on their own.
          if (current) await updatePurchase(db, current.id, { purchasedAt: Date.now() });
        }
        await refresh(true);
      });
    }, [db, refresh]),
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

  async function handleSave(changes: NewItemFields) {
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

  /**
   * Once confirmed, brings the purchase read from a file here, to go on with and finish later. As
   * when duplicating, the date stays the one of this purchase.
   */
  function confirmImport(imported: PurchaseImport) {
    const copy = async (mode: 'replace' | 'append') => {
      try {
        await saveQueue.current;
        await copyToCurrentPurchase(
          db,
          {
            name: imported.name,
            place: imported.place,
            // Newest first, as the items are listed; the file has them in the order added.
            items: [...imported.items].reverse().map((item) => ({
              description: item.description,
              price_cents: item.priceCents,
              quantity: item.quantity,
              by_weight: item.byWeight ? 1 : 0,
            })),
          },
          mode,
        );
        await refresh(true);
      } catch (error) {
        alertImportFailed(error);
      }
    };
    const summary = describeImportItems(imported);

    if (items.length === 0) {
      Alert.alert('Importar para a Nova compra?', summary, [
        { text: 'Cancelar', style: 'cancel' },
        // With no items, only a name or place may be filled in already: those are kept.
        { text: 'Importar', onPress: () => copy('append') },
      ]);
      return;
    }
    Alert.alert(
      'Importar para a Nova compra?',
      `${summary}\n\nA Nova compra já tem ${pluralize(items.length, 'item', 'itens')}. Juntar os do arquivo a eles, ou substituir?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Substituir', style: 'destructive', onPress: () => copy('replace') },
        { text: 'Juntar', onPress: () => copy('append') },
      ],
    );
  }

  async function handleFinish() {
    if (purchaseId === null) return;
    await saveQueue.current;
    await finishPurchase(db, purchaseId);
    await refresh(true);
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={styles.screen}>
      <Drawer.Screen
        options={{
          headerRight: () => (
            <View style={styles.headerActions}>
              <ImportButton onPick={confirmImport} />
              <HeaderLink label="Histórico" href="/history" />
            </View>
          ),
        }}
      />
      <View style={styles.content}>
        {/* Taps around the fields close the keyboard; the list does that on its own (and a
            wrapper around it would take its scroll gesture). */}
        <DismissKeyboard>
          <TotalCard
            singleLine
            totalCents={total}
            itemCount={items.length}
            onClear={handleClear}
            action={
              <Button
                label="Finalizar"
                variant="info"
                disabled={items.length === 0}
                onPress={() => setConfirmingFinish(true)}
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
          ref={listRef}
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
          onOpenCamera={() => {
            cameraOpen.current = true;
          }}
          onAdd={async (item) => {
            await addItem(db, item);
            await refresh();
          }}
        />

        {editing && (
          <EditItemModal item={editing} onSave={handleSave} onClose={() => setEditing(null)} />
        )}

        {confirmingFinish && (
          <ConfirmDialog
            title="Finalizar compra?"
            onConfirm={handleFinish}
            onClose={() => setConfirmingFinish(false)}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 4, backgroundColor: colors.background },
  // Inside the keyboard padding: the form's suggestions float over this view, not over that.
  content: { flex: 1 },

  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 18, marginRight: 16 },
  finishButton: { minHeight: 36, paddingHorizontal: 14 },

  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingVertical: 4 },
  emptyList: { flexGrow: 1 },
});
