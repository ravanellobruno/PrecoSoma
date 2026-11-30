import { SymbolView } from 'expo-symbols';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { DateField } from '@/components/date-field';
import { pluralize } from '@/lib/format';
import { startOfDay } from '@/lib/history-list';
import { colors, radius } from '@/theme';

export type Filters = {
  /** Start of the first and last days of the range; null leaves that end open. */
  from: number | null;
  to: number | null;
  place: string;
};

export const NO_FILTERS: Filters = { from: null, to: null, place: '' };

/** How many of the filters are in use: the period counts as one. */
export function countFilters({ from, to, place }: Filters): number {
  return (from !== null || to !== null ? 1 : 0) + (place.trim() !== '' ? 1 : 0);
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

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <Text style={styles.title}>Filtros</Text>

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

          <Text style={styles.fieldLabel}>Local</Text>
          <View style={styles.inputBox}>
            <TextInput
              accessibilityLabel="Filtrar por local da compra"
              style={styles.input}
              value={filters.place}
              onChangeText={(place) => set({ place })}
              placeholder="Nome do local"
              placeholderTextColor={colors.textSecondary}
              returnKeyType="done"
            />
            {filters.place !== '' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Limpar local"
                hitSlop={8}
                onPress={() => set({ place: '' })}>
                <SymbolView
                  name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                  tintColor={colors.disabled}
                  size={16}
                />
              </Pressable>
            )}
          </View>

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
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function RangeField({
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
  rangeField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rangeLabel: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  rangeInput: { flex: 1, paddingHorizontal: 10 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, height: '100%', fontSize: 16, color: colors.text },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  action: { flex: 1 },
});
