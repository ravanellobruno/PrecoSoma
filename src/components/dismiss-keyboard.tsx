import type { ReactNode } from 'react';
import { Keyboard, Pressable, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Closes the keyboard (which also closes autocomplete suggestions, as the field loses focus) on a
 * tap anywhere inside it that no button or field takes. Without it a field stays focused when
 * tapping around it.
 */
export function DismissKeyboard({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <Pressable accessible={false} style={style} onPress={Keyboard.dismiss}>
      {children}
    </Pressable>
  );
}
