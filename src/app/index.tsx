import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddItemForm } from '@/components/add-item-form';
import { Button } from '@/components/button';
import { EditItemModal } from '@/components/edit-item-modal';
import { EmptyState } from '@/components/empty-state';
import { ItemRow } from '@/components/item-row';
import { PurchaseFields } from '@/components/purchase-fields';
import { TotalCard } from '@/components/total-card';
import {
  addItem,
  clearItems,
  deleteItem,
  ensureCurrentPurchaseId,
  finishPurchase,
  getCurrentPurchase,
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
  const insets = useSafeAreaInsets();
  // Set by the camera screen to hand over to typing ("Digitar preço"); changes on every use.
  const { focusPrice } = useLocalSearchParams<{ focusPrice?: string }>();

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [editing, setEditing] = useState<Item | null>(null);
  // Changes whenever the fields must show another purchase; starting one by typing must not.
  const [fieldsKey, setFieldsKey] = useState(0);
  // Saves of the date/place run one after the other, so the last text typed is the one stored.
  const saveQueue = useRef(Promise.resolve());

  // `reloadFields` makes the date/place fields start over from the stored purchase.
  const refresh = useCallback(async (reloadFields = false) => {
    const current = await getCurrentPurchase(db);
    setPurchase(current);
    setItems(current === null ? [] : await listItems(db, current.id));
    if (reloadFields) setFieldsKey((key) => key + 1);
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
  function handleChangePurchase(changes: { purchasedAt?: number; place?: string | null }) {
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
      style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Text style={styles.appName}>PreçoSoma</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/history')}>
          <Text style={styles.link}>Histórico</Text>
        </Pressable>
      </View>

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

      <PurchaseFields
        key={fieldsKey}
        purchasedAt={purchase?.purchased_at ?? null}
        place={purchase?.place ?? null}
        onChangeDate={(purchasedAt) => handleChangePurchase({ purchasedAt })}
        onChangePlace={(place) => handleChangePurchase({ place })}
      />

      <FlatList
        style={styles.list}
        contentContainerStyle={items.length === 0 ? styles.emptyList : styles.listContent}
        data={items}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            title="Nenhum produto ainda"
            hint={
              Platform.OS !== 'web'
                ? 'Leia o preço pela câmera ou digite abaixo e toque em Adicionar.'
                : 'Informe o preço abaixo e toque em Adicionar.'
            }
          />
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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  appName: { fontSize: 22, fontWeight: '700', color: colors.primary },
  link: { fontSize: 16, fontWeight: '600', color: colors.primary },

  finishButton: { minHeight: 36, paddingHorizontal: 14 },

  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingVertical: 4 },
  emptyList: { flexGrow: 1 },
});
