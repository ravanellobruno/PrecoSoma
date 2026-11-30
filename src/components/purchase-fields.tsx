import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AutocompleteInput,
  PLACES,
  Suggestions,
  useAutocomplete,
} from '@/components/autocomplete';
import { DateField } from '@/components/date-field';

const MAX_PLACE_LENGTH = 60;

type Props = {
  /** When the purchase happened; today while there is no purchase yet. */
  purchasedAt: number | null;
  place: string | null;
  onChangeDate: (ms: number) => void;
  onChangePlace: (place: string | null) => void;
};

/**
 * Date, time and place of a purchase. The chosen moment and the place are kept here as well, so a
 * save finishing late never rewrites what is on screen. Give it a `key` that changes with the
 * purchase to load another one.
 */
export function PurchaseFields({ purchasedAt, place, onChangeDate, onChangePlace }: Props) {
  const [at, setAt] = useState(() => purchasedAt ?? Date.now());
  const [placeText, setPlaceText] = useState(place ?? '');

  function changePlace(text: string) {
    setPlaceText(text);
    onChangePlace(text.trim() || null);
  }

  const autocomplete = useAutocomplete(placeText, changePlace, PLACES);

  // The date picker only changes the day and the time picker only the hour and minute.
  function change(picked: number, part: 'date' | 'time') {
    const day = new Date(part === 'date' ? picked : at);
    const time = new Date(part === 'time' ? picked : at);
    const ms = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      time.getHours(),
      time.getMinutes(),
    ).getTime();
    setAt(ms);
    onChangeDate(ms);
  }

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <DateField
          accessibilityLabel="Data da compra"
          value={at}
          onChange={(ms) => change(ms, 'date')}
          style={styles.dateInput}
        />
        <DateField
          accessibilityLabel="Hora da compra"
          mode="time"
          value={at}
          onChange={(ms) => change(ms, 'time')}
          style={styles.timeInput}
        />
        <AutocompleteInput
          accessibilityLabel="Local da compra"
          style={styles.placeInput}
          value={placeText}
          onChangeText={changePlace}
          {...autocomplete.inputProps}
          open={autocomplete.suggestions.length > 0}
          listProps={autocomplete.listProps}
          onClear={() => changePlace('')}
          placeholder="Local da compra"
          maxLength={MAX_PLACE_LENGTH}
        />
      </View>
      {/* Wider than the place field, so longer names fit, and lined up with its right edge. */}
      <Suggestions
        suggestions={autocomplete.suggestions}
        loading={autocomplete.loading}
        onChoose={autocomplete.choose}
        style={styles.suggestions}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6, paddingHorizontal: 16, paddingTop: 10 },
  row: { flexDirection: 'row', gap: 10 },
  suggestions: { width: '75%', alignSelf: 'flex-end' },
  // Just wide enough for "26/11/2026" and "08:45" with the icon, leaving the rest to the place.
  dateInput: { width: 120, paddingHorizontal: 8, gap: 4 },
  timeInput: { width: 80, paddingHorizontal: 8, gap: 4 },
  placeInput: { flex: 1 },
});
