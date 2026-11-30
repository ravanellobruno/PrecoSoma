import { useFocusEffect } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Option } from '@/components/autocomplete';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { colors, radius } from '@/theme';

type Props = {
  list: (db: SQLiteDatabase) => Promise<Option[]>;
  /** Resolves false when the name is already saved. */
  add: (db: SQLiteDatabase, name: string) => Promise<boolean>;
  remove: (db: SQLiteDatabase, option: Option) => Promise<void>;
  /** Explains, in the delete confirmation, what deleting this one does. */
  deleteMessage: (db: SQLiteDatabase, option: Option) => Promise<string>;
  /** Same limit as the fields the names are picked in. */
  maxLength: number;
  texts: {
    inputLabel: string;
    duplicateTitle: string;
    emptyTitle: string;
    emptyHint: string;
  };
};

/** Lists saved names (places, products) to add to and delete from. */
export function SavedNamesScreen({ list, add, remove, deleteMessage, maxLength, texts }: Props) {
  const db = useSQLiteContext();
  const [options, setOptions] = useState<Option[]>([]);
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    setOptions(await list(db));
  }, [db, list]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const trimmed = name.trim();

  async function handleAdd() {
    if (trimmed === '') return;
    if (!(await add(db, trimmed))) {
      Alert.alert(texts.duplicateTitle, `"${trimmed}" já está na lista.`);
      return;
    }
    setName('');
    await load();
  }

  async function handleDelete(option: Option) {
    Alert.alert(`Excluir "${option.name}"?`, await deleteMessage(db, option), [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          await remove(db, option);
          await load();
        },
      },
    ]);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.addRow}>
        <View style={styles.inputBox}>
          <TextInput
            accessibilityLabel={texts.inputLabel}
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder={texts.inputLabel}
            placeholderTextColor={colors.textSecondary}
            maxLength={maxLength}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={handleAdd}
          />
          {name !== '' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Limpar ${texts.inputLabel.toLowerCase()}`}
              hitSlop={8}
              onPress={() => setName('')}>
              <SymbolView
                name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                tintColor={colors.disabled}
                size={16}
              />
            </Pressable>
          )}
        </View>
        <Button label="Adicionar" disabled={trimmed === ''} onPress={handleAdd} />
      </View>

      <FlatList
        contentContainerStyle={options.length === 0 ? styles.emptyList : styles.list}
        data={options}
        keyExtractor={(o) => String(o.id)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<EmptyState title={texts.emptyTitle} hint={texts.emptyHint} />}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.name} numberOfLines={1}>
              {item.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Excluir ${item.name}`}
              hitSlop={8}
              style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
              onPress={() => handleDelete(item)}>
              <SymbolView
                name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                tintColor={colors.danger}
                size={18}
              />
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  addRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  inputBox: {
    flex: 1,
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
    gap: 12,
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  name: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.text },
  deleteButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
