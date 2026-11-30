import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { Fragment, useState } from 'react';
import {
  Keyboard,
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

import { normalize } from '@/lib/history-list';
import { colors, radius } from '@/theme';

const MAX_SUGGESTIONS = 5;

/** A saved name to suggest: a place or a product. */
export type Option = { id: number; name: string };

/**
 * Autocomplete for a text field: while it is focused and has text, the saved names (from `load`)
 * matching it. Whatever is typed is kept if none is picked.
 *
 * The suggestions are shown with `Suggestions`, placed in the normal layout (not floating over
 * other content): on Android a tap outside a parent's bounds never reaches its children, so a
 * floating list could not be tapped.
 */
export function useAutocomplete(
  value: string,
  onChangeText: (text: string) => void,
  load: (db: SQLiteDatabase) => Promise<Option[]>,
) {
  const db = useSQLiteContext();
  const [options, setOptions] = useState<Option[]>([]);
  const [focused, setFocused] = useState(false);

  return {
    suggestions: focused ? suggest(options, value) : [],
    choose(name: string) {
      onChangeText(name);
      Keyboard.dismiss();
    },
    inputProps: {
      // Loaded on every focus, so names added meanwhile always show up.
      onFocus: async () => {
        setFocused(true);
        setOptions(await load(db));
      },
      onBlur: () => setFocused(false),
    },
  };
}

/**
 * Saved names containing the text (ignoring case and accents): the one equal to it first (kept,
 * so the list does not vanish once the whole name is typed), then those starting with it.
 * Nothing while the field is empty.
 */
function suggest(options: Option[], text: string): Option[] {
  const query = normalize(text.trim());
  if (query === '') return [];
  const rank = (name: string) => (name === query ? 0 : name.startsWith(query) ? 1 : 2);
  return options
    .map((option) => ({ option, name: normalize(option.name) }))
    .filter(({ name }) => name.includes(query))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ option }) => option);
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
            size={16}
          />
        </Pressable>
      )}
    </View>
  );
}

/** Border for a field of its own while its suggestions are showing, like `AutocompleteInput`. */
export const openFieldStyle = { borderColor: colors.primary } as const;

/** The names suggested for a field; renders nothing when there are none. */
export function Suggestions({
  suggestions,
  onChoose,
  style,
}: {
  suggestions: Option[];
  onChoose: (name: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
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
});
