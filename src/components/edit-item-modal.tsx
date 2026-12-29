import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  openFieldStyle,
  PRODUCTS,
  SavedListButton,
  Suggestions,
  useAutocomplete,
} from '@/components/autocomplete';
import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { PriceInput } from '@/components/price-input';
import { fadeIn, motionFill, slideUp } from '@/components/motion';
import type { Item, NewItemFields } from '@/db';
import { formatCents } from '@/lib/format';
import { colors, radius } from '@/theme';

const MAX_QUANTITY = 999;

type Props = {
  item: Item;
  onSave: (changes: NewItemFields) => Promise<void>;
  onClose: () => void;
};

/** Edits the price, quantity and description of an item already added to a purchase. */
export function EditItemModal({ item, onSave, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [priceCents, setPriceCents] = useState(item.price_cents);
  // The typed text; may be empty while typing, and counts as 1 then.
  const [quantityText, setQuantityText] = useState(String(item.quantity));
  const [quantityFocused, setQuantityFocused] = useState(false);
  // Sold by weight (por kg): the price is what was paid, so the quantity is always 1.
  const [byWeight, setByWeight] = useState(item.by_weight === 1);
  const quantity = byWeight ? 1 : Math.min(MAX_QUANTITY, Math.max(1, Number(quantityText) || 1));
  const [description, setDescription] = useState(item.description ?? '');
  const autocomplete = useAutocomplete(description, setDescription, PRODUCTS);
  const descriptionOpen = autocomplete.suggestions.length > 0;
  const [saving, setSaving] = useState(false);

  // Same rule as adding: a price or just a description.
  const canSave = priceCents > 0 || description.trim() !== '';

  function changeQuantity(text: string) {
    setQuantityText(text.replace(/\D/g, '').slice(0, String(MAX_QUANTITY).length));
  }

  function stepQuantity(delta: number) {
    setQuantityText(String(Math.min(MAX_QUANTITY, Math.max(1, quantity + delta))));
  }

  async function handleSave() {
    if (saving || !canSave) return;
    setSaving(true);
    try {
      await onSave({ description: description.trim() || null, priceCents, quantity, byWeight });
    } catch {
      setSaving(false);
      Alert.alert('Não foi possível salvar o item', 'Tente de novo.');
    }
  }

  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={fadeIn} style={motionFill}>
        <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
          <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View entering={slideUp}>
            <DismissKeyboard style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <Text style={styles.title}>Editar item</Text>

              <Text style={styles.fieldLabel}>Preço</Text>
              <View style={styles.field}>
                <PriceInput
                  accessibilityLabel="Preço"
                  style={styles.input}
                  cents={priceCents}
                  onChangeCents={setPriceCents}
                />
              </View>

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
                  <Checkbox checked={byWeight} onPress={() => {}} label="Sem quantidade" />
                </View>
                <Text style={styles.weightLabel}>Sem quantidade</Text>
              </Pressable>

              {!byWeight && (
                <>
                  <Text style={styles.fieldLabel}>Quantidade</Text>
                  <View style={styles.stepper}>
                    <Pressable
                      accessibilityLabel="Diminuir quantidade"
                      style={styles.stepperButton}
                      onPress={() => stepQuantity(-1)}>
                      <Text style={styles.stepperText}>−</Text>
                    </Pressable>
                    <TextInput
                      accessibilityLabel="Quantidade"
                      style={[styles.quantity, quantityFocused && openFieldStyle]}
                      value={quantityText}
                      onChangeText={changeQuantity}
                      onFocus={() => setQuantityFocused(true)}
                      onBlur={() => {
                        setQuantityFocused(false);
                        // An empty or zero quantity goes back to a valid one.
                        setQuantityText(String(quantity));
                      }}
                      keyboardType="number-pad"
                      selectTextOnFocus
                      maxLength={String(MAX_QUANTITY).length}
                      returnKeyType="done"
                    />
                    <Pressable
                      accessibilityLabel="Aumentar quantidade"
                      style={styles.stepperButton}
                      onPress={() => stepQuantity(1)}>
                      <Text style={styles.stepperText}>+</Text>
                    </Pressable>
                  </View>
                </>
              )}

              <Text style={styles.fieldLabel}>Descrição</Text>
              <View style={[styles.field, descriptionOpen && openFieldStyle]}>
                <TextInput
                  accessibilityLabel="Descrição"
                  style={styles.input}
                  placeholder="Descrição (opcional)"
                  placeholderTextColor={colors.textSecondary}
                  value={description}
                  onChangeText={setDescription}
                  {...autocomplete.inputProps}
                  maxLength={80}
                  autoCorrect={false}
                  returnKeyType="done"
                />
                {description.length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Apagar descrição"
                    hitSlop={8}
                    onPress={() => setDescription('')}>
                    <SymbolView
                      name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                      tintColor={colors.disabled}
                      size={22}
                    />
                  </Pressable>
                )}
                <SavedListButton {...autocomplete.listProps} />
              </View>
              <Suggestions suggestions={autocomplete.suggestions} loading={autocomplete.loading} onChoose={autocomplete.choose} />

              <View style={styles.actions}>
                <Button label="Cancelar" variant="outline" onPress={onClose} style={styles.action} />
                <Button
                  label={`Salvar · ${formatCents(priceCents * quantity)}`}
                  disabled={saving || !canSave}
                  onPress={handleSave}
                  style={styles.action}
                />
              </View>
            </DismissKeyboard>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 20,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.background,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  weightLabel: { fontSize: 15, color: colors.text },
  passThrough: { pointerEvents: 'none' },
  fieldLabel: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, height: '100%', fontSize: 16, color: colors.text },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stepperButton: { width: 48, height: 46, alignItems: 'center', justifyContent: 'center' },
  stepperText: { fontSize: 24, color: colors.primary, fontWeight: '600' },
  // Its own box inside the stepper, so it reads as a field that can be typed in.
  quantity: {
    width: 64,
    height: 36,
    paddingVertical: 0,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.disabled,
    backgroundColor: colors.background,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  actions: { flexDirection: 'row', gap: 10, paddingTop: 6 },
  action: { flex: 1 },
});
