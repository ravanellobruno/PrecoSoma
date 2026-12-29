import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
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
import { Checkbox } from '@/components/checkbox';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { PriceInput } from '@/components/price-input';
import type { NewItemFields } from '@/db';
import { formatCents } from '@/lib/format';
import { colors, radius } from '@/theme';

const MAX_QUANTITY = 999;
const MAX_DESCRIPTION_LENGTH = 80;
// Time for the camera screen to finish closing before the price field takes focus.
const FOCUS_DELAY_MS = 450;
// Text recognition runs on-device and is only available on iOS/Android.
const CAN_SCAN = Platform.OS !== 'web';
// Space between the suggestions and the description field below them.
const SUGGESTIONS_GAP = 6;

export type NewItem = NewItemFields;

type Props = {
  /** Purchase the camera screen hands scanned items back to; omitted for the one in progress. */
  scanPurchaseId?: number;
  /** Set by the camera screen to hand over to typing ("Digitar preço"); changes on every use. */
  focusPrice?: string;
  /** Called right before the camera screen opens. */
  onOpenCamera?: () => void;
  onAdd: (item: NewItem) => void | Promise<void>;
};

/**
 * The form pinned at the bottom of a screen. Render it after the rest of the content, in a view
 * that fills the screen and has no padding: its description suggestions float over that whole
 * view (a parent's padding would push them behind the keyboard).
 */
export function AddItemForm({ scanPurchaseId, focusPrice, onOpenCamera, onAdd }: Props) {
  const insets = useSafeAreaInsets();
  const priceInput = useRef<TextInputInstance>(null);

  const [priceCents, setPriceCents] = useState(0);
  const [quantity, setQuantity] = useState(1);
  // "Sem quantidade" (e.g. sold by weight): the price typed is what was paid, so no quantity.
  const [byWeight, setByWeight] = useState(false);
  const [description, setDescription] = useState('');
  const autocomplete = useAutocomplete(description, setDescription, PRODUCTS);
  const [descriptionRowHeight, setDescriptionRowHeight] = useState(48);

  useEffect(() => {
    if (!focusPrice) return;
    // The camera screen is still sliding away for a moment; focusing before that is ignored.
    const timer = setTimeout(() => priceInput.current?.focus(), FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [focusPrice]);

  const lineTotal = byWeight ? priceCents : priceCents * quantity;
  // A price or just a description is enough: the price can be filled in later by editing it.
  const canAdd = priceCents > 0 || description.trim() !== '';

  async function handleAdd() {
    if (!canAdd) return;
    // Closed right away, whichever field was being typed in, so the item added is in sight.
    Keyboard.dismiss();
    await onAdd({
      description: description.trim() || null,
      priceCents,
      quantity: byWeight ? 1 : quantity,
      byWeight,
    });
    setPriceCents(0);
    setQuantity(1);
    setByWeight(false);
    setDescription('');
  }

  const paddingBottom = Math.max(insets.bottom, 12);
  const suggestionsOpen = autocomplete.suggestions.length > 0 || autocomplete.loading;

  return (
    <>
      <DismissKeyboard>
        <View style={[styles.form, { paddingBottom }]}>
          {/* The whole row toggles; the box itself only shows the state. */}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="Sem quantidade"
            accessibilityHint="O preço é o total pago"
            accessibilityState={{ checked: byWeight }}
            hitSlop={8}
            style={styles.weightRow}
            onPress={() => setByWeight((w) => !w)}>
            <View style={styles.passThrough}>
              <Checkbox checked={byWeight} onPress={() => {}} label="Sem quantidade" size="small" />
            </View>
            <Text style={styles.weightLabel}>Sem quantidade</Text>
          </Pressable>
          <View style={styles.formRow}>
            {CAN_SCAN && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Escanear preço"
                style={({ pressed }) => [styles.scanButton, pressed && styles.scanButtonPressed]}
                onPress={() => {
                  onOpenCamera?.();
                  router.push({
                    pathname: '/scan',
                    params:
                      scanPurchaseId === undefined ? undefined : { purchaseId: String(scanPurchaseId) },
                  });
                }}>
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
            {!byWeight && (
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
            )}
          </View>
          <View
            style={styles.formRow}
            onLayout={(e) => setDescriptionRowHeight(e.nativeEvent.layout.height)}>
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
        </View>
      </DismissKeyboard>

      {/* Opens upward from the description, over the list and the fields above it: with the
          keyboard up those fields take most of the room left, so in the layout the suggestions
          would be squeezed. Lined up with the description's left edge; wider so longer names
          fit. */}
      {suggestionsOpen && (
        <View
          style={[
            styles.suggestionsLayer,
            { paddingBottom: paddingBottom + descriptionRowHeight + SUGGESTIONS_GAP },
          ]}>
          <Suggestions
            suggestions={autocomplete.suggestions}
            loading={autocomplete.loading}
            onChoose={autocomplete.choose}
            style={styles.suggestions}
          />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  form: {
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
  // Covers the screen so the suggestions lie inside their parent's bounds (on Android a tap
  // outside them never reaches the suggestions); taps elsewhere go through to what is below.
  suggestionsLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-end',
    paddingTop: 8,
    paddingHorizontal: 16,
    pointerEvents: 'box-none',
  },
  suggestions: {
    width: '75%',
    alignSelf: 'flex-start',
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)',
  },
  priceInput: { flex: 1, fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Right-aligned, above the quantity stepper it hides.
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-end' },
  weightLabel: { fontSize: 14, color: colors.textSecondary },
  passThrough: { pointerEvents: 'none' },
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
