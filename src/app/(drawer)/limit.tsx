import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import type { NavigationProp } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { PriceInput } from '@/components/price-input';
import {
  getSpendingLimit,
  getSpendingLimitSync,
  setSpendingLimit,
  type SpendingLimit,
} from '@/db';
import { colors, radius } from '@/theme';

/**
 * How much a purchase may reach before the purchase screen warns about it. Opened from that
 * warning ("Aumentar saldo") with `from=purchase`, saving goes straight back to the purchase.
 */
export default function LimitScreen() {
  const db = useSQLiteContext();
  const navigation = useNavigation<NavigationProp<{ limit: { from?: string } }, 'limit'>>();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromPurchase = from === 'purchase';

  // Read synchronously, so the screen mounts once and complete (see `getCurrentPurchaseSync`).
  const [saved, setSaved] = useState<SpendingLimit>(() => getSpendingLimitSync(db));
  const [cents, setCents] = useState(saved.cents);
  const [alert, setAlert] = useState(saved.alert);
  const [justSaved, setJustSaved] = useState(false);
  // The first focus comes right after the synchronous read; reloading then would only render again.
  const justMounted = useRef(true);

  useFocusEffect(
    useCallback(() => {
      // Opening it from the menu later must not offer to go back to the purchase.
      const clearFrom = () => navigation.setParams({ from: undefined });
      if (justMounted.current) {
        justMounted.current = false;
        return clearFrom;
      }
      getSpendingLimit(db).then((limit) => {
        setSaved(limit);
        setCents(limit.cents);
        setAlert(limit.alert);
        setJustSaved(false);
      });
      return clearFrom;
    }, [db, navigation]),
  );

  const changed = cents !== saved.cents || alert !== saved.alert;

  async function handleSave() {
    const limit = { cents, alert };
    await setSpendingLimit(db, limit);
    setSaved(limit);
    if (fromPurchase) {
      router.navigate('/');
      return;
    }
    setJustSaved(true);
  }

  return (
    <DismissKeyboard style={styles.screen}>
      <Text style={styles.label}>Limite por compra</Text>
      <PriceInput
        accessibilityLabel="Limite por compra"
        style={styles.input}
        cents={cents}
        onChangeCents={(value) => {
          setCents(value);
          setJustSaved(false);
        }}
      />

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={styles.switchLabel}>Avisar ao chegar no limite</Text>
          <Text style={styles.hint}>
            Um alerta aparece quando o total da compra atinge o limite. Ele não impede de continuar
            comprando.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Avisar ao chegar no limite"
          value={alert}
          onValueChange={(value) => {
            setAlert(value);
            setJustSaved(false);
          }}
          trackColor={{ true: colors.primary, false: colors.disabled }}
          thumbColor={colors.onPrimary}
        />
      </View>
      {alert && cents === 0 && (
        <Text style={styles.warning}>Defina um valor acima de R$ 0,00 para receber o aviso.</Text>
      )}

      <Button
        label={fromPurchase ? 'Salvar e voltar para a compra' : 'Salvar'}
        disabled={!changed && !fromPurchase}
        onPress={handleSave}
        style={styles.save}
      />
      {justSaved && <Text style={styles.saved}>Limite salvo.</Text>}
    </DismissKeyboard>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 10, padding: 16, backgroundColor: colors.background },
  label: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  input: {
    height: 56,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontSize: 24,
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  switchText: { flex: 1, gap: 2 },
  switchLabel: { fontSize: 16, fontWeight: '500', color: colors.text },
  hint: { fontSize: 14, color: colors.textSecondary },
  warning: { fontSize: 14, color: colors.warning },
  save: { marginTop: 10 },
  saved: { fontSize: 14, fontWeight: '500', color: colors.primary, textAlign: 'center' },
});
