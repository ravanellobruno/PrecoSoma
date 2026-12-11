import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Item } from '@/db';
import { formatCents } from '@/lib/format';
import { colors } from '@/theme';

type Props = {
  item: Item;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function ItemRow({ item, onEdit, onDelete }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.info}>
        {item.description && (
          <Text style={styles.title} numberOfLines={2}>
            {item.description}
          </Text>
        )}
        {/* Without a quantity the price is the total paid, already shown on the right. */}
        {!item.by_weight && (
          <Text style={styles.detail}>
            {`${item.quantity} × ${formatCents(item.price_cents)}`}
          </Text>
        )}
      </View>
      <Text style={styles.subtotal}>{formatCents(item.price_cents * item.quantity)}</Text>
      {onEdit && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Editar item"
          hitSlop={8}
          onPress={onEdit}
          style={styles.action}>
          <SymbolView
            name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
            tintColor={colors.primary}
            size={18}
          />
        </Pressable>
      )}
      {onDelete && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remover item"
          hitSlop={8}
          onPress={onDelete}
          style={styles.action}>
          <Text style={styles.deleteText}>✕</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  info: { flex: 1, gap: 2, paddingLeft: 8 },
  title: { fontSize: 16, fontWeight: '900', color: colors.text },
  // Fixed line heights keep the row as tall as before the font size went up.
  detail: {
    fontSize: 15,
    lineHeight: 17,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  subtotal: {
    fontSize: 17,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  action: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontSize: 16, color: colors.textSecondary },
});
