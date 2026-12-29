import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Select } from '@/components/select';
import { PAGE_SIZE_OPTIONS, type PageSize } from '@/lib/history-list';
import { colors, radius } from '@/theme';

type Props = {
  /** Read by screen readers for the page size, e.g. "Compras por página". */
  pageSizeLabel: string;
  pageSize: PageSize;
  onChangePageSize: (size: PageSize) => void;
  page: number;
  pageCount: number;
  onChangePage: (page: number) => void;
  /** Leaves out "Mostrar", to make room for something beside it. */
  hideLabel?: boolean;
};

/** "Mostrar [size]" plus previous/next buttons while there is more than one page. */
export function Pagination({
  pageSizeLabel,
  pageSize,
  onChangePageSize,
  page,
  pageCount,
  onChangePage,
  hideLabel,
}: Props) {
  return (
    <View style={styles.pagination}>
      {!hideLabel && <Text style={styles.label}>Mostrar</Text>}
      <Select
        label={pageSizeLabel}
        value={pageSize}
        options={PAGE_SIZE_OPTIONS}
        onChange={onChangePageSize}
        style={styles.pageSizeSelect}
      />
      {pageCount > 1 && (
        <View style={styles.pager}>
          <PageButton
            direction="previous"
            disabled={page === 1}
            onPress={() => onChangePage(page - 1)}
          />
          <Text style={styles.pageText}>
            {page} de {pageCount}
          </Text>
          <PageButton
            direction="next"
            disabled={page === pageCount}
            onPress={() => onChangePage(page + 1)}
          />
        </View>
      )}
    </View>
  );
}

function PageButton({
  direction,
  disabled,
  onPress,
}: {
  direction: 'previous' | 'next';
  disabled: boolean;
  onPress: () => void;
}) {
  const previous = direction === 'previous';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={previous ? 'Página anterior' : 'Próxima página'}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [styles.pageButton, pressed && styles.pressed]}
      onPress={onPress}>
      <SymbolView
        name={
          previous
            ? { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }
            : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }
        }
        tintColor={disabled ? colors.disabled : colors.primary}
        size={18}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pagination: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  pageSizeSelect: { width: 106 },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
  pageButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
  pageText: {
    minWidth: 56,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
