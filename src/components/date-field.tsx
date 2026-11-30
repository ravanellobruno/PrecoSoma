import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { fadeIn, motionFill, slideUp } from '@/components/motion';
import { formatDate, formatTime } from '@/lib/format';
import { colors, radius } from '@/theme';

type Props = {
  /** Timestamp (ms), or null for no date yet. */
  value: number | null;
  onChange: (ms: number) => void;
  /** Chooses a day or a time of day. The other part of `value` is kept. */
  mode?: 'date' | 'time';
  accessibilityLabel: string;
  placeholder?: string;
  /** Shows a button that empties the field. */
  onClear?: () => void;
  minimumDate?: number | null;
  maximumDate?: number | null;
  style?: StyleProp<ViewStyle>;
};

/** Compact field that opens the platform date (or time) picker on tap. */
export function DateField({
  value,
  onChange,
  mode = 'date',
  accessibilityLabel,
  placeholder,
  onClear,
  minimumDate,
  maximumDate,
  style,
}: Props) {
  const [open, setOpen] = useState(false);
  const format = mode === 'date' ? formatDate : formatTime;
  const text = value === null ? null : format(value);

  function pick(date: Date) {
    setOpen(false);
    onChange(date.getTime());
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${text ?? 'sem data'}`}
        style={({ pressed }) => [styles.field, pressed && styles.pressed, style]}
        onPress={() => setOpen(true)}>
        <Text style={[styles.value, text === null && styles.placeholder]} numberOfLines={1}>
          {text ?? placeholder}
        </Text>
        {text !== null && onClear ? (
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
        ) : (
          <SymbolView
            name={
              mode === 'date'
                ? { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' }
                : { ios: 'clock', android: 'schedule', web: 'schedule' }
            }
            tintColor={colors.textSecondary}
            size={16}
          />
        )}
      </Pressable>

      {open && (
        <Picker
          title={accessibilityLabel}
          value={value}
          mode={mode}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onPick={pick}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

type PickerProps = {
  title: string;
  /** Where the picker starts; today when null. */
  value: number | null;
  mode: 'date' | 'time';
  minimumDate?: number | null;
  maximumDate?: number | null;
  onPick: (date: Date) => void;
  onClose: () => void;
};

/**
 * Android opens its own Material dialog. iOS has no dialog, so its picker is shown in a sheet
 * and the choice only counts after OK.
 */
function Picker({ title, value, mode, minimumDate, maximumDate, onPick, onClose }: PickerProps) {
  const insets = useSafeAreaInsets();
  const [initial] = useState(() => new Date(value ?? Date.now()));
  const [draft, setDraft] = useState(initial);
  const range = {
    minimumDate: minimumDate == null ? undefined : new Date(minimumDate),
    maximumDate: maximumDate == null ? undefined : new Date(maximumDate),
  };

  if (Platform.OS === 'android') {
    return (
      <DateTimePicker
        value={initial}
        mode={mode}
        {...range}
        is24Hour
        accentColor={colors.primary}
        positiveButton={{ label: 'OK' }}
        negativeButton={{ label: 'Cancelar' }}
        onValueChange={(_, date) => onPick(date)}
        onDismiss={onClose}
        style={styles.dialogHost}
      />
    );
  }

  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={fadeIn} style={motionFill}>
        <View style={styles.backdrop}>
          <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View entering={slideUp}>
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <Text style={styles.title}>{title}</Text>
              <View style={styles.pickerBox}>
                <DateTimePicker
                  value={draft}
                  mode={mode}
                  display={mode === 'date' ? 'inline' : 'spinner'}
                  {...range}
                  locale="pt_BR"
                  accentColor={colors.primary}
                  onValueChange={(_, date) => setDraft(date)}
                />
              </View>
              <View style={styles.actions}>
                <Button label="Cancelar" variant="outline" onPress={onClose} style={styles.action} />
                <Button label="OK" onPress={() => onPick(draft)} style={styles.action} />
              </View>
            </View>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  field: {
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
  value: { flex: 1, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  placeholder: { color: colors.textSecondary },
  pressed: { opacity: 0.7 },
  // The Android dialog opens in its own window; its host only needs to be mounted.
  dialogHost: { position: 'absolute', width: 0, height: 0 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 20,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.background,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  pickerBox: { alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
});
