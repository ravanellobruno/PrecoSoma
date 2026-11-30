import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

// A load faster than this shows only the blank screen, so the spinner never just flashes.
const SHOW_AFTER_MS = 150;

/**
 * Stands in for a screen until its data has loaded for the first time, so the screen never
 * appears empty and then jumps as the data comes in.
 */
export function LoadingScreen() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.screen}>
      {visible && (
        <ActivityIndicator accessibilityLabel="Carregando" size="large" color={colors.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
