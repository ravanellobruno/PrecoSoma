import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AutocompleteInput,
  CATEGORIES,
  PLACES,
  Suggestions,
  useAutocomplete,
} from '@/components/autocomplete';
import { DateTimeField } from '@/components/date-field';
import { TextField } from '@/components/text-field';
import type { PurchaseChanges } from '@/db';

const MAX_NAME_LENGTH = 60;
const MAX_PLACE_LENGTH = 60;
const MAX_CATEGORY_LENGTH = 60;

type Props = {
  name: string | null;
  place: string | null;
  category: string | null;
  /** When the purchase happened; now while there is no purchase yet. */
  purchasedAt: number | null;
  /** Gets only what changed. A text field left empty comes as null: all of them are optional. */
  onChange: (changes: PurchaseChanges) => void;
};

/**
 * Details of a purchase, in two columns: name (e.g. "Rancho do mês") and place, then category and
 * date. The values are kept here as well, so a save finishing late never rewrites what is on
 * screen. Give it a `key` that changes with the purchase to load another one.
 */
export function PurchaseFields({ name, place, category, purchasedAt, onChange }: Props) {
  const [nameText, setNameText] = useState(name ?? '');
  const [placeText, setPlaceText] = useState(place ?? '');
  const [categoryText, setCategoryText] = useState(category ?? '');
  const [at, setAt] = useState(() => purchasedAt ?? Date.now());

  function changeName(text: string) {
    setNameText(text);
    onChange({ name: text.trim() || null });
  }

  function changePlace(text: string) {
    setPlaceText(text);
    onChange({ place: text.trim() || null });
  }

  function changeCategory(text: string) {
    setCategoryText(text);
    onChange({ category: text.trim() || null });
  }

  function changeDate(ms: number) {
    setAt(ms);
    onChange({ purchasedAt: ms });
  }

  const places = useAutocomplete(placeText, changePlace, PLACES);
  const categories = useAutocomplete(categoryText, changeCategory, CATEGORIES);

  return (
    <View style={styles.fields}>
      <View style={styles.row}>
        <TextField
          accessibilityLabel="Nome da compra"
          placeholder="Nome (opcional)"
          value={nameText}
          onChangeText={changeName}
          maxLength={MAX_NAME_LENGTH}
          style={styles.half}
        />
        <AutocompleteInput
          accessibilityLabel="Local da compra"
          style={styles.half}
          value={placeText}
          onChangeText={changePlace}
          {...places.inputProps}
          open={places.suggestions.length > 0}
          listProps={places.listProps}
          onClear={() => changePlace('')}
          placeholder="Local (opcional)"
          maxLength={MAX_PLACE_LENGTH}
        />
      </View>
      {/* Wider than their field, so longer names fit, and lined up with its outer edge. */}
      <Suggestions
        suggestions={places.suggestions}
        loading={places.loading}
        onChoose={places.choose}
        style={[styles.suggestions, styles.suggestionsRight]}
      />

      <View style={styles.row}>
        <AutocompleteInput
          accessibilityLabel="Categoria da compra"
          style={styles.half}
          value={categoryText}
          onChangeText={changeCategory}
          {...categories.inputProps}
          open={categories.suggestions.length > 0}
          listProps={categories.listProps}
          onClear={() => changeCategory('')}
          placeholder="Categoria (opcional)"
          maxLength={MAX_CATEGORY_LENGTH}
        />
        <DateTimeField
          dateLabel="Data da compra"
          timeLabel="Hora da compra"
          value={at}
          onChange={changeDate}
          style={styles.half}
        />
      </View>
      <Suggestions
        suggestions={categories.suggestions}
        loading={categories.loading}
        onChoose={categories.choose}
        style={styles.suggestions}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  suggestions: { width: '75%', alignSelf: 'flex-start' },
  suggestionsRight: { alignSelf: 'flex-end' },
});
