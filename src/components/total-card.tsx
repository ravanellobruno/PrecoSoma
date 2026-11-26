import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatCents, pluralize } from '@/lib/format';
import { colors, radius } from '@/theme';

type Props = {
  totalCents: number;
  itemCount: number;
  /** Shown at the top right, next to the total (e.g. the "Finalizar" button). */
  action?: ReactNode;
  onClear?: () => void;
};

export function TotalCard({ totalCents, itemCount, action, onClear }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={styles.label}>Total da compra</Text>
          <View style={styles.valueRow}>
            <Text style={styles.value} adjustsFontSizeToFit numberOfLines={1}>
              {formatCents(totalCents)}
            </Text>
            <Text style={styles.count} numberOfLines={1}>
              {pluralize(itemCount, 'item', 'itens')}
            </Text>
          </View>
        </View>
        {action}
      </View>
      {onClear && itemCount > 0 && (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={onClear}
          style={styles.clearButton}>
          <Text style={styles.clearLink}>Limpar itens</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 2,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  info: { flex: 1, gap: 2 },
  label: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  value: {
    flexShrink: 1,
    fontSize: 22,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  count: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  clearButton: { alignSelf: 'flex-start' },
  clearLink: { fontSize: 14, fontWeight: '600', color: colors.danger },
});
