import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import {
  formatDate,
  formatTime,
  maskDate,
  maskTime,
  parseDate,
  parseDateTime,
} from '@/lib/format';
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
 * Date, time and place of a purchase. The texts are kept here while typing and saved as they become
 * valid, so a save finishing late never rewrites what is being typed. Give it a `key` that changes
 * with the purchase to load another one.
 */
export function PurchaseFields({ purchasedAt, place, onChangeDate, onChangePlace }: Props) {
  const [date, setDate] = useState(() => formatDate(purchasedAt ?? Date.now()));
  const [time, setTime] = useState(() => formatTime(purchasedAt ?? Date.now()));
  const [placeText, setPlaceText] = useState(place ?? '');

  function changeDate(input: string) {
    const masked = maskDate(input);
    setDate(masked);
    const ms = parseDateTime(masked, time);
    if (ms !== null) onChangeDate(ms);
  }

  function changeTime(input: string) {
    const masked = maskTime(input);
    setTime(masked);
    const ms = parseDateTime(date, masked);
    if (ms !== null) onChangeDate(ms);
  }

  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel="Data da compra"
        style={[styles.input, styles.dateInput]}
        value={date}
        onChangeText={changeDate}
        // An incomplete date is dropped on leaving the field, going back to the saved one.
        onBlur={() => {
          if (parseDate(date) === null) setDate(formatDate(purchasedAt ?? Date.now()));
        }}
        placeholder="dd/mm/aaaa"
        placeholderTextColor={colors.textSecondary}
        keyboardType="number-pad"
        maxLength={10}
      />
      <TextInput
        accessibilityLabel="Hora da compra"
        style={[styles.input, styles.timeInput]}
        value={time}
        onChangeText={changeTime}
        onBlur={() => {
          if (parseDateTime('01/01/2000', time) === null) {
            setTime(formatTime(purchasedAt ?? Date.now()));
          }
        }}
        placeholder="hh:mm"
        placeholderTextColor={colors.textSecondary}
        keyboardType="number-pad"
        maxLength={5}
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
  dateInput: { width: 112, fontVariant: ['tabular-nums'] },
  timeInput: { width: 66, fontVariant: ['tabular-nums'] },
  placeInput: { flex: 1 },
});
