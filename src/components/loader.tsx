import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';

/**
 * A circular spinner, centered in the space it gets, and nothing else: it stands in for a list
 * until the list has loaded completely.
 */
export function Loader({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.loader, style]}>
      <ActivityIndicator accessibilityLabel="Carregando" size="large" color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 64 },
});
