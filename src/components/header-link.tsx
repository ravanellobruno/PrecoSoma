import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';

/** Text link at the right of a screen's header, to jump to another screen. */
export function HeaderLink({
  label,
  href,
  style,
}: {
  label: string;
  href: Href;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={8}
      style={({ pressed }) => [style, pressed && styles.pressed]}
      onPress={() => router.navigate(href)}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 15, fontWeight: '600', color: colors.primary },
  pressed: { opacity: 0.7 },
});
