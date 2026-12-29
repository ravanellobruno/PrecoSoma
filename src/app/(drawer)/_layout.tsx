import { router } from 'expo-router';
import {
  Drawer,
  type DrawerContentComponentProps,
  type DrawerNavigationOptions,
} from 'expo-router/drawer';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LegacyPanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderLink } from '@/components/header-link';
import { handleDrawerFocus } from '@/lib/reset-on-leave';
import { colors, radius } from '@/theme';

const LINKS = [
  { name: 'index', label: 'Nova compra' },
  { name: 'history', label: 'Histórico' },
  { name: 'stats', label: 'Estatísticas' },
  { name: 'prices', label: 'Variação de preço' },
  { name: 'limit', label: 'Limite de gastos' },
] as const;

/** At the end of the menu, under "Cadastro". */
const REGISTER_LINKS = [
  { name: 'places', label: 'Locais' },
  { name: 'categories', label: 'Categorias' },
  { name: 'products', label: 'Produtos' },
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
      screenListeners={({ route }) => ({ focus: () => handleDrawerFocus(route.name) })}
      drawerContent={(props) => <DrawerMenu {...props} />}
      screenOptions={({ navigation }) => ({
        // Screens link to a new purchase, unless they set their own actions or none.
        headerRight: () => <HeaderLink label="Nova compra" href="/" style={styles.headerLink} />,
        headerLeft: () => (
          <HeaderIconButton
            label="Abrir menu"
            icon={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' }}
            size={32}
            onPress={() => navigation.toggleDrawer()}
          />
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
      <Drawer.Screen
        name="stats"
        options={{ title: 'Estatísticas', headerRight: () => null }}
      />
      <Drawer.Screen
        name="prices"
        options={({ route }) => ({
          title: 'Variação de preço',
          headerRight: () => null,
          // Opened from a product in the statistics, it goes back there instead of to the menu.
          // Opening it from the menu clears the params, which brings the menu button back.
          ...((route.params as { from?: string } | undefined)?.from === 'stats' && {
            headerLeft: () => (
              <HeaderIconButton
                label="Voltar para Estatísticas"
                icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
                size={26}
                onPress={() => (router.canGoBack() ? router.back() : router.navigate('/stats'))}
              />
            ),
          }),
        })}
      />
      <Drawer.Screen name="places" options={{ title: 'Locais de compra' }} />
      <Drawer.Screen name="categories" options={{ title: 'Categorias' }} />
      <Drawer.Screen name="products" options={{ title: 'Produtos' }} />
      <Drawer.Screen name="limit" options={{ title: 'Limite de gastos' }} />
    </Drawer>
  );
}

/** The button at the left of a screen's header. */
function HeaderIconButton({
  label,
  icon,
  size,
  onPress,
}: {
  label: string;
  icon: SymbolViewProps['name'];
  size: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
      onPress={onPress}>
      <SymbolView name={icon} tintColor={colors.primary} size={size} />
    </Pressable>
  );
}

function DrawerMenu({ state, navigation }: DrawerContentComponentProps) {
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;

  function renderLink(link: { name: string; label: string }) {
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
  }

  return (
    <View style={[styles.menu, { paddingTop: insets.top + 20 }]}>
      <Text style={styles.title}>PreçoSoma</Text>
      <View style={styles.links}>
        {LINKS.map(renderLink)}
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Cadastro
        </Text>
        {REGISTER_LINKS.map(renderLink)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerButton: {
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
  // The line above it runs from the links' text to the same distance from the other edge.
  sectionTitle: {
    marginHorizontal: 12,
    marginTop: 12,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingBottom: 4,
    fontSize: 14,
    fontWeight: '900',
    color: colors.text,
  },
  link: { paddingHorizontal: 12, paddingVertical: 12, borderRadius: radius.md },
  linkActive: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.7 },
  linkText: { fontSize: 16, fontWeight: '500', color: colors.text },
  linkTextActive: { fontWeight: '600', color: colors.primary },
});
