import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/theme';

/** A titled group of statistics, in a card. */
export function StatSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

/**
 * Small box with one number, for a grid of them; `up` shows it in red (e.g. a price rise), and
 * `detail` explains it in a smaller line below.
 */
export function StatTile({
  label,
  value,
  tone,
  detail,
  narrow,
}: {
  label: string;
  value: string;
  tone?: 'up' | 'down';
  detail?: string;
  /** Fits three in a row instead of two. */
  narrow?: boolean;
}) {
  return (
    <View style={[styles.tile, narrow && styles.tileNarrow]}>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[styles.tileValue, tone === 'up' && styles.up, tone === 'down' && styles.down]}
        numberOfLines={1}
        adjustsFontSizeToFit>
        {value}
      </Text>
      {detail && <Text style={styles.tileDetail}>{detail}</Text>}
    </View>
  );
}

export function StatTiles({ children }: { children: ReactNode }) {
  return <View style={styles.tiles}>{children}</View>;
}

type RowProps = {
  /** Small text above the title. */
  label?: string;
  /** Main text, e.g. a product or what the statistic is. */
  title: string;
  /** Shows the title in green and a little smaller: for one that names the statistic. */
  titleAsHeading?: boolean;
  /** Under the title, e.g. "12 compras"; may have several lines. */
  detail?: string;
  /** On the right, highlighted, e.g. a total. */
  value?: string;
  valueTone?: 'up' | 'down';
  /** Under the value, smaller and in the same color, e.g. "+R$ 1,27" under "+37%". */
  valueDetail?: string;
  /** Makes the row a button, with an arrow. */
  onPress?: () => void;
  /** Hides the line above it: for the first row of a card. */
  first?: boolean;
};

/** One statistic in a card: what it is, its answer and, optionally, a link to see more. */
export function StatRow({
  label,
  title,
  titleAsHeading,
  detail,
  value,
  valueTone,
  valueDetail,
  onPress,
  first,
}: RowProps) {
  const tone = [valueTone === 'up' && styles.up, valueTone === 'down' && styles.down];
  const content = (
    <>
      <View style={styles.rowText}>
        {label && <Text style={styles.rowLabel}>{label}</Text>}
        <Text style={[styles.rowTitle, titleAsHeading && styles.rowHeading]} numberOfLines={2}>
          {title}
        </Text>
        {detail && <Text style={styles.rowDetail}>{detail}</Text>}
      </View>
      {value && (
        <View style={styles.rowValues}>
          <Text style={[styles.rowValue, tone]}>{value}</Text>
          {valueDetail && <Text style={[styles.rowValueDetail, tone]}>{valueDetail}</Text>}
        </View>
      )}
      {onPress && (
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          tintColor={colors.textSecondary}
          size={18}
        />
      )}
    </>
  );

  const style = [styles.row, !first && styles.rowDivider];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [style, pressed && styles.pressed]}
      onPress={onPress}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: 2,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  tileNarrow: { flexBasis: '28%', paddingHorizontal: 10 },
  tileLabel: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  tileDetail: { fontSize: 13, color: colors.textSecondary },
  tileValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { opacity: 0.7 },
  rowText: { flex: 1, gap: 1 },
  rowLabel: { fontSize: 13, color: colors.textSecondary },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  rowHeading: { fontSize: 15, color: colors.primary },
  rowDetail: { fontSize: 13, color: colors.textSecondary },
  rowValues: { alignItems: 'flex-end', gap: 1 },
  rowValueDetail: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  rowValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  up: { color: colors.danger },
  down: { color: colors.primary },
});
