import { useHingeStatus } from '../../modules/fold-state';
import { useDuoFullWidth } from '@/duo-layout';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, useNavigation, useRoute } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import type { NativeStackHeaderItem } from 'expo-router/native-stack';
import { cloneElement, createContext, isValidElement, use, useEffect, useLayoutEffect, useState, type ReactElement, type ReactNode } from 'react';
import { I18nManager, Platform, Pressable, StyleSheet, Switch, View, useWindowDimensions, type StyleProp, type SwitchProps, type ViewStyle } from 'react-native';
import { Text } from '@/components/text';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabA11y } from '@/a11y';
import { COMMENTS_SPLIT_MIN_W } from '@/pure';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { track } from '@/analytics';
import { tapLight, tapSelection } from '@/haptics';
import { colors, radius, space, ls } from '@/theme';
import { currentLocale, t } from '@/i18n';

/**
 * The status bar's height, even inside a modal.
 *
 * WHY NOT JUST `useSafeAreaInsets()`. A screen presented as `transparentModal`
 * is its own native window on iOS, and the root `SafeAreaProvider`'s context
 * does not cross that boundary — every inset inside it reads ZERO. That is
 * what drew the community profile's close chevron on top of the status bar
 * clock: the control sat exactly where a 0pt inset says the screen begins, the
 * clock is not tappable, and the screen had no way out.
 *
 * `initialWindowMetrics` is filled by the native side at launch and is not
 * context, so it survives the crossing. The hook is still preferred when it has
 * a real value: it is the one that responds to rotation and to a window being
 * resized on iPad.
 */
export function useTopInset(): number {
  const insets = useSafeAreaInsets();
  return insets.top || initialWindowMetrics?.insets.top || 0;
}

/** The width of the pane a screen sits in, when it is not the whole window. */
// A PAGE SCROLL ENDING ON A CARD MUST NOT OPEN IT. The page ScrollViews carry
// `disableScrollViewPanResponder` (so a gliding rail never freezes the next one),
// which also means a starting drag no longer takes the touch from the Pressable
// under the finger, and a slow short drag that ends in its rect fires onPress.
// Page ScrollViews spread `pageDrag`; card/poster presses go through `guardPress`.
let blockPressUntil = 0;
const DRAG_GRACE_MS = 150;
export const pageDrag = {
  // Capped, not Infinity: a page that unmounts mid-drag never sends its end,
  // and an open-ended block would leave every card in the app dead.
  onScrollBeginDrag: () => { blockPressUntil = Date.now() + 2000; },
  onScrollEndDrag: () => { blockPressUntil = Date.now() + DRAG_GRACE_MS; },
  onMomentumScrollEnd: () => { blockPressUntil = Date.now() + DRAG_GRACE_MS; },
};
export function guardPress<A extends unknown[]>(fn: ((...a: A) => void) | undefined): ((...a: A) => void) | undefined {
  return fn && ((...a: A) => { if (Date.now() >= blockPressUntil) fn(...a); });
}

export const ScreenWidthContext = createContext<number | null>(null);

/** The width a page has to lay out in: the window, less the left/right safe
 *  area. On the iPhone Duo closed the clock strip takes a column; anything
 *  sized from the raw window width ran under it. Equal to the window width on
 *  every other iPhone and iPad in portrait. */
export function useScreenWidth(): number {
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const half = use(ScreenWidthContext);
  return half ?? width - left - right;
}

/**
 * The width of the half before the fold on an open iPhone Duo held sideways,
 * null everywhere else. Read from size, as `ContentColumn` does: an iPhone (not
 * an iPad, which has no fold) wider than 600pt and wider than tall.
 */
// ponytail: the middle of the window, which is the fold when the app is built with
// Xcode 27.1. The native reserved-region API would give it exactly.
/** Half of the band beside the fold that nothing should sit in. */
const FOLD_GAP = 14;

/** Flat open, the left page gives up room to the right one (the planner reel,
 *  Mahmood 1 Nov); half open it stops at the fold. */
const FLAT_LEFT = 0.4;

export function useFoldHalf(): number | null {
  const { width, height } = useWindowDimensions();
  const { left } = useSafeAreaInsets();
  const fullWidth = useDuoFullWidth();
  const hinge = useHingeStatus();
  if (fullWidth || Platform.OS !== 'ios' || Platform.isPad || width < 600 || width <= height) return null;
  return width * (hinge === 'open' ? FLAT_LEFT : 0.5) - left - FOLD_GAP;
}

/** An iPhone Duo in either state: no other iPhone is this wide on its short side. */
export function useIsDuo(): boolean {
  const { width, height } = useWindowDimensions();
  return Platform.OS === 'ios' && !Platform.isPad && Math.min(width, height) >= 460;
}

/**
 * Whether the native header is drawn OVER the page. iOS 26+ only: there
 * react-native-screens lays every screen out under the bar (glass), so the page
 * clears it itself. Below 26 an opaque bar keeps the page below it
 * (`edgesForExtendedLayout` without the top edge, RNSScreenStackHeaderConfig),
 * like Android's — clearing it again was the blank band on iOS 16–18
 * (u/AnonP_Alt, iPhone X, 12 Nov).
 */
const HEADER_OVER_PAGE = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;

/** Black full-height screen with a safe top inset. */
export function Screen({ children }: { children: ReactNode }) {
  // Under a native header (NavHeader) the content starts below the header;
  // iOS 26+ draws that header as glass over the content, so it has to be cleared
  // here. Screens without one keep the plain safe-area inset.
  const headerHeight = use(HeaderHeightContext) ?? 0;
  const topInset = useTopInset();
  // The iPhone Duo's clock strip runs down one side when it is closed. The
  // native header reaches it (that is how its buttons get into the strip), so
  // the content keeps clear here instead. 0 on every other iPhone in portrait.
  // A sheet does not reach the strip, though the insets still say so: that left a
  // black band down the side of every modal on the Duo. Narrower than the window
  // and not a pane means a sheet.
  const { left, right } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const inFold = use(FoldContext) != null;
  const [sheet, setSheet] = useState(false);
  return (
    <View
      onLayout={(e) => setSheet(!inFold && e.nativeEvent.layout.width < width - 1)}
      style={{
        flex: 1,
        backgroundColor: colors.bg,
        // AN OPAQUE HEADER ALREADY HAS THE PAGE BELOW IT: Android (Henrike,
        // 31 Oct) and iOS before 26 (AnonP_Alt, 12 Nov) left a blank band when
        // it was cleared twice. Only iOS 26's glass sits over the content.
        paddingTop: headerHeight ? (HEADER_OVER_PAGE ? headerHeight : 0) : topInset,
        paddingLeft: sheet ? 0 : left,
        paddingRight: sheet ? 0 : right,
      }}>
      {children}
    </View>
  );
}

/** The readable content width every capped screen shares. Exported so screens
 *  whose own geometry must agree with the cap (paging widths, card sizes) read
 *  the same number rather than keeping their own copy.
 *
 *  Equal by design to pure.ts's TABLET_MIN_W (also 700) — that equality is
 *  what guarantees this cap never binds below the tablet breakpoint. They are
 *  kept as two separate constants (a layout cap vs. a device-width test) and
 *  must not be merged into one. */
export const CONTENT_MAX_WIDTH = 700;

/** The profile's cap: wider than the reading cap, so the open iPhone Duo
 *  (867pt) and an iPad mini get the whole width. Blocks and stats grow with
 *  it; posters keep their size (posterWidth stays on CONTENT_MAX_WIDTH), so a
 *  wider page shows more of a shelf rather than bigger posters. */
export const PROFILE_MAX_WIDTH = 900;

/**
 * THE GRID'S UNITS. Two columns, and every block is a whole number of them.
 *
 * Named the way a home screen names them -- 1x1, 2x1, 2x2 -- because that is the
 * thing being built, and because "small / wide / large" says nothing about how
 * TALL. Everything derives from ONE measurement, the column, so no block
 * carries a hardcoded width or height that can drift from its neighbours:
 *
 *     block = page - 2 margins            the room a full-width block has
 *     col   = (block - gutter) / 2        one column
 *     row   = col / 1.25                  one row: SHORTER THAN SQUARE
 *
 * The row is short deliberately. A true 1:1 cell is about 180pt on a phone, and
 * a label with two lines under it leaves most of that empty -- it reads as a
 * hole rather than a card. 1.25:1 keeps the widget shape and loses the void.
 *
 * A 2x2 is two rows PLUS the gutter between them, not twice a row: a block
 * spanning two cells has to cover the space between them or it will not line up
 * with two stacked 1x1s beside it. Same rule horizontally, which is why a 2x1
 * is `block` rather than `col * 2`.
 */
export const GRID_GUTTER = 10;
const CELL_ASPECT = 1.25;

export type BlockSpan = '1x1' | '2x1' | '2x2';

export function gridMetrics(pageWidth: number) {
  const block = Math.min(pageWidth, PROFILE_MAX_WIDTH) - 2 * 16;
  const col = (block - GRID_GUTTER) / 2;
  const row = Math.round(col / CELL_ASPECT);
  return {
    block,
    col,
    row,
    /** Width of a block spanning `cols` columns. */
    width: (cols: 1 | 2) => (cols === 1 ? col : block),
    /** Height of a block spanning `rows` rows. */
    height: (rows: 1 | 2) => (rows === 1 ? row : row * 2 + GRID_GUTTER),
  };
}


/** Caps a screen's BODY at a readable width and centres it, so a 1366pt iPad
 *  does not render a description as one enormous line.
 *
 *  Deliberately not applied to NavHeader: capping the header too would drag the
 *  back button into the middle of the screen. Header spans, content centres.
 *
 *  On a phone the maxWidth never binds, so phone layouts are unchanged. */
export function ContentColumn({
  children,
  style,
  onePane = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * KEEP OFF THE FOLD. On the open iPhone Duo a centred 700pt column runs
   * straight through the hinge at the window's middle, which is where a
   * paywall's price and button landed. With this the column takes the
   * trailing half instead (beside the strip, under the thumb): price, button
   * and restore stay in one pane. Read from size: an iPhone (not an iPad,
   * which has no fold) wider than 600pt and wider than tall can only be the
   * Duo open on its side; an iPhone app here is portrait-only.
   */
  onePane?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const { right } = useSafeAreaInsets();
  // On its side only: upright, the fold runs across the screen, not down it.
  const half = onePane && Platform.OS === 'ios' && !Platform.isPad && width >= 600 && width > height ? width / 2 - right : null;
  return (
    <View style={[half != null ? { width: half, alignSelf: 'flex-end' } : { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }, style]}>
      {children}
    </View>
  );
}

/**
 * Pushed/modal page header: back or close, title, optional buttons.
 *
 * A NATIVE HEADER since 2.0.1. Drawn in JS it stayed a row at the top of the
 * iPhone Duo's outer screen, while every Apple app moves its back button and
 * actions into the strip beside the clock -- iOS only does that for real
 * UIBarButtonItems. So this hands its title and buttons to the stack instead
 * of drawing them. `items` are native buttons (they join the strip); `right`
 * is a custom view, which still shows in the header but never in the strip.
 */
/**
 * Routes presented as `transparentModal` in app/_layout.tsx. Such a screen sits
 * outside the native navigation stack, so a native header never appears on it:
 * these keep the header drawn here, close button included. Keep in step with
 * the layout.
 */
const DRAWN_HEADER_ROUTES = new Set([
  'email-sign-in', 'verify-email', 'reset-password', 'handle', 'join', 'paywall', 'seed',
  'cover-adjust', 'add-widget',
]);

/**
 * A SCREEN'S OWN HEADER OPTIONS, set twice. Use this, not `<Stack.Screen
 * options>`, inside a screen.
 *
 * A language switch remounts every screen (`remountOnLocale`). The new screen
 * sets its options in a layout effect, and only afterwards does the old
 * screen's SceneView run its passive unmount cleanup, which CLEARS the route's
 * options: Settings, Language and the show page lost their header and back
 * button the moment a language was picked (11 Nov). Setting them again in a
 * passive effect lands after that cleanup. The layout effect stays so the
 * first paint already has the header.
 */
export function ScreenOptions({ options }: { options: Record<string, unknown> }) {
  const navigation = useNavigation();
  useLayoutEffect(() => { if (Object.keys(options).length) navigation.setOptions(options); }, [navigation, options]);
  useEffect(() => { if (Object.keys(options).length) navigation.setOptions(options); }, [navigation, options]);
  return null;
}

export function NavHeader({
  title,
  close,
  right,
  items,
}: {
  title?: string;
  close?: boolean;
  right?: ReactNode;
  items?: NativeStackHeaderItem[];
}) {
  const route = useRoute();
  const inPane = use(DetailPaneContext) != null;
  if (inPane || DRAWN_HEADER_ROUTES.has(route.name)) return <DrawnNavHeader title={title} close={close} right={right} />;
  return (
    <ScreenOptions
      options={{
        headerShown: true,
        title: title ?? '',
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text },
        headerShadowVisible: false,
        // ANDROID PAINTS ITS NATIVE HEADER WHITE unless told otherwise (2.0.1:
        // every NavHeader screen had a white band with a white, invisible back
        // arrow on it). iOS 26+ keeps its glass header and draws no background; iOS
        // 16-18 paints a solid bar, white unless told (2.4.0).
        ...(!HEADER_OVER_PAGE ? { headerStyle: { backgroundColor: colors.bg } } : {}),
        headerBackButtonDisplayMode: 'minimal',
        // Long-pressing back lists the screens behind by title, and the tab
        // container's is its route name, "(tabs)". One step back is all we need.
        headerBackButtonMenuEnabled: false,
        // A sheet has no screen to go back to, so it gets a native close button.
        ...headerItems({ left: close ? [closeItem()] : undefined, right: items }),
        // A custom view: shown in the header, never in the Duo's strip. Where
        // `items` exist, iOS draws those instead of this.
        headerRight: right != null ? () => right : undefined,
      }}
    />
  );
}

/** Our sheet icons (Ionicons) as SF Symbols, for the native menus that iOS
 *  can put into the iPhone Duo's strip. Anything unmapped gets a neutral dot. */
const SF_FOR_ION: Record<string, string> = {
  'heart-outline': 'heart', 'heart-dislike-outline': 'heart.slash',
  'eye-outline': 'eye', 'eye-off-outline': 'eye.slash',
  'play-circle-outline': 'play.circle', 'pause-circle-outline': 'pause.circle',
  'refresh-outline': 'arrow.counterclockwise', 'checkmark-done-outline': 'checkmark.circle',
  'create-outline': 'pencil', 'image-outline': 'photo', 'list-outline': 'list.bullet',
  'people-outline': 'person.2', 'notifications-outline': 'bell', 'share-outline': 'square.and.arrow.up',
  'link-outline': 'link', 'trash-outline': 'trash', 'tv-outline': 'tv', 'desktop-outline': 'desktopcomputer',
  'swap-horizontal-outline': 'arrow.left.arrow.right', 'ticket': 'ticket', 'skull-outline': 'exclamationmark.triangle',
  'ellipsis-horizontal-circle-outline': 'ellipsis.circle', 'flag-outline': 'flag', 'ban-outline': 'nosign',
  'exit-outline': 'rectangle.portrait.and.arrow.right',
};

/**
 * A ⋯ button as a native menu, built from the same actions the bottom sheet
 * shows. Only a native menu can go into the Duo's strip, and it is what every
 * iOS app's ⋯ is. `selected` becomes the menu's checkmark.
 */
export function moreMenuItem(actions: SheetAction[], label = t('a11y.more')): NativeStackHeaderItem {
  return {
    type: 'menu',
    label,
    icon: { type: 'sfSymbol', name: 'ellipsis' },
    menu: {
      items: actions.map((a) => ({
        type: 'action' as const,
        label: a.text,
        icon: { type: 'sfSymbol' as const, name: (SF_FOR_ION[a.icon] ?? 'circle.fill') as never },
        destructive: a.destructive,
        state: a.selected ? ('on' as const) : undefined,
        onPress: a.onPress,
      })),
    },
  };
}

/** The other way round, for Android, which draws header buttons itself. */
const ION_FOR_SF: Record<string, keyof typeof Ionicons.glyphMap> = {
  ...(Object.fromEntries(Object.entries(SF_FOR_ION).map(([ion, sf]) => [sf, ion])) as Record<string, keyof typeof Ionicons.glyphMap>),
  'chevron.down': 'chevron-down', ellipsis: 'ellipsis-horizontal', checkmark: 'checkmark', pencil: 'create-outline',
  'arrow.up.arrow.down': 'swap-vertical', gearshape: 'settings-outline', 'person.badge.plus': 'person-add-outline',
  calendar: 'calendar-outline', bell: 'notifications-outline', 'square.and.arrow.up': 'share-outline', xmark: 'close',
  'bubble.left.and.bubble.right': 'chatbubbles-outline', 'bubble.left.and.bubble.right.fill': 'chatbubbles',
};

/**
 * Header buttons for a Stack.Screen, on both platforms. iOS takes them as
 * native bar items -- the only kind it moves into the iPhone Duo's strip.
 * Android's native stack ignores those items entirely (it only draws
 * headerLeft/headerRight), so there the same buttons are drawn, and a menu
 * opens our bottom sheet with the same actions.
 */
export function headerItems({ left, right }: { left?: NativeStackHeaderItem[]; right?: NativeStackHeaderItem[] }) {
  if (Platform.OS === 'ios') {
    return {
      unstable_headerLeftItems: left?.length ? () => left : undefined,
      unstable_headerRightItems: right?.length ? () => right : undefined,
    };
  }
  return {
    headerLeft: left?.length ? () => <DrawnItems items={left} /> : undefined,
    headerRight: right?.length ? () => <DrawnItems items={right} /> : undefined,
  };
}

function DrawnItems({ items }: { items: NativeStackHeaderItem[] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {items.map((item, i) => (
        <DrawnItem key={i} item={item} />
      ))}
    </View>
  );
}

function DrawnItem({ item }: { item: NativeStackHeaderItem }) {
  const [open, setOpen] = useState(false);
  if (item.type === 'custom') return item.element;
  if (item.type === 'spacing') return <View style={{ width: item.spacing }} />;
  const sf = item.icon?.type === 'sfSymbol' ? item.icon.name : '';
  const icon = ION_FOR_SF[sf] ?? 'ellipsis-horizontal';
  const color = (item.tintColor as string | undefined) ?? colors.text;
  const button = (onPress: () => void) => (
    <Pressable style={s.iconBtn} onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={item.label} disabled={item.disabled}>
      <Ionicons name={icon} size={22} color={color} />
    </Pressable>
  );
  if (item.type === 'button') return button(item.onPress);
  const actions: SheetAction[] = item.menu.items.flatMap((a) =>
    a.type === 'action'
      ? [{
          text: a.label,
          icon: ION_FOR_SF[a.icon?.type === 'sfSymbol' ? a.icon.name : ''] ?? 'ellipse-outline',
          destructive: a.destructive,
          selected: a.state === 'on' ? true : undefined,
          onPress: a.onPress,
        }]
      : [],
  );
  return (
    <>
      {button(() => setOpen(true))}
      <ActionSheet visible={open} title={item.menu.title} actions={actions} onClose={() => setOpen(false)} />
    </>
  );
}


/** Back, or home when there is nothing to go back to: a page cold-opened from
 *  a widget, a link or Handoff is the only route, and `back()` there was
 *  "GO_BACK was not handled" with the user stuck on it. */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** The close button of a page that slides up: top of the strip on the Duo. */
export function closeItem(): NativeStackHeaderItem {
  return { type: 'button', label: t('a11y.close'), icon: { type: 'sfSymbol', name: 'chevron.down' }, onPress: goBack };
}

/** The header as it was before 2.0.1, for the screens a native one cannot reach. */
function DrawnNavHeader({ title, close, right }: { title?: string; close?: boolean; right?: ReactNode }) {
  const pane = useDetailPane();
  // In the Duo's right half: back through the pane, or close it.
  if (pane) close = !pane.canBack;
  const leave = pane ? (pane.canBack ? pane.back : pane.close) : goBack;
  return (
    <View style={s.navHead}>
      <Pressable
        style={s.iconBtn}
        onPress={leave}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t(close ? 'a11y.close' : 'a11y.back')}>
        <Ionicons
          name={close ? 'chevron-down' : I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
          size={24}
          color={colors.text}
        />
      </Pressable>
      <Text style={s.navTitle} numberOfLines={1} accessibilityRole="header">
        {title ?? ''}
      </Text>
      <View style={s.navRight}>{right}</View>
    </View>
  );
}

/**
 * Style for a detail screen (show, movie, episode) so it sits BESIDE the list
 * on a wide screen instead of covering it.
 *
 * These screens are already presented with the screen beneath still rendered —
 * that is what lets you drag one down and see the list behind it. So this is
 * not a navigation change: the same screen simply gets a narrower container
 * pinned to the right edge, and the list shows through on the left.
 *
 * Returns nothing below the breakpoint, so phones and narrow windows keep
 * exactly the full-screen behaviour they have today.
 */
/**
 * THE DETAIL PAGE IN THE RIGHT HALF of an open iPhone Duo. The page itself, not
 * a summary: the same screen, told its id and width here instead of by the
 * route and the window, and given no native header to borrow.
 */
export type DetailPane = {
  id: string;
  /** The query of a page opened in the pane (`/puzzle?day=…`): it has no route of its own. */
  params: Record<string, string>;
  width: number;
  canBack: boolean;
  back: () => void;
  close: () => void;
};
export const DetailPaneContext = createContext<DetailPane | null>(null);
export const useDetailPane = (): DetailPane | null => use(DetailPaneContext);

/** Set by `FoldSplit`; null outside one. */
export type Fold = {
  half: number | null;
  open: (path: string, inPane: boolean, replace?: boolean) => void;
  /** The left page's own background, for the band beside the fold. */
  setBand: (color: string) => void;
};

/** Pages that open in the right half on an open Duo: the main screen stays on
 *  the left, everything it opens goes right (Mahmood, 1 Nov). */
export const PANE_ROUTE = /^\/(show|movie|episode|puzzle|puzzle-intro|puzzle-archive|stats|deep-stats)(\/|\?|$)/;

/** Route params, or the pane's when the page lives in the Duo's right half. */
export function useScreenParams<T extends Record<string, string | undefined>>(): Partial<T> {
  const params = useLocalSearchParams<T>();
  const pane = use(DetailPaneContext);
  return (pane?.params as Partial<T>) ?? params;
}
export const FoldContext = createContext<Fold | null>(null);
export const useFold = (): Fold | null => use(FoldContext);

/**
 * `router.push`, for a page that may belong in the right half: a show, film or
 * episode goes there when the Duo is open, and anything else navigates as usual.
 */
export function useDetailRouter() {
  const fold = use(FoldContext);
  const pane = use(DetailPaneContext);
  return {
    push: (path: string) => {
      if (fold?.half != null && PANE_ROUTE.test(path)) fold.open(path, pane != null);
      else router.push(path as never);
    },
    /** Swap this page for another, in the pane or in the stack. */
    replace: (path: string) => {
      if (pane && fold && PANE_ROUTE.test(path)) fold.open(path, true, true);
      else router.replace(path as never);
    },
    /** Leave this page, wherever it lives. */
    leave: () => {
      if (pane) pane.close();
      else router.back();
    },
  };
}

/** A detail page keeps clear of the iPhone Duo's clock strip (0 everywhere
 *  else). It is a full-width native push on every screen size: the pane that
 *  placed it beside the list is off -- see design/iphone-duo/PLAN.md, Phase 4. */
export function useDetailPaneStyle(): ViewStyle | null {
  const { left, right } = useSafeAreaInsets();
  const pane = useDetailPane();
  return !pane && (left || right) ? { paddingLeft: left, paddingRight: right } : null;
}

/** The width a detail page lays out in: the window less the Duo's strip. The
 *  episode pager sizes each page from this. */
export function useDetailWidth(): number {
  const pane = useDetailPane();
  const screen = useScreenWidth();
  return pane?.width ?? screen;
}

/** TV Time's underline text tabs — WATCH LIST | UPCOMING.
 *
 * `tabs` are stable English identifiers — compared in code, sometimes stored
 * or used as route params — and must never change value or order. `labels`
 * is a `Record<T, string>` keyed by those same identifiers: TypeScript
 * requires every key of T to be present, so a caller that forgets to supply
 * a translated label for one of its tabs is a compile error, not a silent
 * fallback to the English id. */
export function TopTabs<T extends string>({
  tabs,
  labels,
  active,
  onChange,
}: {
  tabs: readonly T[];
  labels: Record<T, string>;
  active: T;
  onChange: (t: T) => void;
}) {
  return (
    <View style={s.topTabs}>
      {/* grey hairline across the whole bar; the white bar covers the active half */}
      <View style={s.tabHairline} />
      {tabs.map((t, i) => (
        <Pressable
          key={t}
          style={s.topTab}
          {...tabA11y(labels[t], i, tabs.length, t === active)}
          onPress={() => {
            tapSelection();
            // The tab KEY, not its label: keys are constants chosen in code, so
            // they read the same in every language.
            track('tap', { control: 'top_tab', id: t });
            onChange(t);
          }}>
          <Text style={[s.topTabText, t === active && { color: colors.text }]}>{labels[t]}</Text>
          {t === active && <View style={s.underline} />}
        </Pressable>
      ))}
    </View>
  );
}

/** Grey centered section pill — WATCH NEXT / HAVEN'T STARTED. */
export function SectionPill({ label }: { label: string }) {
  return (
    <View style={s.sectionPillWrap}>
      <Text style={s.sectionPill} accessibilityRole="header">
        {label}
      </Text>
    </View>
  );
}

/**
 * Yellow uppercase pill CTA (variants: yellow | white | outline | blue).
 *
 * `trackId` NAMES THIS BUTTON IN ANALYTICS, and is the reason the label is not
 * used for it: the label is translated, so counting it would split one button
 * across six locales and leak nothing useful. An id is a constant chosen in
 * code. Omitted, the press still counts — as a generic `pill` on whatever
 * screen it was — which is the honest floor rather than silence.
 */
export function PillButton({
  label,
  onPress,
  variant = 'yellow',
  small,
  trackId,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'yellow' | 'white' | 'outline' | 'blue';
  small?: boolean;
  trackId?: string;
}) {
  /*
   * `white` means "the opposite of the page", not the colour white. On black it
   * is still a white pill with black text; on paper it inverts, because a white
   * pill on a white page is an invisible button.
   */
  const bg =
    variant === 'yellow'
      ? colors.yellow
      : variant === 'white'
        ? colors.text
        : variant === 'blue'
          ? colors.blue
          : 'transparent';
  const fg =
    variant === 'outline' ? colors.text : variant === 'white' ? colors.bg : variant === 'blue' ? '#FFF' : colors.onYellow;
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              track('tap', { control: 'pill', id: trackId ?? 'unnamed' });
              onPress();
            }
          : undefined
      }
      accessibilityRole="button"
      // The same rule as the opacity below, said to the screen reader.
      accessibilityState={{ disabled: onPress == null }}
      style={[
        s.pill,
        { backgroundColor: bg },
        variant === 'outline' && { borderWidth: 1.5, borderColor: colors.text },
        small && { minHeight: 0, paddingVertical: 9, paddingHorizontal: 18 },
        /*
         * NO `onPress` MEANS DISABLED, AND IT HAS TO LOOK IT. A full-strength
         * yellow pill that does nothing when tapped reads as a broken button,
         * not as a locked one — the reader taps twice, then goes looking for
         * the bug. Callers already express "not yet" by withholding the
         * handler; this makes that visible instead of only true.
         */
        onPress == null && { opacity: 0.4 },
      ]}>
      <Text style={[s.pillText, { color: fg }, small && { fontSize: 12 }]}>{label}</Text>
    </Pressable>
  );
}

/** The mark-seen circle. Light grey → green when watched. */
export function CheckCircle({
  watched,
  onPress,
  size = 44,
  iconSize,
  what,
  opensMarkAs,
}: {
  watched?: boolean;
  onPress?: () => void;
  size?: number;
  iconSize?: number;
  /**
   * WHICH episode, season or film, said after "Watched". Eighty circles on
   * the Shows tab all read "Watched, checkbox" and nothing else — a list of
   * identical stops a VoiceOver user cannot tell apart (audit, 14 Oct).
   */
  what?: string;
  /**
   * A ticked circle on an episode or a film opens Mark as… rather than
   * unticking. A checkbox that does not uncheck has to say so before it is
   * pressed, or the sheet arrives as a surprise.
   */
  opensMarkAs?: boolean;
}) {
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              tapLight();
              // The mark-seen circle: the single most-pressed control in the
              // app, and the one whose rate says whether tracking still works
              // for people. WHICH episode is never sent — see `analytics.ts`.
              track('tap', { control: 'check', id: watched ? 'unmark' : 'mark' });
              onPress();
            }
          : undefined
      }
      hitSlop={8}
      // A checkbox named after the state, not a button named after the action:
      // "Watched, checked" is what it is, and flipping it is what a double-tap
      // does. (A button would have to rename itself on every press.)
      accessibilityRole="checkbox"
      accessibilityLabel={what ? `${t('a11y.watched')}, ${what}` : t('a11y.watched')}
      accessibilityHint={watched && opensMarkAs ? t('a11y.opensMarkAs') : undefined}
      accessibilityState={{ checked: !!watched, disabled: onPress == null }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: watched ? colors.green : colors.checkIdle,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name="checkmark" size={iconSize ?? size * 0.45} color={watched ? '#FFF' : colors.checkIdleGlyph} />
    </Pressable>
  );
}

/** Settings/menu row: title, optional sub/value, chevron. */
export function MenuRow({
  title,
  sub,
  value,
  onPress,
  danger,
  right,
  icon,
  trackId,
  adjust,
}: {
  title: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  right?: ReactNode;
  icon?: ReactNode;
  trackId?: string;
  /** A row whose tap steps through values (the reminder hour) reads to
   *  VoiceOver as adjustable: swipe up or down, with the current value and a
   *  hint (Sophie, 27 Nov: "no idea what it does or how to change it"). */
  adjust?: { value: string; hint: string; onIncrement: () => void; onDecrement: () => void };
}) {
  /*
   * A SWITCH ROW READS AS THE SWITCH, the way the system Settings app does it:
   * "Private profile, only people you approve…, switch, off". The row is not an
   * element (a Pressable is a leaf to VoiceOver, so a switch inside one could
   * never be reached — every settings screen read as rows of "button" with
   * nothing to flip), the Switch is handed the row's words, and the text
   * column steps out of the way so the title is not read twice.
   */
  const switchRow = onPress == null && isValidElement(right) && right.type === Switch;
  /*
   * A ROW THAT ONLY STATES A FACT — "Member since, October 2026" — is one
   * stop, like a row that opens something. Left as a non-element it was read
   * as two: the name, then the value on its own with nothing to say what it
   * was the value of. Only with nothing on the right: a control there has to
   * stay reachable.
   */
  const infoRow = onPress == null && right == null;
  const rightNode = switchRow
    ? cloneElement(right as ReactElement<SwitchProps>, { accessibilityLabel: [title, sub].filter(Boolean).join(', ') })
    : right;
  return (
    <Pressable
      style={s.menuRow}
      // A row that opens something is one button. A row that only HOLDS a
      // control must not be an element itself, or nothing inside it is.
      accessible={onPress != null || infoRow}
      accessibilityRole={adjust ? 'adjustable' : onPress ? 'button' : undefined}
      accessibilityLabel={infoRow ? [title, sub, value].filter(Boolean).join(', ') : adjust ? [title, sub].filter(Boolean).join(', ') : undefined}
      accessibilityValue={adjust ? { text: adjust.value } : undefined}
      accessibilityHint={adjust?.hint}
      accessibilityActions={adjust ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
      onAccessibilityAction={adjust ? (e) => (e.nativeEvent.actionName === 'decrement' ? adjust.onDecrement() : adjust.onIncrement()) : undefined}
      onPress={
        onPress
          ? () => {
              track('tap', { control: 'menu_row', id: trackId ?? 'unnamed' });
              onPress();
            }
          : undefined
      }>
      {icon}
      <View style={{ flex: 1 }} accessibilityElementsHidden={switchRow} importantForAccessibility={switchRow ? 'no-hide-descendants' : 'auto'}>
        <Text style={[s.menuTitle, danger && { color: colors.danger }]}>{title}</Text>
        {sub != null && <Text style={s.menuSub}>{sub}</Text>}
      </View>
      {value != null && <Text style={s.menuValue}>{value}</Text>}
      {rightNode ?? (onPress ? <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.faint} /> : null)}
    </Pressable>
  );
}

/** Popcorn empty state with optional yellow CTA. */
export function EmptyState({
  title,
  caption,
  cta,
  onPress,
}: {
  title: string;
  caption?: string;
  cta?: string;
  onPress?: () => void;
}) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyTitle} accessibilityRole="header">
        {title}
      </Text>
      {/* Decoration: a screen reader would otherwise announce "popcorn". */}
      <View style={s.emptyIllo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={{ fontSize: 48 }}>🍿</Text>
      </View>
      {caption != null && <Text style={s.emptySub}>{caption}</Text>}
      {cta != null && <PillButton label={cta} onPress={onPress} />}
    </View>
  );
}

/** Pink error bar with DISMISS / REFRESH. */
export function ErrorBar({ message, onDismiss, onRefresh }: { message: string; onDismiss?: () => void; onRefresh?: () => void }) {
  return (
    <View style={s.errorBar}>
      <Text style={{ color: '#201014', fontSize: 15 }}>{message}</Text>
      <View style={s.errorActions}>
        <Pressable onPress={onDismiss} accessibilityRole="button">
          <Text style={s.errorAction}>{t('ui.dismiss')}</Text>
        </Pressable>
        <Pressable onPress={onRefresh} accessibilityRole="button">
          <Text style={s.errorAction}>{t('ui.refresh')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Blue text link — "Sort by Most relevant". */
export function BlueLink({ label, onPress, trackId }: { label: string; onPress?: () => void; trackId?: string }) {
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              track('tap', { control: 'link', id: trackId ?? 'unnamed' });
              onPress();
            }
          : undefined
      }
      hitSlop={6}
      accessibilityRole="button">
      <Text style={{ color: colors.blue, fontWeight: '600', fontSize: 14.5 }}>{label}</Text>
    </Pressable>
  );
}

/** Big stat card used across the Stats page. */
export function StatCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={s.statCard}>
      <Text style={s.statCardTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * The bar chart every stats card draws — plain Views, no chart library, one
 * implementation shared by the free Stats page and the Plus dashboard.
 *
 * `compact` drops the per-bar value, which is unreadable once a chart holds
 * more than about a dozen bars (the 24-hour clock).
 */
export function Bars({
  values,
  labels,
  color = colors.dim,
  axis,
  compact,
}: {
  values: number[];
  labels?: string[];
  color?: string;
  axis?: string;
  compact?: boolean;
}) {
  const max = Math.max(...values, 1);
  return (
    <View>
      <View style={s.bars}>
        {values.map((v, i) => (
          <View key={i} style={s.barSlot}>
            {v > 0 && !compact && <Text style={s.barValue}>{v}</Text>}
            <View style={[s.bar, { backgroundColor: color, height: Math.max((v / max) * 58, v > 0 ? 5 : 2) }]} />
            {labels && <Text style={s.barLabel}>{labels[i]}</Text>}
          </View>
        ))}
      </View>
      {axis && <Text style={s.axis}>{axis}</Text>}
    </View>
  );
}

/** Name-plus-one-or-two-numbers rows, the stats page's only table shape. */
export function StatTable({
  rows,
  headers,
}: {
  rows: { name: string; a: string; b?: string }[];
  headers?: { name: string; a: string; b?: string };
}) {
  return (
    <View style={{ gap: 9 }}>
      {headers && (
        <View style={s.tableRow}>
          <Text style={[s.tableHead, { flex: 1 }]}>{headers.name.toLocaleUpperCase(currentLocale())}</Text>
          <Text style={[s.tableHead, s.tableColA]}>{headers.a.toLocaleUpperCase(currentLocale())}</Text>
          {headers.b != null && <Text style={[s.tableHead, s.tableColB]}>{headers.b.toLocaleUpperCase(currentLocale())}</Text>}
        </View>
      )}
      {rows.map((r, i) => (
        <View key={`${r.name}-${i}`} style={s.tableRow}>
          <Text style={s.tableName} numberOfLines={1}>
            {r.name}
          </Text>
          <Text style={[s.tableRight, s.tableColA]}>{r.a}</Text>
          {r.b != null && <Text style={[s.tableRight, s.tableColB]}>{r.b}</Text>}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 92, marginTop: 6 },
  barSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '58%', borderRadius: 3 },
  barValue: { color: colors.dim, fontSize: 8.5, marginBottom: 3, fontVariant: ['tabular-nums'] },
  barLabel: { color: colors.faint, fontSize: 8.5, marginTop: 4, fontVariant: ['tabular-nums'] },
  axis: { color: colors.faint, fontSize: 10, fontWeight: '700', letterSpacing: ls(1), textAlign: 'center', marginTop: 8 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tableHead: { color: colors.faint, fontSize: 10.5, fontWeight: '700', letterSpacing: ls(0.6) },
  tableName: { color: colors.text, fontSize: 15, flex: 1 },
  tableRight: { color: colors.dim, fontSize: 14, fontVariant: ['tabular-nums'] },
  tableColA: { minWidth: 76, textAlign: 'right' },
  tableColB: { minWidth: 48, textAlign: 'right' },
  /**
   * The header's right slot. `minWidth` rather than `width`, because this holds
   * WORDS as often as icons — "Reorder" rendered as "Reorc" inside the 40pt an
   * icon needs, and every other locale is longer than English. It grows to its
   * content and refuses to shrink; the title beside it has `flex: 1` and gives
   * up the room. Right-aligned so a one-word action still lands under the
   * thumb at the screen edge.
   */

  navHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: 10,
    // TV Time draws a hairline under every pushed screen's header (Lists, Stats,
    // Settings); without it the title floats into the content.
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  navTitle: { color: colors.text, fontSize: 16, fontWeight: '600', flex: 1, textAlign: 'center' },
  iconBtn: { width: 40, height: 34, alignItems: 'center', justifyContent: 'center' },
  // minWidth, not width: this holds words as often as icons ("Reorder"), and
  // the title beside it gives up the room.
  navRight: { minWidth: 40, height: 34, alignItems: 'flex-end', justifyContent: 'center', flexShrink: 0 },
  topTabs: { flexDirection: 'row' },
  tabHairline: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 2, backgroundColor: colors.line },
  topTab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  topTabText: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: ls(1.1),
    textTransform: 'uppercase',
    color: colors.faint,
  },
  // full-width bar under the active tab, flush to the cell edges like the real app
  underline: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 4, backgroundColor: colors.text },

  sectionPillWrap: { alignItems: 'center', marginVertical: 10 },
  sectionPill: {
    backgroundColor: colors.pillGrey,
    color: colors.text,
    // TV Time's size, measured at 430pt: an 18pt pill, not 23 (17 Oct 2026).
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: ls(0.5),
    textTransform: 'uppercase',
    borderRadius: radius.pill,
    paddingVertical: 3,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },

  // TV Time's yellow pill is ~39pt tall; ours stops at 44pt, Apple's minimum
  // tap target (17 Oct 2026 sizing pass).
  pill: {
    borderRadius: radius.pill,
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: { fontSize: 13, fontWeight: '700', letterSpacing: ls(0.6), textTransform: 'uppercase' },

  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  menuTitle: { color: colors.text, fontSize: 15.5 },
  menuSub: { color: colors.faint, fontSize: 12.5, marginTop: 1 },
  menuValue: { color: colors.blue, fontSize: 14.5, fontWeight: '500' },

  // ON THE PAGE ITSELF, no card (u/AnonP_Alt, 12 Nov): a grey card inset by a
  // margin read as a box floating in the middle of an empty screen, and on a
  // grey page its edges vanished altogether. The page's own colour, whatever
  // it is, cannot clash with it.
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
  },
  emptyTitle: { fontSize: 24, fontWeight: '800', color: colors.text, textAlign: 'center' },
  emptyIllo: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#7BB34C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySub: { color: colors.dim, fontSize: 15, textAlign: 'center' },

  errorBar: {
    backgroundColor: '#F6CFD3',
    borderRadius: 6,
    marginHorizontal: space.md,
    marginBottom: 10,
    padding: 14,
  },
  errorActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 26, marginTop: 8 },
  errorAction: { fontWeight: '700', fontSize: 13.5, letterSpacing: ls(0.5), color: '#201014' },

  // TV Time's stats panel: black with a hairline border, not a grey fill.
  statCard: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 6,
    padding: space.lg,
    marginHorizontal: space.lg,
    marginBottom: space.md,
  },
  statCardTitle: { color: colors.text, fontSize: 17, fontWeight: '600', marginBottom: 8 },
});

/**
 * The yellow PLUS tag on a row a free user can see but not use (2.0.0). The
 * row still opens — onto the paywall, through `requirePlus` — so the tag is the
 * whole explanation of why tapping it asks for money.
 */
export function PlusChip() {
  return <Text style={plusChipStyle.chip}>{t('plus.stats.chip')}</Text>;
}
const plusChipStyle = StyleSheet.create({
  chip: {
    color: colors.onYellow,
    backgroundColor: colors.yellow,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: ls(0.8),
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
});
