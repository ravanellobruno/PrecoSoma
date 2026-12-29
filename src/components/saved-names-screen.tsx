import { useFocusEffect } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Option } from '@/components/autocomplete';
import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { EmptyState } from '@/components/empty-state';
import { Loader } from '@/components/loader';
import { Pagination } from '@/components/pagination';
import { Select } from '@/components/select';
import { fadeIn, motionFill } from '@/components/motion';
import { pluralize } from '@/lib/format';
import { normalize, paginate, type PageSize } from '@/lib/history-list';
import { useResetOnLeave } from '@/lib/reset-on-leave';
import { useScrollToTopOnFocus } from '@/lib/use-scroll-to-top-on-focus';
import { colors, radius } from '@/theme';

// Time for the edit dialog to finish fading in: focusing earlier selects the text but, on
// Android, does not bring up the keyboard.
const FOCUS_DELAY_MS = 250;
// Space between the top of the screen (below the status bar) and the edit dialog.
const DIALOG_TOP = 56;

type NameOrder = 'newest' | 'oldest' | 'asc' | 'desc';

const ORDER_OPTIONS: { value: NameOrder; label: string }[] = [
  { value: 'newest', label: 'Mais recentes' },
  { value: 'oldest', label: 'Mais antigos' },
  { value: 'asc', label: 'A → Z' },
  { value: 'desc', label: 'Z → A' },
];

/**
 * Names containing the search (ignoring case and accents), in the chosen order. Ids grow with
 * each name saved, so they give the order in which the names were added.
 */
function viewNames(options: Option[], search: string, order: NameOrder): Option[] {
  const query = normalize(search.trim());
  const list = options.filter((o) => query === '' || normalize(o.name).includes(query));
  const alphabetical = (a: Option, b: Option) =>
    a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
  return list.sort((a, b) => {
    switch (order) {
      case 'oldest':
        return a.id - b.id;
      case 'asc':
        return alphabetical(a, b);
      case 'desc':
        return alphabetical(b, a);
      default:
        return b.id - a.id;
    }
  });
}

type Props = {
  list: (db: SQLiteDatabase) => Promise<Option[]>;
  /** Resolves false when the name is already saved. */
  add: (db: SQLiteDatabase, name: string) => Promise<boolean>;
  /** Resolves false when another one already has the new name. */
  rename: (db: SQLiteDatabase, option: Option, name: string) => Promise<boolean>;
  remove: (db: SQLiteDatabase, options: Option[]) => Promise<void>;
  /** Explains, in the delete confirmation, what deleting these does. */
  deleteMessage: (db: SQLiteDatabase, options: Option[]) => Promise<string>;
  /** Same limit as the fields the names are picked in. */
  maxLength: number;
  texts: {
    inputLabel: string;
    duplicateTitle: string;
    emptyTitle: string;
    emptyHint: string;
    /** Read by screen readers for the page size, e.g. "Locais por página". */
    pageSizeLabel: string;
    editTitle: string;
    /** What renaming does beyond the list, shown in the edit dialog. */
    renameHint: string;
    /** What one of them is called, e.g. "local", for "Excluir 1 local". */
    singular: string;
    plural: string;
  };
};

/**
 * Lists saved names (places, categories, products) to add, rename and delete: one by its trash button, or
 * several as in the history (check them, then delete them all at once).
 */
export function SavedNamesScreen({
  list,
  add,
  rename,
  remove,
  deleteMessage,
  maxLength,
  texts,
}: Props) {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [options, setOptions] = useState<Option[]>([]);
  // False until the list has loaded for the first time: until then only the loader shows.
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Option | null>(null);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<NameOrder>('newest');
  const [pageSize, setPageSize] = useState<PageSize>('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const listRef = useRef<FlatList<Option>>(null);
  useScrollToTopOnFocus(listRef);

  useResetOnLeave(
    useCallback(() => {
      setSearch('');
      setOrder('newest');
      setPageSize('all');
      setPage(1);
      setSelectedIds([]);
    }, []),
  );

  const load = useCallback(async () => {
    const loaded = await list(db);
    setOptions(loaded);
    setLoaded(true);
    // Drop selections of names that no longer exist.
    setSelectedIds((ids) => ids.filter((id) => loaded.some((o) => o.id === id)));
  }, [db, list]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const visible = useMemo(() => viewNames(options, search, order), [options, search, order]);
  const current = useMemo(() => paginate(visible, pageSize, page), [visible, pageSize, page]);
  const pageItems = current.items;
  // The page buttons take most of the footer: the add button beside them shrinks to its icon.
  const hasPages = visible.length > 0 && current.pageCount > 1;

  // Only names on screen can be selected, so nothing is deleted by accident: those hidden by the
  // search or on another page are left out.
  const selected = useMemo(
    () => pageItems.filter((o) => selectedIds.includes(o.id)),
    [selectedIds, pageItems],
  );
  const allSelected = pageItems.length > 0 && selected.length === pageItems.length;

  // A new search, order or page size starts over from the first page.
  function changeSearch(next: string) {
    setSearch(next);
    setPage(1);
  }

  function changeOrder(next: NameOrder) {
    setOrder(next);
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
    const ids = selected.map((o) => o.id);
    setSelectedIds(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : pageItems.map((o) => o.id));
  }

  const countLabel = (n: number) => pluralize(n, texts.singular, texts.plural);

  /** Resolves false when the dialog must stay open (the name is already saved). */
  async function handleAdd(name: string): Promise<boolean> {
    if (!(await add(db, name))) {
      Alert.alert(texts.duplicateTitle, `"${name}" já está na lista.`);
      return false;
    }
    setAdding(false);
    await load();
    return true;
  }

  /** Resolves false when the dialog must stay open (the name is taken). */
  async function handleRename(option: Option, newName: string): Promise<boolean> {
    if (newName !== option.name && !(await rename(db, option, newName))) {
      Alert.alert(texts.duplicateTitle, `"${newName}" já está na lista.`);
      return false;
    }
    setEditing(null);
    await load();
    return true;
  }

  /** Asks to confirm, then deletes: the checked names, or one from its own trash button. */
  async function handleDelete(toDelete: Option[]) {
    const title =
      toDelete.length === 1
        ? `Excluir "${toDelete[0].name}"?`
        : `Excluir ${countLabel(toDelete.length)}?`;
    const message = `${await deleteMessage(db, toDelete)} Esta ação não pode ser desfeita.`;
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await remove(db, toDelete);
          // Deleting one by its trash button keeps the others checked.
          setSelectedIds((ids) => ids.filter((id) => !toDelete.some((o) => o.id === id)));
          await load();
        },
      },
    ]);
  }

  return (
    <View style={styles.screen}>
      {/* Taps around the fields close the keyboard; the list does that on its own (and a wrapper
          around it would take its scroll gesture). */}
      <DismissKeyboard>
        {options.length > 0 && (
          <View style={styles.toolbar}>
            <View style={[styles.inputBox, styles.searchBox]}>
              <SymbolView
                name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
                tintColor={colors.textSecondary}
                size={16}
              />
              <TextInput
                accessibilityLabel="Buscar por nome"
                style={styles.searchInput}
                value={search}
                onChangeText={changeSearch}
                placeholder="Buscar"
                placeholderTextColor={colors.textSecondary}
                autoCorrect={false}
                returnKeyType="search"
              />
              {search !== '' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Limpar busca"
                  hitSlop={8}
                  onPress={() => changeSearch('')}>
                  <SymbolView
                    name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                    tintColor={colors.disabled}
                    size={22}
                  />
                </Pressable>
              )}
            </View>
            <Select
              label="Ordem"
              value={order}
              options={ORDER_OPTIONS}
              onChange={changeOrder}
              style={styles.orderSelect}
            />
          </View>
        )}

        {pageItems.length > 0 && (
          <View style={styles.selectAll}>
            <Checkbox
              label={`Selecionar tudo: ${texts.plural}`}
              size="small"
              checked={allSelected ? true : selected.length > 0 ? 'mixed' : false}
              onPress={toggleAll}
            />
            <Pressable accessibilityRole="button" onPress={toggleAll} style={styles.selectLabel}>
              <Text style={styles.selectText} numberOfLines={1}>
                Selecionar todos
                {selected.length > 0 && (
                  <Text style={styles.selectCount}> ({selected.length})</Text>
                )}
              </Text>
            </Pressable>
          </View>
        )}
      </DismissKeyboard>

      <FlatList
        ref={listRef}
        style={styles.listView}
        contentContainerStyle={visible.length === 0 ? styles.emptyList : styles.list}
        data={pageItems}
        keyExtractor={(o) => String(o.id)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          !loaded ? (
            <Loader />
          ) : options.length === 0 ? (
            <EmptyState title={texts.emptyTitle} hint={texts.emptyHint} />
          ) : (
            <EmptyState
              title="Nada encontrado"
              hint={`Nenhum nome contém "${search.trim()}".`}
            />
          )
        }
        renderItem={({ item }) => {
          const checked = selectedIds.includes(item.id);
          return (
            <View style={[styles.row, checked && styles.rowChecked]}>
              <Checkbox
                label={`Selecionar ${item.name}`}
                checked={checked}
                onPress={() => toggle(item.id)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Edita o nome"
                style={({ pressed }) => [styles.nameButton, pressed && styles.pressed]}
                onPress={() => setEditing(item)}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Editar ${item.name}`}
                hitSlop={8}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                onPress={() => setEditing(item)}>
                <SymbolView
                  name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                  tintColor={colors.primary}
                  size={18}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Excluir ${item.name}`}
                hitSlop={8}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                onPress={() => handleDelete([item])}>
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

      {loaded && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.footerRow}>
            <View style={styles.pagination}>
              {visible.length > 0 && (
                <Pagination
                  pageSizeLabel={texts.pageSizeLabel}
                  pageSize={pageSize}
                  onChangePageSize={changePageSize}
                  page={current.page}
                  pageCount={current.pageCount}
                  onChangePage={goToPage}
                  hideLabel={hasPages}
                />
              )}
            </View>
            <Button
              label="Adicionar"
              icon={{ ios: 'plus', android: 'add', web: 'add' }}
              iconOnly={hasPages}
              onPress={() => setAdding(true)}
              style={styles.addButton}
            />
          </View>
          {selected.length > 0 && (
            <Button
              label={`Excluir ${countLabel(selected.length)}`}
              variant="danger"
              icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
              onPress={() => handleDelete(selected)}
            />
          )}
        </View>
      )}

      {adding && (
        <NameDialog
          title={`Adicionar ${texts.singular}`}
          inputLabel={texts.inputLabel}
          saveLabel="Adicionar"
          maxLength={maxLength}
          onSave={handleAdd}
          onClose={() => setAdding(false)}
        />
      )}

      {editing && (
        <NameDialog
          initialName={editing.name}
          title={texts.editTitle}
          inputLabel={texts.inputLabel}
          saveLabel="Salvar"
          hint={texts.renameHint}
          maxLength={maxLength}
          onSave={(newName) => handleRename(editing, newName)}
          onClose={() => setEditing(null)}
        />
      )}
    </View>
  );
}

/** Asks for a name: a new one, or another for the one given in `initialName`. */
function NameDialog({
  initialName = '',
  title,
  inputLabel,
  saveLabel,
  hint,
  maxLength,
  onSave,
  onClose,
}: {
  initialName?: string;
  title: string;
  inputLabel: string;
  saveLabel: string;
  hint?: string;
  maxLength: number;
  onSave: (name: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const trimmed = name.trim();

  useEffect(() => {
    const timer = setTimeout(() => input.current?.focus(), FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  async function handleSave() {
    if (saving || trimmed === '') return;
    setSaving(true);
    if (!(await onSave(trimmed))) setSaving(false);
  }

  return (
    // Near the top, so the keyboard opens below it and nothing has to move out of its way (on
    // Android that move only happens once the keyboard is fully open, as a jump).
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={fadeIn} style={motionFill}>
        <View style={[styles.backdrop, { paddingTop: insets.top + DIALOG_TOP }]}>
          <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
          <DismissKeyboard style={styles.dialog}>
            <Text style={styles.title}>{title}</Text>
            <View style={styles.inputBox}>
              <TextInput
                ref={input}
                accessibilityLabel={inputLabel}
                placeholder={inputLabel}
                placeholderTextColor={colors.textSecondary}
                style={styles.input}
                value={name}
                onChangeText={setName}
                maxLength={maxLength}
                selectTextOnFocus
                returnKeyType="done"
                submitBehavior="submit"
                onSubmitEditing={handleSave}
              />
              {name !== '' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Limpar ${inputLabel.toLowerCase()}`}
                  hitSlop={8}
                  onPress={() => setName('')}>
                  <SymbolView
                    name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                    tintColor={colors.disabled}
                    size={22}
                  />
                </Pressable>
              )}
            </View>
            {hint && <Text style={styles.hint}>{hint}</Text>}
            <View style={styles.actions}>
              <Button label="Cancelar" variant="outline" onPress={onClose} style={styles.action} />
              <Button
                label={saveLabel}
                disabled={saving || trimmed === ''}
                onPress={handleSave}
                style={styles.action}
              />
            </View>
          </DismissKeyboard>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  toolbar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  searchBox: { flex: 1, height: 40, paddingHorizontal: 12 },
  searchInput: { flex: 1, height: '100%', fontSize: 15, color: colors.text },
  orderSelect: { width: 156 },
  selectAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    // Centers the smaller box over the 20pt ones in the rows below.
    paddingLeft: 34,
    paddingRight: 16,
    paddingTop: 12,
    paddingBottom: 2,
  },
  selectLabel: { flex: 1 },
  selectText: { fontSize: 14, fontWeight: '500', color: colors.text },
  selectCount: { color: colors.textSecondary },
  listView: { flex: 1 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, height: '100%', fontSize: 16, color: colors.text },
  list: { padding: 16, gap: 8 },
  emptyList: { flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowChecked: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  // Space from the checkbox, inside the button so tapping there still edits.
  nameButton: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', paddingLeft: 10 },
  name: { fontSize: 16, fontWeight: '500', color: colors.text },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  // Pinned below the list and drawn above it, so the rows scroll underneath.
  footer: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pagination: { flex: 1 },
  // As tall as the page size field.
  addButton: { minHeight: 40, paddingHorizontal: 12 },
  backdrop: { flex: 1, paddingHorizontal: 16, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  dialog: { gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: colors.background },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  hint: { fontSize: 14, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  action: { flex: 1 },
});
