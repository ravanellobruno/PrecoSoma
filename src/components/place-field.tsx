import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { Fragment, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { listPlaces, type Place } from '@/db';
import { normalize } from '@/lib/history-list';
import { colors, radius } from '@/theme';

const MAX_SUGGESTIONS = 5;

/**
 * Autocomplete for a place field: while it is focused and has text, the saved places (from the
 * Locais screen) matching it. Whatever is typed is kept if none is picked.
 *
 * The suggestions are shown with `PlaceSuggestions`, placed in the normal layout (not floating
 * over other content): on Android a tap outside a parent's bounds never reaches its children, so
 * a floating list could not be tapped.
 */
export function usePlaceAutocomplete(value: string, onChangeText: (text: string) => void) {
  const db = useSQLiteContext();
  const [places, setPlaces] = useState<Place[]>([]);
  const [focused, setFocused] = useState(false);

  return {
    suggestions: focused ? suggest(places, value) : [],
    choose(name: string) {
      onChangeText(name);
      Keyboard.dismiss();
    },
    inputProps: {
      // Loaded on every focus, so places added meanwhile always show up.
      onFocus: async () => {
        setFocused(true);
        setPlaces(await listPlaces(db));
      },
      onBlur: () => setFocused(false),
    },
  };
}

/**
 * Saved places containing the text (ignoring case and accents), those starting with it first.
 * Nothing while the field is empty or already holds exactly a saved place.
 */
function suggest(places: Place[], text: string): Place[] {
  const query = normalize(text.trim());
  if (query === '') return [];
  if (places.some((p) => normalize(p.name) === query)) return [];
  const matches = places.filter((p) => normalize(p.name).includes(query));
  const starts = matches.filter((p) => normalize(p.name).startsWith(query));
  const rest = matches.filter((p) => !normalize(p.name).startsWith(query));
  return [...starts, ...rest].slice(0, MAX_SUGGESTIONS);
}

type InputProps = {
  value: string;
  onChangeText: (text: string) => void;
  /** From `usePlaceAutocomplete`. */
  onFocus: () => void;
  onBlur: () => void;
  /** Highlights the field while its suggestions are showing. */
  open: boolean;
  accessibilityLabel: string;
  placeholder?: string;
  maxLength?: number;
  /** Shows a button that empties the field while it has text. */
  onClear?: () => void;
  /** The box around the text and button: height, padding, border. */
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

/** Text field for a purchase place; any name can be typed. */
export function PlaceInput({
  value,
  onChangeText,
  onFocus,
  onBlur,
  open,
  accessibilityLabel,
  placeholder,
  maxLength,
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

/** The places suggested for a `PlaceInput`; renders nothing when there are none. */
export function PlaceSuggestions({
  suggestions,
  onChoose,
  style,
}: {
  suggestions: Place[];
  onChoose: (name: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
  if (suggestions.length === 0) return null;
  return (
    <View accessibilityRole="menu" style={[styles.suggestions, style]}>
      {suggestions.map((place, index) => (
        <Fragment key={place.id}>
          {index > 0 && <View style={styles.separator} />}
          <Pressable
            accessibilityRole="menuitem"
            style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
            onPress={() => onChoose(place.name)}>
            <Text style={styles.suggestionText} numberOfLines={1}>
              {place.name}
            </Text>
          </Pressable>
        </Fragment>
      ))}
    </View>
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
  boxOpen: { borderColor: colors.primary },
  input: { flex: 1, height: '100%', fontSize: 15, color: colors.text },
  suggestions: {
    padding: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.background,
  },
  suggestion: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 8 },
  separator: { height: 1, marginHorizontal: 12, backgroundColor: colors.border },
  suggestionPressed: { backgroundColor: colors.primarySoft },
  suggestionText: { fontSize: 16, color: colors.text },
});
