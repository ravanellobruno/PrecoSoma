import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AutocompleteInput,
  PLACES,
  Suggestions,
  useAutocomplete,
} from '@/components/autocomplete';
import { DateField } from '@/components/date-field';
import { TextField } from '@/components/text-field';

const MAX_NAME_LENGTH = 60;
const MAX_PLACE_LENGTH = 60;

type NamePlaceProps = {
  name: string | null;
  place: string | null;
  /** Null when the field is left empty: both are optional. */
  onChangeName: (name: string | null) => void;
  onChangePlace: (place: string | null) => void;
};

/**
 * Name (e.g. "Rancho do mês") and place of a purchase, side by side. The texts are kept here as
 * well, so a save finishing late never rewrites what is on screen. Give it a `key` that changes
 * with the purchase to load another one.
 */
export function PurchaseNamePlaceFields({
  name,
  place,
  onChangeName,
  onChangePlace,
}: NamePlaceProps) {
  const [nameText, setNameText] = useState(name ?? '');
  const [placeText, setPlaceText] = useState(place ?? '');

  function changeName(text: string) {
    setNameText(text);
    onChangeName(text.trim() || null);
  }

  function changePlace(text: string) {
    setPlaceText(text);
    onChangePlace(text.trim() || null);
  }

  const autocomplete = useAutocomplete(placeText, changePlace, PLACES);

  return (
    <View style={styles.namePlace}>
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
          {...autocomplete.inputProps}
          open={autocomplete.suggestions.length > 0}
          listProps={autocomplete.listProps}
          onClear={() => changePlace('')}
          placeholder="Local (opcional)"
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

type DateProps = {
  /** When the purchase happened; today while there is no purchase yet. */
  purchasedAt: number | null;
  onChangeDate: (ms: number) => void;
};

/**
 * Date and time of a purchase. The chosen moment is kept here as well, so a save finishing late
 * never rewrites what is on screen. Give it a `key` that changes with the purchase to load
 * another one.
 */
export function PurchaseDateFields({ purchasedAt, onChangeDate }: DateProps) {
  const [at, setAt] = useState(() => purchasedAt ?? Date.now());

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
    <View style={[styles.row, styles.dates]}>
      <DateField
        accessibilityLabel="Data da compra"
        value={at}
        onChange={(ms) => change(ms, 'date')}
        style={styles.half}
      />
      <DateField
        accessibilityLabel="Hora da compra"
        mode="time"
        value={at}
        onChange={(ms) => change(ms, 'time')}
        style={styles.half}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  namePlace: { gap: 6, paddingHorizontal: 16, paddingTop: 10 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  suggestions: { width: '75%', alignSelf: 'flex-end' },
  dates: { paddingHorizontal: 16, paddingTop: 10 },
});
