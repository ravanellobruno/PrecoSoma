import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { Fragment, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { Loader } from '@/components/loader';
import { fadeIn, motionFill } from '@/components/motion';
import { listCategories, listPlaces, listProducts } from '@/db';
import { normalize } from '@/lib/history-list';
import { colors, radius } from '@/theme';

const MAX_SUGGESTIONS = 5;

/** A saved name to suggest: a place, a category or a product. */
export type Option = { id: number; name: string };

/** Where a field's names come from, and how its full list (opened by the arrow) is titled. */
export type SavedList = {
  load: (db: SQLiteDatabase) => Promise<Option[]>;
  title: string;
  emptyText: string;
};

export const PLACES: SavedList = {
  load: listPlaces,
  title: 'Locais salvos',
  emptyText: 'Nenhum local salvo. Cadastre os locais em Menu › Locais.',
};

export const CATEGORIES: SavedList = {
  load: listCategories,
  title: 'Categorias salvas',
  emptyText: 'Nenhuma categoria salva. Cadastre as categorias em Menu › Categorias.',
};

export const PRODUCTS: SavedList = {
  load: listProducts,
  title: 'Produtos salvos',
  emptyText: 'Nenhum produto salvo. Cadastre os produtos em Menu › Produtos.',
};

/**
 * Autocomplete for a text field: while it is focused and has text, the saved names (from `load`)
 * matching it. Whatever is typed is kept if none is picked.
 *
 * The suggestions are shown with `Suggestions`, placed in the normal layout or in a layer that
 * covers the screen (as `AddItemForm` does): never floating outside their parent's bounds, as on
 * Android a tap there never reaches the children, so the list could not be tapped.
 */
export function useAutocomplete(
  value: string,
  onChangeText: (text: string) => void,
  list: SavedList,
) {
  const db = useSQLiteContext();
  // Null until the first load ends; later loads keep the previous names on screen meanwhile.
  const [options, setOptions] = useState<Option[] | null>(null);
  const [focused, setFocused] = useState(false);

  function choose(name: string) {
    onChangeText(name);
    Keyboard.dismiss();
  }

  return {
    suggestions: focused && options !== null ? suggest(options, value) : [],
    /** Text typed before the saved names have loaded: only the loader shows until they do. */
    loading: focused && options === null && value.trim() !== '',
    choose,
    inputProps: {
      // Loaded on every focus, so names added meanwhile always show up.
      onFocus: async () => {
        setFocused(true);
        setOptions(await list.load(db));
      },
      onBlur: () => setFocused(false),
    },
    /** For the `SavedListButton` of the field. */
    listProps: { list, value, onChoose: choose },
  };
}

/**
 * Saved names containing the text (ignoring case and accents), the most recently saved first
 * (ids only grow). The one equal to the text is kept, so the list does not vanish once the whole
 * name is typed. Nothing while the field is empty.
 */
function suggest(options: Option[], text: string): Option[] {
  const query = normalize(text.trim());
  if (query === '') return [];
  return options
    .filter((option) => normalize(option.name).includes(query))
    .sort((a, b) => b.id - a.id)
    .slice(0, MAX_SUGGESTIONS);
}

type InputProps = {
  value: string;
  onChangeText: (text: string) => void;
  /** From `useAutocomplete`. */
  onFocus: () => void;
  onBlur: () => void;
  /** Highlights the field while its suggestions are showing. */
  open: boolean;
  accessibilityLabel: string;
  placeholder?: string;
  maxLength?: number;
  onSubmitEditing?: () => void;
  /** Shows a button that empties the field while it has text. */
  onClear?: () => void;
  /** From `useAutocomplete`: the arrow that opens every saved name. */
  listProps: SavedListButtonProps;
  /** The box around the text and button: height, padding, border. */
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

/** Text field with a clear button, for use with `useAutocomplete`; any text can be typed. */
export function AutocompleteInput({
  value,
  onChangeText,
  onFocus,
  onBlur,
  open,
  accessibilityLabel,
  placeholder,
  maxLength,
  onSubmitEditing,
  onClear,
  listProps,
  style,
  inputStyle,
}: InputProps) {
  return (
    <View style={[styles.box, style, open && styles.boxOpen]}>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        style={[styles.input, inputStyle]}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        maxLength={maxLength}
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={onSubmitEditing}
      />
      {onClear && value !== '' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Limpar ${accessibilityLabel.toLowerCase()}`}
          hitSlop={8}
          onPress={onClear}>
          <SymbolView
            name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
            tintColor={colors.disabled}
            size={22}
          />
        </Pressable>
      )}
      <SavedListButton {...listProps} />
    </View>
  );
}

type SavedListButtonProps = {
  list: SavedList;
  /** The field's text, to mark the name it holds. */
  value: string;
  onChoose: (name: string) => void;
};

/** Arrow that opens every saved name, in alphabetical order, to pick one. */
export function SavedListButton({ list, value, onChoose }: SavedListButtonProps) {
  const db = useSQLiteContext();
  const [isOpen, setIsOpen] = useState(false);
  // Loaded each time the list opens, so names added meanwhile always show up; null while loading.
  const [options, setOptions] = useState<Option[] | null>(null);
  const [search, setSearch] = useState('');

  // Opens at once, with only the loader until the whole list has loaded.
  async function open() {
    Keyboard.dismiss();
    setSearch('');
    setOptions(null);
    setIsOpen(true);
    const loaded = await list.load(db);
    setOptions(
      loaded.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })),
    );
  }

  function close() {
    setIsOpen(false);
  }

  function choose(name: string) {
    close();
    onChoose(name);
  }

  const current = normalize(value.trim());
  const query = normalize(search.trim());
  const shown = options?.filter((o) => query === '' || normalize(o.name).includes(query)) ?? [];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver ${list.title.toLowerCase()}`}
        hitSlop={8}
        style={({ pressed }) => pressed && styles.pressed}
        onPress={open}>
        <SymbolView
          name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
          tintColor={colors.textSecondary}
          size={22}
        />
      </Pressable>

      {isOpen && (
        <Modal transparent animationType="none" onRequestClose={close}>
          <Animated.View entering={fadeIn} style={motionFill}>
            <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
              <Pressable
                accessibilityLabel="Fechar"
                style={StyleSheet.absoluteFill}
                onPress={close}
              />
              <View style={styles.menu}>
                {/* While loading, only the loader: the title and the rest come with the list. */}
                {options === null && <Loader />}
                {options !== null && <Text style={styles.menuTitle}>{list.title}</Text>}
                {options !== null && options.length > 0 && (
                  <View style={styles.menuSearch}>
                    <SymbolView
                      name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
                      tintColor={colors.textSecondary}
                      size={16}
                    />
                    <TextInput
                      accessibilityLabel={`Buscar em ${list.title.toLowerCase()}`}
                      style={styles.input}
                      value={search}
                      onChangeText={setSearch}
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
                        onPress={() => setSearch('')}>
                        <SymbolView
                          name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                          tintColor={colors.disabled}
                          size={22}
                        />
                      </Pressable>
                    )}
                  </View>
                )}
                {options === null ? null : options.length === 0 ? (
                  <Text style={styles.menuEmpty}>{list.emptyText}</Text>
                ) : shown.length === 0 ? (
                  <Text style={styles.menuEmpty}>Nada encontrado.</Text>
                ) : (
                  <ScrollView style={styles.menuOptions} keyboardShouldPersistTaps="handled">
                    {shown.map((option, index) => {
                      const selected = normalize(option.name) === current;
                      return (
                        <Fragment key={option.id}>
                          {index > 0 && <View style={styles.separator} />}
                          <Pressable
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selected }}
                            style={({ pressed }) => [
                              styles.menuOption,
                              selected && styles.menuOptionSelected,
                              pressed && styles.pressed,
                            ]}
                            onPress={() => choose(option.name)}>
                            <Text
                              style={[styles.menuOptionText, selected && styles.menuOptionTextSelected]}
                              numberOfLines={1}>
                              {option.name}
                            </Text>
                            {selected && (
                              <SymbolView
                                name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                                tintColor={colors.primary}
                                size={18}
                              />
                            )}
                          </Pressable>
                        </Fragment>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            </KeyboardAvoidingView>
          </Animated.View>
        </Modal>
      )}
    </>
  );
}

/** Border for a field of its own while its suggestions are showing, like `AutocompleteInput`. */
export const openFieldStyle = { borderColor: colors.primary } as const;

/** The names suggested for a field; renders nothing when there are none. */
export function Suggestions({
  suggestions,
  loading,
  onChoose,
  style,
}: {
  suggestions: Option[];
  /** From `useAutocomplete`: only the loader shows until the saved names have loaded. */
  loading?: boolean;
  onChoose: (name: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
  if (loading && suggestions.length === 0) {
    return (
      <View style={[styles.suggestions, styles.suggestionsContent, style]}>
        <Loader />
      </View>
    );
  }
  if (suggestions.length === 0) return null;
  return (
    // Scrolls when it gets less room than it needs: it shrinks before the fields around it do.
    <ScrollView
      accessibilityRole="menu"
      style={[styles.suggestions, style]}
      contentContainerStyle={styles.suggestionsContent}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled>
      {suggestions.map((option, index) => (
        <Fragment key={option.id}>
          {index > 0 && <View style={styles.separator} />}
          <Pressable
            accessibilityRole="menuitem"
            style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
            onPress={() => onChoose(option.name)}>
            <Text style={styles.suggestionText} numberOfLines={1}>
              {option.name}
            </Text>
          </Pressable>
        </Fragment>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  boxOpen: openFieldStyle,
  input: { flex: 1, height: '100%', fontSize: 15, color: colors.text },
  suggestions: {
    flexGrow: 0,
    flexShrink: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.background,
  },
  suggestionsContent: { padding: 4 },
  suggestion: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 8 },
  separator: { height: 1, marginHorizontal: 12, backgroundColor: colors.border },
  suggestionPressed: { backgroundColor: colors.primarySoft },
  suggestionText: { fontSize: 16, color: colors.text },
  pressed: { opacity: 0.7 },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 32,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  menu: {
    maxHeight: '80%',
    gap: 4,
    padding: 8,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
  },
  menuTitle: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  menuSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    marginHorizontal: 4,
    marginBottom: 4,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  menuEmpty: { paddingHorizontal: 12, paddingBottom: 12, fontSize: 15, color: colors.text },
  menuOptions: { flexGrow: 0 },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  menuOptionSelected: { backgroundColor: colors.primarySoft },
  menuOptionText: { flex: 1, fontSize: 16, color: colors.text },
  menuOptionTextSelected: { fontWeight: '600', color: colors.primary },
});
