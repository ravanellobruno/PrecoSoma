import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { ImportError, pickPurchase, type PurchaseImport } from '@/lib/import-purchase';
import { colors } from '@/theme';

export function alertImportFailed(error: unknown) {
  Alert.alert(
    'Não foi possível importar a compra',
    error instanceof ImportError ? error.message : 'Tente de novo.',
  );
}

/**
 * Text link that picks an exported file (PDF or Excel) and hands over the purchase read from it,
 * to be confirmed and saved. Says why when the file cannot be read.
 */
export function ImportButton({
  onPick,
  style,
}: {
  onPick: (purchase: PurchaseImport) => void;
  style?: StyleProp<ViewStyle>;
}) {
  // While a file is being picked and read, so a second tap does not open another picker.
  const [busy, setBusy] = useState(false);

  async function handlePress() {
    setBusy(true);
    try {
      const purchase = await pickPurchase();
      if (purchase) onPick(purchase);
    } catch (error) {
      alertImportFailed(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Importar compra (PDF ou Excel)"
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      hitSlop={8}
      style={({ pressed }) => [styles.button, (pressed || busy) && styles.pressed, style]}
      onPress={handlePress}>
      <SymbolView
        name={{ ios: 'square.and.arrow.down', android: 'download', web: 'download' }}
        tintColor={colors.primary}
        size={18}
      />
      <Text style={styles.label}>Importar</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  label: { fontSize: 15, fontWeight: '600', color: colors.primary },
  pressed: { opacity: 0.7 },
});
