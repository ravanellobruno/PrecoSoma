import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AutocompleteInput,
  PRODUCTS,
  Suggestions,
  useAutocomplete,
} from '@/components/autocomplete';
import { Button } from '@/components/button';
import { PriceInput } from '@/components/price-input';
import { formatCents } from '@/lib/format';
import { colors, radius } from '@/theme';

const MAX_QUANTITY = 999;
const MAX_DESCRIPTION_LENGTH = 80;
// Time for the camera screen to finish closing before the price field takes focus.
const FOCUS_DELAY_MS = 450;
// Text recognition runs on-device and is only available on iOS/Android.
const CAN_SCAN = Platform.OS !== 'web';

export type NewItem = { description: string | null; priceCents: number; quantity: number };

type Props = {
  /** Purchase the camera screen hands scanned items back to; omitted for the one in progress. */
  scanPurchaseId?: number;
  /** Set by the camera screen to hand over to typing ("Digitar preço"); changes on every use. */
  focusPrice?: string;
  onAdd: (item: NewItem) => void | Promise<void>;
};

export function AddItemForm({ scanPurchaseId, focusPrice, onAdd }: Props) {
  const insets = useSafeAreaInsets();
  const priceInput = useRef<TextInputInstance>(null);

  const [priceCents, setPriceCents] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [description, setDescription] = useState('');
  const autocomplete = useAutocomplete(description, setDescription, PRODUCTS);

  useEffect(() => {
    if (!focusPrice) return;
    // The camera screen is still sliding away for a moment; focusing before that is ignored.
    const timer = setTimeout(() => priceInput.current?.focus(), FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [focusPrice]);

  const lineTotal = priceCents * quantity;
  // A price or just a description is enough: the price can be filled in later by editing it.
  const canAdd = priceCents > 0 || description.trim() !== '';

  async function handleAdd() {
    if (!canAdd) return;
    await onAdd({ description: description.trim() || null, priceCents, quantity });
    setPriceCents(0);
    setQuantity(1);
    setDescription('');
  }

  return (
    <View style={[styles.form, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.formRow}>
        {CAN_SCAN && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Escanear preço"
            style={({ pressed }) => [styles.scanButton, pressed && styles.scanButtonPressed]}
            onPress={() =>
              router.push({
                pathname: '/scan',
                params:
                  scanPurchaseId === undefined ? undefined : { purchaseId: String(scanPurchaseId) },
              })
            }>
            <Image
              source={require('../../assets/images/scanner.png')}
              tintColor={colors.primary}
              style={styles.scanIcon}
              contentFit="contain"
            />
          </Pressable>
        )}
        <PriceInput
          ref={priceInput}
          accessibilityLabel="Preço"
          style={[styles.input, styles.priceInput]}
          cents={priceCents}
          onChangeCents={setPriceCents}
        />
        <View style={styles.stepper}>
          <Pressable
            accessibilityLabel="Diminuir quantidade"
            style={styles.stepperButton}
            onPress={() => setQuantity((q) => Math.max(1, q - 1))}>
            <Text style={styles.stepperText}>−</Text>
          </Pressable>
          <Text style={styles.quantity}>{quantity}</Text>
          <Pressable
            accessibilityLabel="Aumentar quantidade"
            style={styles.stepperButton}
            onPress={() => setQuantity((q) => Math.min(MAX_QUANTITY, q + 1))}>
            <Text style={styles.stepperText}>+</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.formRow}>
        <AutocompleteInput
          accessibilityLabel="Descrição"
          style={styles.descriptionBox}
          inputStyle={styles.descriptionInput}
          placeholder="Descrição (opcional)"
          value={description}
          onChangeText={setDescription}
          {...autocomplete.inputProps}
          open={autocomplete.suggestions.length > 0}
          listProps={autocomplete.listProps}
          onClear={() => setDescription('')}
          maxLength={MAX_DESCRIPTION_LENGTH}
          onSubmitEditing={handleAdd}
        />
        <Button
          label={priceCents > 0 ? `Adicionar · ${formatCents(lineTotal)}` : 'Adicionar'}
          disabled={!canAdd}
          onPress={handleAdd}
        />
      </View>
      {/* Below the description, lined up with its left edge; wider so longer names fit. */}
      <Suggestions
        suggestions={autocomplete.suggestions}
        loading={autocomplete.loading}
        onChoose={autocomplete.choose}
        style={styles.suggestions}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Gives up height (only the suggestions shrink) when the keyboard leaves too little room.
  form: {
    flexShrink: 1,
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  formRow: { flexDirection: 'row', gap: 10 },
  input: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontSize: 16,
    color: colors.text,
  },
  scanButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  scanButtonPressed: { opacity: 0.7 },
  scanIcon: { width: 40, height: 40 },
  descriptionBox: { flex: 1, minWidth: 0, height: 48, paddingHorizontal: 14 },
  descriptionInput: { fontSize: 16 },
  suggestions: { width: '75%', alignSelf: 'flex-start' },
  priceInput: { flex: 1, fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stepperButton: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  stepperText: { fontSize: 24, color: colors.primary, fontWeight: '600' },
  quantity: {
    minWidth: 32,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
