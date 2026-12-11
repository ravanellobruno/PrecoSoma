import {
  Drawer,
  type DrawerContentComponentProps,
  type DrawerNavigationOptions,
} from 'expo-router/drawer';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LegacyPanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderLink } from '@/components/header-link';
import { colors, radius } from '@/theme';

const LINKS = [
  { name: 'index', label: 'Nova compra' },
  { name: 'history', label: 'Histórico' },
  { name: 'stats', label: 'Estatísticas' },
  { name: 'prices', label: 'Variação de preço' },
  { name: 'places', label: 'Locais' },
  { name: 'products', label: 'Produtos' },
  { name: 'limit', label: 'Limite de gastos' },
] as const;

// The default header is 56–64pt tall; this keeps the title compact so content starts sooner.
const HEADER_HEIGHT = 48;

// Horizontal distance a finger must move before it counts as a swipe on the drawer. While the
// menu is open its swipe-to-close covers the whole screen and starts after 5dp, so a tap on a
// link that drifted slightly was taken as a swipe: the tap was cancelled and the menu stayed open.
const SWIPE_START_DISTANCE = 20;
// The drawer hands over a `Gesture.Pan()` builder, but expo-router types it as gesture-handler
// 3's new `PanGesture`, hence the cast.
const configureDrawerGesture = ((gesture: LegacyPanGesture) =>
  gesture.activeOffsetX([
    -SWIPE_START_DISTANCE,
    SWIPE_START_DISTANCE,
  ])) as unknown as DrawerNavigationOptions['configureGestureHandler'];

export default function DrawerLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Drawer
      // Back goes to the screen seen before, in the order visited (like a browser), instead of
      // always to the first one ("Nova compra").
      backBehavior="fullHistory"
      drawerContent={(props) => <DrawerMenu {...props} />}
      screenOptions={({ navigation, route }) => ({
        // Every screen links to a new purchase; the new purchase itself, to the history.
        headerRight: () =>
          route.name === 'index' ? (
            <HeaderLink label="Histórico" href="/history" style={styles.headerLink} />
          ) : (
            <HeaderLink label="Nova compra" href="/" style={styles.headerLink} />
          ),
        headerLeft: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir menu"
            hitSlop={8}
            style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
            onPress={() => navigation.toggleDrawer()}>
            <SymbolView
              name={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' }}
              tintColor={colors.primary}
              size={32}
            />
          </Pressable>
        ),
        headerStyle: { backgroundColor: colors.background, height: insets.top + HEADER_HEIGHT },
        headerShadowVisible: false,
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.background },
        drawerStyle: { backgroundColor: colors.background },
        // The swipe-to-open strip runs down the left edge, right under the menu button, and a tap
        // with a slight drag there was taken as a swipe: the menu failed to open, or opened and
        // snapped shut. With no strip it opens only from the button; once open, swiping still
        // closes it from anywhere on screen.
        swipeEdgeWidth: 0,
        configureGestureHandler: configureDrawerGesture,
      })}>
      <Drawer.Screen name="index" options={{ title: 'Nova compra' }} />
      <Drawer.Screen name="history" options={{ title: 'Histórico' }} />
      <Drawer.Screen name="stats" options={{ title: 'Estatísticas' }} />
      <Drawer.Screen name="prices" options={{ title: 'Variação de preço' }} />
      <Drawer.Screen name="places" options={{ title: 'Locais de compra' }} />
      <Drawer.Screen name="products" options={{ title: 'Produtos' }} />
      <Drawer.Screen name="limit" options={{ title: 'Limite de gastos' }} />
    </Drawer>
  );
}

function DrawerMenu({ state, navigation }: DrawerContentComponentProps) {
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;

  return (
    <View style={[styles.menu, { paddingTop: insets.top + 20 }]}>
      <Text style={styles.title}>PreçoSoma</Text>
      <View style={styles.links}>
        {LINKS.map((link) => {
          const active = link.name === current;
          return (
            <Pressable
              key={link.name}
              accessibilityRole="link"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.link,
                active && styles.linkActive,
                pressed && styles.pressed,
              ]}
              onPress={() => {
                navigation.closeDrawer();
                if (!active) navigation.navigate(link.name);
              }}>
              <Text style={[styles.linkText, active && styles.linkTextActive]}>{link.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  menuButton: {
    width: 44,
    height: 44,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLink: { marginRight: 16 },
  menu: { flex: 1, paddingHorizontal: 12 },
  title: {
    paddingHorizontal: 12,
    fontSize: 24,
    fontWeight: '700',
    color: colors.primary,
  },
  // The space between the title and the links.
  links: { marginTop: 28, gap: 4 },
  link: { paddingHorizontal: 12, paddingVertical: 12, borderRadius: radius.md },
  linkActive: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.7 },
  linkText: { fontSize: 16, fontWeight: '500', color: colors.text },
  linkTextActive: { fontWeight: '600', color: colors.primary },
});
