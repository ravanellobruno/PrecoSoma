import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { fadeIn, motionFill } from '@/components/motion';
import { colors, radius } from '@/theme';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  /** Read by screen readers before the chosen option, e.g. "Ordenar por". */
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
};

/** Compact single-choice field: shows the chosen option and opens the list on tap. */
export function Select<T extends string>({ label, value, options, onChange, style }: Props<T>) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

  function choose(next: T) {
    setOpen(false);
    if (next !== value) onChange(next);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? ''}`}
        accessibilityHint="Abre as opções"
        style={({ pressed }) => [styles.field, pressed && styles.pressed, style]}
        onPress={() => setOpen(true)}>
        <Text style={styles.value} numberOfLines={1}>
          {current?.label}
        </Text>
        <SymbolView
          name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
          tintColor={colors.textSecondary}
          size={16}
        />
      </Pressable>

      {open && (
        <Modal transparent animationType="none" onRequestClose={() => setOpen(false)}>
          <Animated.View entering={fadeIn} style={motionFill}>
            <View style={styles.backdrop}>
              <Pressable
                accessibilityLabel="Fechar"
                style={StyleSheet.absoluteFill}
                onPress={() => setOpen(false)}
              />
              <View style={styles.menu}>
                <Text style={styles.title}>{label}</Text>
                {options.map((option) => {
                  const selected = option.value === value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      style={({ pressed }) => [
                        styles.option,
                        selected && styles.optionSelected,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => choose(option.value)}>
                      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                        {option.label}
                      </Text>
                      {selected && (
                        <SymbolView
                          name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                          tintColor={colors.primary}
                          size={18}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Animated.View>
        </Modal>
      )}
    </>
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
  value: { flex: 1, fontSize: 15, color: colors.text },
  pressed: { opacity: 0.7 },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 32,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  menu: {
    gap: 4,
    padding: 8,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
  },
  title: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  optionSelected: { backgroundColor: colors.primarySoft },
  optionText: { fontSize: 16, color: colors.text },
  optionTextSelected: { fontWeight: '600', color: colors.primary },
});
