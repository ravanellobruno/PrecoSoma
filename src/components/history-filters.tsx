import { SymbolView } from 'expo-symbols';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { DismissKeyboard } from '@/components/dismiss-keyboard';
import { DateField } from '@/components/date-field';
import {
  AutocompleteInput,
  CATEGORIES,
  PLACES,
  PRODUCTS,
  Suggestions,
  useAutocomplete,
} from '@/components/autocomplete';
import { fadeIn, motionFill, slideUp } from '@/components/motion';
import { TextField } from '@/components/text-field';
import { pluralize } from '@/lib/format';
import { startOfDay } from '@/lib/history-list';
import { colors, radius } from '@/theme';

export type Filters = {
  /** Start of the first and last days of the range; null leaves that end open. */
  from: number | null;
  to: number | null;
  place: string;
  category: string;
  /** Text of the purchase's name. */
  name: string;
  /** Text of a product: keeps the purchases with an item described with it. */
  product: string;
};

export const NO_FILTERS: Filters = {
  from: null,
  to: null,
  place: '',
  category: '',
  name: '',
  product: '',
};

/** How many of the filters are in use: the period counts as one. */
export function countFilters({ from, to, place, category, name, product }: Filters): number {
  return (
    (from !== null || to !== null ? 1 : 0) +
    (place.trim() !== '' ? 1 : 0) +
    (category.trim() !== '' ? 1 : 0) +
    (name.trim() !== '' ? 1 : 0) +
    (product.trim() !== '' ? 1 : 0)
  );
}

/** Opens the filters; highlighted, with their count, while any is in use. */
export function FiltersButton({ filters, onPress }: { filters: Filters; onPress: () => void }) {
  const count = countFilters(filters);
  const active = count > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? `Filtros, ${count} em uso` : 'Filtros'}
      style={({ pressed }) => [
        styles.filtersButton,
        active && styles.filtersButtonActive,
        pressed && styles.pressed,
      ]}
      onPress={onPress}>
      <SymbolView
        name={{
          ios: 'line.3.horizontal.decrease',
          android: 'filter_list',
          web: 'filter_list',
        }}
        tintColor={active ? colors.primary : colors.textSecondary}
        size={16}
      />
      <Text style={[styles.filtersText, active && styles.filtersTextActive]}>
        {active ? `Filtros · ${count}` : 'Filtros'}
      </Text>
    </Pressable>
  );
}

type Props = {
  filters: Filters;
  /** Applied right away, so the list behind is always up to date. */
  onChange: (filters: Filters) => void;
  /** Purchases left with the current filters. */
  resultCount: number;
  onClose: () => void;
};

export function HistoryFiltersModal({ filters, onChange, resultCount, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const set = (changes: Partial<Filters>) => onChange({ ...filters, ...changes });
  const changePlace = (place: string) => set({ place });
  const autocomplete = useAutocomplete(filters.place, changePlace, PLACES);
  const changeCategory = (category: string) => set({ category });
  const categoryAutocomplete = useAutocomplete(filters.category, changeCategory, CATEGORIES);
  const changeProduct = (product: string) => set({ product });
  const productAutocomplete = useAutocomplete(filters.product, changeProduct, PRODUCTS);

  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={fadeIn} style={motionFill}>
        <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
          <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View entering={slideUp}>
            <DismissKeyboard style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <Text style={styles.title}>Filtros</Text>

              <Text style={styles.fieldLabel}>Nome da compra</Text>
              <TextField
                accessibilityLabel="Filtrar por nome da compra"
                style={styles.placeBox}
                inputStyle={styles.placeInput}
                value={filters.name}
                onChangeText={(name) => set({ name })}
                placeholder="Nome da compra"
              />

              <Text style={styles.fieldLabel}>Período</Text>
              <View style={styles.row}>
                <RangeField
                  label="De"
                  value={filters.from}
                  onChange={(from) => set({ from })}
                  maximumDate={filters.to}
                />
                <RangeField
                  label="Até"
                  value={filters.to}
                  onChange={(to) => set({ to })}
                  minimumDate={filters.from}
                />
              </View>

              {/* Side by side, so the sheet stays short enough to fit above the keyboard. */}
              <View style={styles.row}>
                <View style={styles.column}>
                  <Text style={styles.fieldLabel}>Local</Text>
                  <AutocompleteInput
                    accessibilityLabel="Filtrar por local da compra"
                    style={styles.placeBox}
                    inputStyle={styles.placeInput}
                    value={filters.place}
                    onChangeText={changePlace}
                    {...autocomplete.inputProps}
                    open={autocomplete.suggestions.length > 0}
                    listProps={autocomplete.listProps}
                    onClear={() => changePlace('')}
                    placeholder="Local"
                  />
                </View>
                <View style={styles.column}>
                  <Text style={styles.fieldLabel}>Categoria</Text>
                  <AutocompleteInput
                    accessibilityLabel="Filtrar por categoria da compra"
                    style={styles.placeBox}
                    inputStyle={styles.placeInput}
                    value={filters.category}
                    onChangeText={changeCategory}
                    {...categoryAutocomplete.inputProps}
                    open={categoryAutocomplete.suggestions.length > 0}
                    listProps={categoryAutocomplete.listProps}
                    onClear={() => changeCategory('')}
                    placeholder="Categoria"
                  />
                </View>
              </View>
              <Suggestions
                suggestions={autocomplete.suggestions}
                loading={autocomplete.loading}
                onChoose={autocomplete.choose}
              />
              <Suggestions
                suggestions={categoryAutocomplete.suggestions}
                loading={categoryAutocomplete.loading}
                onChoose={categoryAutocomplete.choose}
              />

              <Text style={styles.fieldLabel}>Produto</Text>
              <AutocompleteInput
                accessibilityLabel="Filtrar por produto"
                style={styles.placeBox}
                inputStyle={styles.placeInput}
                value={filters.product}
                onChangeText={changeProduct}
                {...productAutocomplete.inputProps}
                open={productAutocomplete.suggestions.length > 0}
                listProps={productAutocomplete.listProps}
                onClear={() => changeProduct('')}
                placeholder="Nome do produto"
              />
              <Suggestions
                suggestions={productAutocomplete.suggestions}
                loading={productAutocomplete.loading}
                onChoose={productAutocomplete.choose}
              />

              <View style={styles.actions}>
                <Button
                  label="Limpar"
                  variant="outline"
                  disabled={countFilters(filters) === 0}
                  onPress={() => onChange(NO_FILTERS)}
                  style={styles.action}
                />
                <Button
                  label={`Ver ${pluralize(resultCount, 'compra', 'compras')}`}
                  onPress={onClose}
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

/** One end of a date range ("De" / "Até"), with a button that empties it. */
export function RangeField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  minimumDate?: number | null;
  maximumDate?: number | null;
}) {
  return (
    <View style={styles.rangeField}>
      <Text style={styles.rangeLabel}>{label}</Text>
      <DateField
        accessibilityLabel={`Data ${label === 'De' ? 'inicial' : 'final'}`}
        value={value}
        onChange={(ms) => onChange(startOfDay(ms))}
        onClear={() => onChange(null)}
        placeholder="dd/mm/aaaa"
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        style={styles.rangeInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  filtersButton: {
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
  filtersButtonActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  filtersText: { fontSize: 15, fontWeight: '500', color: colors.text },
  filtersTextActive: { fontWeight: '600', color: colors.primary },
  pressed: { opacity: 0.7 },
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
  fieldLabel: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  row: { flexDirection: 'row', gap: 10 },
  column: { flex: 1, gap: 10 },
  rangeField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rangeLabel: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  rangeInput: { flex: 1, paddingHorizontal: 10 },
  placeBox: { height: 48, paddingHorizontal: 14 },
  placeInput: { fontSize: 16 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  action: { flex: 1 },
});
