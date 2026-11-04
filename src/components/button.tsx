import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius } from '@/theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'info' | 'warning' | 'outline' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', disabled, style }: Props) {
  // Filled buttons keep their color and white text when disabled, just lighter.
  const isSolid = variant === 'primary' || variant === 'info' || variant === 'warning';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'info' && styles.info,
        variant === 'warning' && styles.warning,
        variant === 'outline' && styles.outline,
        variant === 'danger' && styles.danger,
        pressed && styles.pressed,
        disabled && (isSolid ? solidDisabled[variant] : styles.disabled),
        style,
      ]}>
      <Text
        style={[
          styles.label,
          isSolid && styles.labelOnPrimary,
          variant === 'outline' && styles.labelOutline,
          variant === 'danger' && styles.labelDanger,
          disabled && !isSolid && styles.labelDisabled,
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

const solidDisabled = {
  primary: { backgroundColor: colors.primaryDisabled },
  info: { backgroundColor: colors.infoDisabled },
  warning: { backgroundColor: colors.warningDisabled },
} as const;

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  primary: { backgroundColor: colors.primary },
  outline: { backgroundColor: colors.background, borderColor: colors.primary },
  danger: { backgroundColor: colors.background, borderColor: colors.danger },
  pressed: { opacity: 0.8 },
  info: { backgroundColor: colors.info },
  warning: { backgroundColor: colors.warning },
  disabled: { borderColor: colors.disabled },
  label: { fontSize: 16, fontWeight: '600' },
  labelOnPrimary: { color: colors.onPrimary },
  labelOutline: { color: colors.primary },
  labelDanger: { color: colors.danger },
  labelDisabled: { color: colors.disabled },
});
