import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { addPlace, countPurchasesAtPlace, deletePlace, listPlaces, type Place } from '@/db';
import { pluralize } from '@/lib/format';
import { colors, radius } from '@/theme';

// Same limit as the place field of a purchase.
const MAX_PLACE_LENGTH = 60;

export default function PlacesScreen() {
  const db = useSQLiteContext();
  const [places, setPlaces] = useState<Place[]>([]);
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    setPlaces(await listPlaces(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const trimmed = name.trim();

  async function handleAdd() {
    if (trimmed === '') return;
    if (!(await addPlace(db, trimmed))) {
      Alert.alert('Local já cadastrado', `"${trimmed}" já está na lista.`);
      return;
    }
    setName('');
    await load();
  }

  async function handleDelete(place: Place) {
    const count = await countPurchasesAtPlace(db, place.name);
    Alert.alert(
      `Excluir "${place.name}"?`,
      count === 0
        ? 'Ele sai da lista de locais.'
        : `Ele sai da lista de locais e de ${pluralize(count, 'compra', 'compras')}, que ${count === 1 ? 'fica' : 'ficam'} sem local.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            await deletePlace(db, place);
            await load();
          },
        },
      ],
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.addRow}>
        <View style={styles.inputBox}>
          <TextInput
            accessibilityLabel="Nome do novo local"
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Nome do local"
            placeholderTextColor={colors.textSecondary}
            maxLength={MAX_PLACE_LENGTH}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={handleAdd}
          />
          {name !== '' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar nome do novo local"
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
        contentContainerStyle={places.length === 0 ? styles.emptyList : styles.list}
        data={places}
        keyExtractor={(p) => String(p.id)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            title="Nenhum local cadastrado"
            hint="Os locais cadastrados aqui podem ser escolhidos no campo de local das compras."
          />
        }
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
