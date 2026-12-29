import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button } from '@/components/button';
import { fadeIn, motionFill } from '@/components/motion';
import { colors, radius } from '@/theme';

type Props = {
  title: string;
  onConfirm: () => void;
  onClose: () => void;
};

/**
 * Short yes/no question. Shorter than the system's `Alert`, whose height cannot be changed.
 * Render it only while open.
 */
export function ConfirmDialog({ title, onConfirm, onClose }: Props) {
  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={fadeIn} style={motionFill}>
        <View style={styles.backdrop}>
          <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <View style={styles.actions}>
              <Button label="Não" variant="outline" onPress={onClose} style={styles.button} />
              <Button
                label="Sim"
                onPress={() => {
                  onClose();
                  onConfirm();
                }}
                style={styles.button}
              />
            </View>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  dialog: {
    width: '100%',
    maxWidth: 320,
    gap: 14,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
  },
  title: { fontSize: 18, fontWeight: '600', textAlign: 'center', color: colors.text },
  actions: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, minHeight: 44 },
});
