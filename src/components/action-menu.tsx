import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { fadeIn, MOTION_MS, motionFill } from '@/components/motion';
import { colors, radius } from '@/theme';

type Action = {
  label: string;
  icon: SymbolViewProps['name'];
  onPress: () => void;
};

type Props = {
  title: string;
  actions: Action[];
  onClose: () => void;
};

/**
 * List of things to do, one per line. For more choices than the system's `Alert` takes (three
 * buttons on Android, "Cancelar" included). Render it only while open.
 */
export function ActionMenu({ title, actions, onClose }: Props) {
  function choose(action: Action) {
    onClose();
    // Once this modal is gone: iOS cannot open a share sheet or an alert over one being closed.
    setTimeout(action.onPress, MOTION_MS);
  }

  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={fadeIn} style={motionFill}>
        <View style={styles.backdrop}>
          <Pressable accessibilityLabel="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={styles.menu}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            {actions.map((action) => (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                onPress={() => choose(action)}>
                <SymbolView name={action.icon} tintColor={colors.primary} size={22} />
                <Text style={styles.label}>{action.label}</Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, styles.cancel, pressed && styles.pressed]}
              onPress={onClose}>
              <Text style={styles.cancelLabel}>Cancelar</Text>
            </Pressable>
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
  menu: {
    width: '100%',
    maxWidth: 360,
    padding: 8,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
  },
  title: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  label: { flex: 1, fontSize: 16, color: colors.text },
  cancel: { justifyContent: 'center' },
  cancelLabel: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
  pressed: { opacity: 0.7 },
});
