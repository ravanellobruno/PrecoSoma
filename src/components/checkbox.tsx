import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

type Props = {
  /** `true` and `'mixed'` (some, not all) both render filled. */
  checked: boolean | 'mixed';
  onPress: () => void;
  label: string;
  size?: 'regular' | 'small';
};

export function Checkbox({ checked, onPress, label, size = 'regular' }: Props) {
  const small = size === 'small';
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      hitSlop={8}
      onPress={onPress}
      style={[styles.box, small && styles.boxSmall, checked !== false && styles.boxChecked]}>
      {checked === 'mixed' ? (
        <View style={[styles.dash, small && styles.dashSmall]} />
      ) : checked ? (
        <SymbolView
          name={{ ios: 'checkmark', android: 'check', web: 'check' }}
          tintColor={colors.onPrimary}
          size={small ? 10 : 12}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.disabled,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxSmall: { width: 16, height: 16, borderRadius: 4 },
  boxChecked: { borderColor: colors.primary, backgroundColor: colors.primary },
  dash: { width: 10, height: 2, borderRadius: 1, backgroundColor: colors.onPrimary },
  dashSmall: { width: 8 },
});
