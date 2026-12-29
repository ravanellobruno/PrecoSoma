import { router, Stack, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ActionMenu } from '@/components/action-menu';
import { AddItemForm, type NewItem } from '@/components/add-item-form';
import { Button } from '@/components/button';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { EditItemModal } from '@/components/edit-item-modal';
import { EmptyState } from '@/components/empty-state';
import { Loader } from '@/components/loader';
import { ItemRow } from '@/components/item-row';
import { PurchaseFields } from '@/components/purchase-fields';
import { TotalCard } from '@/components/total-card';
import {
  copyToCurrentPurchase,
  deletePurchase,
  getCurrentPurchase,
  getPurchase,
  listItems,
  savePurchase,
  totalCents,
  type Item,
  type Purchase,
  type PurchaseChanges,
} from '@/db';
import {
  copyPurchaseText,
  sharePurchase,
  type ExportFormat,
  type PurchaseExport,
} from '@/lib/export-purchase';
import { formatDateTime, pluralize } from '@/lib/format';
import { colors } from '@/theme';

function sameItems(a: Item[], b: Item[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (item, i) =>
        item.id === b[i].id &&
        item.description === b[i].description &&
        item.price_cents === b[i].price_cents &&
        item.quantity === b[i].quantity &&
        item.by_weight === b[i].by_weight,
    )
  );
}

export default function PurchaseDetailScreen() {
  const db = useSQLiteContext();
  // The keyboard is measured from the top of the screen, the layout from below the header.
  const headerHeight = useHeaderHeight();
  const params = useLocalSearchParams<{
    id: string;
    focusPrice?: string;
    scanned?: string;
    scannedAt?: string;
  }>();
  const purchaseId = Number(params.id);

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  // What is stored, and the edited copy shown on screen. Nothing reaches the database before
  // "Atualizar" is confirmed. Items added here get a negative id until they are stored.
  const [savedItems, setSavedItems] = useState<Item[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  // False until the list has loaded for the first time: until then only the loader shows.
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<PurchaseChanges>({});
  const [editing, setEditing] = useState<Item | null>(null);
  const [sharing, setSharing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const loaded = useRef(false);
  const nextTempId = useRef(-1);
  const handledScan = useRef<string>(undefined);

  const load = useCallback(async () => {
    const stored = await listItems(db, purchaseId);
    setPurchase(await getPurchase(db, purchaseId));
    setSavedItems(stored);
    setItems(stored);
    setReady(true);
    setDraft({});
  }, [db, purchaseId]);

  // Only the first time: coming back from the camera must not throw the edits away.
  useFocusEffect(
    useCallback(() => {
      if (loaded.current) return;
      loaded.current = true;
      load();
    }, [load]),
  );

  const addDraftItem = useCallback((item: NewItem) => {
    const added: Item = {
      id: nextTempId.current--,
      description: item.description,
      price_cents: item.priceCents,
      quantity: item.byWeight ? 1 : item.quantity,
      by_weight: item.byWeight ? 1 : 0,
    };
    setItems((current) => [added, ...current]);
  }, []);

  // An item read by the camera comes back as params; each result carries its own stamp.
  const { scanned, scannedAt } = params;
  useEffect(() => {
    if (!scanned || !scannedAt || handledScan.current === scannedAt) return;
    handledScan.current = scannedAt;
    addDraftItem(JSON.parse(scanned) as NewItem);
  }, [scanned, scannedAt, addDraftItem]);

  const changed =
    purchase !== null &&
    ((draft.purchasedAt !== undefined && draft.purchasedAt !== purchase.purchased_at) ||
      (draft.place !== undefined && draft.place !== purchase.place) ||
      (draft.category !== undefined && draft.category !== purchase.category) ||
      (draft.name !== undefined && draft.name !== purchase.name) ||
      !sameItems(items, savedItems));

  const disableDiscardPrompt = usePreventRemove(changed && !leaving, ({ repeat }) => {
    Alert.alert('Descartar alterações?', 'As alterações não atualizadas serão perdidas.', [
      { text: 'Continuar editando', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  async function handleSaveItem(changes: NewItem) {
    if (!editing) return;
    setItems((current) =>
      current.map((item) =>
        item.id === editing.id
          ? {
              ...item,
              description: changes.description,
              price_cents: changes.priceCents,
              quantity: changes.byWeight ? 1 : changes.quantity,
              by_weight: changes.byWeight ? 1 : 0,
            }
          : item,
      ),
    );
    setEditing(null);
  }

  function handleDeleteItem(item: Item) {
    Alert.alert('Remover item?', item.description ?? undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () => setItems((current) => current.filter((i) => i.id !== item.id)),
      },
    ]);
  }

  function handleClear() {
    const count = pluralize(items.length, 'item será removido', 'itens serão removidos');
    Alert.alert('Limpar itens?', `${count} da compra.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Limpar', style: 'destructive', onPress: () => setItems([]) },
    ]);
  }

  function handleUpdate() {
    Alert.alert('Atualizar compra?', 'As alterações feitas nesta compra serão salvas.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Atualizar',
        onPress: async () => {
          await savePurchase(db, purchaseId, { ...draft, items });
          await load();
        },
      },
    ]);
  }

  // Copies what is on screen (edits included) to "Nova compra", which then opens.
  async function handleDuplicate() {
    const source = {
      name: draft.name !== undefined ? draft.name : (purchase?.name ?? null),
      place: draft.place !== undefined ? draft.place : (purchase?.place ?? null),
      category: draft.category !== undefined ? draft.category : (purchase?.category ?? null),
      items,
    };
    const current = await getCurrentPurchase(db);
    const currentCount = current === null ? 0 : (await listItems(db, current.id)).length;
    const copy = async (mode: 'replace' | 'append') => {
      await copyToCurrentPurchase(db, source, mode);
      router.navigate('/');
    };
    const copied = pluralize(items.length, 'item', 'itens');

    if (currentCount === 0) {
      // E.g. "2 itens, o nome e o local vão…", leaving out what the purchase does not have.
      const parts = [
        copied,
        source.name && 'o nome',
        source.place && 'o local',
        source.category && 'a categoria',
      ].filter((part) => typeof part === 'string');
      const what = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : copied;
      const verb = parts.length === 1 && items.length === 1 ? 'vai' : 'vão';
      Alert.alert('Duplicar compra?', `${what} ${verb} para a Nova compra.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Duplicar', onPress: () => copy('replace') },
      ]);
      return;
    }
    Alert.alert(
      'Duplicar compra?',
      `A Nova compra já tem ${pluralize(currentCount, 'item', 'itens')}. Juntar os ${copied} desta compra a eles, ou substituir?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Substituir', style: 'destructive', onPress: () => copy('replace') },
        { text: 'Juntar', onPress: () => copy('append') },
      ],
    );
  }

  /** What is on screen (edits included), like "Duplicar". */
  function exportData(): PurchaseExport | null {
    if (!purchase) return null;
    return {
      name: draft.name !== undefined ? draft.name : purchase.name,
      place: draft.place !== undefined ? draft.place : purchase.place,
      category: draft.category !== undefined ? draft.category : purchase.category,
      purchasedAt: draft.purchasedAt ?? purchase.purchased_at,
      items,
    };
  }

  async function handleShare(format: ExportFormat) {
    const data = exportData();
    if (!data) return;
    try {
      await sharePurchase(data, format);
    } catch {
      Alert.alert('Não foi possível exportar a compra', 'Tente de novo.');
    }
  }

  async function handleCopyText() {
    const data = exportData();
    if (!data) return;
    try {
      await copyPurchaseText(data);
      Alert.alert('Lista copiada', 'Agora é só colar na conversa.');
    } catch {
      Alert.alert('Não foi possível copiar a lista', 'Tente de novo.');
    }
  }

  function handleDelete() {
    Alert.alert('Excluir compra?', 'Esta ação não pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await deletePurchase(db, purchaseId);
          setLeaving(true);
          disableDiscardPrompt();
          router.back();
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
          <Stack.Screen
            options={{
              title: purchase ? formatDateTime(purchase.purchased_at) : 'Compra',
              headerTitleStyle: { color: colors.text, fontSize: 16 },
              headerRight: () => (
                <View style={styles.headerActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Compartilhar compra (texto, PDF ou Excel)"
                    hitSlop={8}
                    onPress={() => setSharing(true)}>
                    <SymbolView
                      name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
                      tintColor={colors.primary}
                      size={22}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Duplicar compra"
                    hitSlop={8}
                    onPress={handleDuplicate}>
                    <Text style={styles.duplicateLink}>Duplicar</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Excluir compra"
                    hitSlop={8}
                    onPress={handleDelete}>
                    <Text style={styles.deleteLink}>Excluir</Text>
                  </Pressable>
                </View>
              ),
            }}
          />

          <TotalCard
            totalCents={totalCents(items)}
            itemCount={items.length}
            onClear={handleClear}
            action={
              <Button
                label="Atualizar"
                variant="warning"
                disabled={!changed}
                onPress={handleUpdate}
                style={styles.updateButton}
              />
            }
          />

          <PurchaseFields
            key={purchase?.id ?? 'loading'}
            name={draft.name !== undefined ? draft.name : (purchase?.name ?? null)}
            place={draft.place !== undefined ? draft.place : (purchase?.place ?? null)}
            category={draft.category !== undefined ? draft.category : (purchase?.category ?? null)}
            purchasedAt={draft.purchasedAt ?? purchase?.purchased_at ?? null}
            onChange={(changes) => setDraft((d) => ({ ...d, ...changes }))}
          />
        </DismissKeyboard>

        <FlatList
          style={styles.list}
          contentContainerStyle={items.length === 0 ? styles.emptyList : styles.listContent}
          data={items}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            !ready ? (
              <Loader />
            ) : (
              <EmptyState
                title="Nenhum item nesta compra"
                hint="Digite o preço abaixo e toque em Adicionar."
              />
            )
          }
          renderItem={({ item }) => (
            <ItemRow
              item={item}
              onEdit={() => setEditing(item)}
              onDelete={() => handleDeleteItem(item)}
            />
          )}
        />

        <AddItemForm scanPurchaseId={purchaseId} focusPrice={params.focusPrice} onAdd={addDraftItem} />

        {editing && (
          <EditItemModal item={editing} onSave={handleSaveItem} onClose={() => setEditing(null)} />
        )}

        {sharing && (
          <ActionMenu
            title="Compartilhar compra"
            actions={[
              {
                label: 'Copiar como texto',
                icon: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
                onPress: handleCopyText,
              },
              {
                label: 'Enviar PDF',
                icon: { ios: 'doc.richtext', android: 'picture_as_pdf', web: 'picture_as_pdf' },
                onPress: () => handleShare('pdf'),
              },
              {
                label: 'Enviar Excel',
                icon: { ios: 'tablecells', android: 'table_chart', web: 'table_chart' },
                onPress: () => handleShare('xlsx'),
              },
            ]}
            onClose={() => setSharing(false)}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // Inside the keyboard padding: the form's suggestions float over this view, not over that.
  content: { flex: 1 },
  updateButton: { minHeight: 36, paddingHorizontal: 14 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  duplicateLink: { fontSize: 15, fontWeight: '600', color: colors.primary },
  deleteLink: { fontSize: 15, fontWeight: '600', color: colors.danger },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingVertical: 4 },
  emptyList: { flexGrow: 1 },
});
