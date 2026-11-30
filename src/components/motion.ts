import { FadeIn, SlideInDown } from 'react-native-reanimated';

/**
 * Length of the app's transitions. React Native's own Modal animations take their length from
 * the system and feel slow, so modals open with `animationType="none"` and animate their content
 * with these instead (closing is immediate).
 */
export const MOTION_MS = 150;

/** Backdrops and dialogs fading in. */
export const fadeIn = FadeIn.duration(MOTION_MS);

/** Bottom sheets sliding up. */
export const slideUp = SlideInDown.duration(MOTION_MS + 50);

/** Fills the modal, so a backdrop inside it still covers the screen. */
export const motionFill = { flex: 1 } as const;
