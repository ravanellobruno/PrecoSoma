import { useFocusEffect } from 'expo-router';
import { useCallback, type RefObject } from 'react';
import type { FlatList, ScrollViewInstance } from 'react-native';

/**
 * Opens the screen scrolled to the top on every visit. The drawer keeps its screens mounted, so
 * without this they come back scrolled to where they were left.
 */
export function useScrollToTopOnFocus<T>(ref: RefObject<FlatList<T> | ScrollViewInstance | null>) {
  useFocusEffect(
    useCallback(() => {
      const list = ref.current;
      if (list === null) return;
      if ('scrollToOffset' in list) list.scrollToOffset({ offset: 0, animated: false });
      else list.scrollTo({ y: 0, animated: false });
    }, [ref]),
  );
}
