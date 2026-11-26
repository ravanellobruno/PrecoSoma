import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { colors, radius } from '@/theme';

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
      <TextInput
        accessibilityLabel="Local da compra"
        style={[styles.input, styles.placeInput]}
        value={placeText}
        onChangeText={(text) => {
          setPlaceText(text);
          onChangePlace(text.trim() || null);
        }}
        placeholder="Local da compra"
        placeholderTextColor={colors.textSecondary}
        maxLength={MAX_PLACE_LENGTH}
        returnKeyType="done"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  input: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontSize: 15,
    color: colors.text,
  },
  // Just wide enough for "26/11/2026" and "08:45" with the icon, leaving the rest to the place.
  dateInput: { width: 120, paddingHorizontal: 8, gap: 4 },
  timeInput: { width: 80, paddingHorizontal: 8, gap: 4 },
  placeInput: { flex: 1 },
});
