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
  /** Everything side by side, with just "Total:" before the value. */
  singleLine?: boolean;
};

export function TotalCard({ totalCents, itemCount, action, onClear, singleLine }: Props) {
  const clear = onClear && itemCount > 0 && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Limpar itens"
      hitSlop={8}
      onPress={onClear}
      style={!singleLine && styles.clearButton}>
      {/* Shorter on a single line, where the total needs the room. */}
      <Text style={styles.clearLink}>{singleLine ? 'Limpar' : 'Limpar itens'}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.card, singleLine && styles.cardSingleLine]}>
      <View style={styles.row}>
        <View style={styles.info}>
          {!singleLine && <Text style={styles.label}>Total da compra</Text>}
          <View style={[styles.valueRow, singleLine && styles.valueRowSingleLine]}>
            {singleLine && <Text style={styles.inlineLabel}>Total:</Text>}
            <Text
              accessibilityLabel={`Total da compra: ${formatCents(totalCents)}`}
              style={styles.value}
              adjustsFontSizeToFit
              numberOfLines={1}>
              {formatCents(totalCents)}
            </Text>
            {singleLine && (
              <Text accessible={false} style={styles.slash}>
                /
              </Text>
            )}
            <Text style={styles.count} numberOfLines={1}>
              {pluralize(itemCount, 'item', 'itens')}
            </Text>
          </View>
        </View>
        {singleLine && clear}
        {action}
      </View>
      {!singleLine && clear}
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
  cardSingleLine: { paddingHorizontal: 12, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  info: { flex: 1, gap: 2 },
  label: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  // Closer together, to leave the total more room.
  valueRowSingleLine: { gap: 6 },
  inlineLabel: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  value: {
    flexShrink: 1,
    fontSize: 22,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  count: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  slash: { fontSize: 16, color: colors.textSecondary },
  clearButton: { alignSelf: 'flex-start' },
  clearLink: { fontSize: 14, fontWeight: '600', color: colors.danger },
});
