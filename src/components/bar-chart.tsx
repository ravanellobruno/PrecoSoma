import { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { colors } from '@/theme';

export type Bar = {
  key: string;
  /** Under the bar, e.g. the month or the date. */
  label: string;
  value: number;
  /** Above the bar. */
  valueLabel: string;
  /** Lowest values in green, highest in red; plain bars in the primary color. */
  tone?: 'low' | 'high';
};

type Props = {
  bars: Bar[];
  /**
   * Heights start at zero; without it they start a little below the lowest value, so small
   * changes (like a price going from R$ 4,50 to R$ 4,79) stay visible.
   */
  fromZero?: boolean;
  /** Fixed width of each bar's column: the chart then scrolls sideways, showing the last bars. */
  columnWidth?: number;
  accessibilityLabel: string;
};

const BAR_AREA = 120;

/** Simple vertical bar chart made of views, with the value over each bar. */
export function BarChart({ bars, fromZero = false, columnWidth, accessibilityLabel }: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  const values = bars.map((b) => b.value);
  const max = Math.max(...values);
  const min = Math.min(...values);

  function height(value: number): number {
    if (max <= 0) return 0;
    if (fromZero) return (value / max) * BAR_AREA;
    if (max === min) return BAR_AREA;
    return (0.25 + (0.75 * (value - min)) / (max - min)) * BAR_AREA;
  }

  const columns = bars.map((bar) => (
    <View
      key={bar.key}
      style={[styles.column, columnWidth ? { width: columnWidth } : styles.flexColumn]}>
      <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
        {bar.valueLabel}
      </Text>
      <View style={styles.barArea}>
        <View
          style={[
            styles.bar,
            { height: Math.max(2, height(bar.value)) },
            bar.tone === 'low' && styles.low,
            bar.tone === 'high' && styles.high,
          ]}
        />
      </View>
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>
        {bar.label}
      </Text>
    </View>
  ));

  if (!columnWidth) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={styles.row}>
        {columns}
      </View>
    );
  }
  return (
    <ScrollView
      ref={scroll}
      horizontal
      accessible
      accessibilityLabel={accessibilityLabel}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
      {columns}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  column: { alignItems: 'center', gap: 4, paddingHorizontal: 2 },
  flexColumn: { flex: 1 },
  value: { fontSize: 11, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  barArea: { height: BAR_AREA, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: {
    width: '62%',
    maxWidth: 28,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: colors.primary,
  },
  low: { backgroundColor: '#22A35A' },
  high: { backgroundColor: colors.danger },
  label: { fontSize: 11, color: colors.textSecondary },
});
