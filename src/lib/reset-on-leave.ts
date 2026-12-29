import { useRoute } from 'expo-router';
import { useEffect } from 'react';

// The drawer keeps its screens mounted, so what was chosen in them (filters, order, page) would
// still be there on the next visit. Each screen registers here how to start over.
const resets = new Map<string, () => void>();
let currentScreen: string | null = null;

/**
 * Called by the drawer whenever one of its screens gets focus. The screen left behind starts
 * over right then, while out of sight, so nothing changes in front of the user on the next visit.
 * Coming back from a screen opened on top (a purchase) focuses the same one: nothing is reset.
 */
export function handleDrawerFocus(screen: string) {
  if (currentScreen !== null && currentScreen !== screen) resets.get(currentScreen)?.();
  currentScreen = screen;
}

/** Runs `reset` when the user goes from this drawer screen to another one of the drawer. */
export function useResetOnLeave(reset: () => void) {
  const { name } = useRoute();
  useEffect(() => {
    resets.set(name, reset);
    return () => {
      resets.delete(name);
    };
  }, [name, reset]);
}
