import { SymbolView } from 'expo-symbols';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, radius } from '@/theme';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  accessibilityLabel: string;
  placeholder?: string;
  maxLength?: number;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

/** Free text field with a button that empties it. */
export function TextField({
  value,
  onChangeText,
  accessibilityLabel,
  placeholder,
  maxLength,
  style,
  inputStyle,
}: Props) {
  return (
    <View style={[styles.box, style]}>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        style={[styles.input, inputStyle]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        maxLength={maxLength}
        returnKeyType="done"
      />
      {value !== '' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Limpar ${accessibilityLabel.toLowerCase()}`}
          hitSlop={8}
          onPress={() => onChangeText('')}>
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
  input: { flex: 1, height: '100%', fontSize: 15, color: colors.text },
});
