/* eslint-disable react-native/no-raw-text, no-restricted-syntax --
   `T` is a Text the raw-text rule cannot see through; the sentences come from
   `wrappedYear.deck` in the locale files. */
/**
 * THE YEAR DECK, 2026 REDESIGN (branch wrapped-2026, preview).
 *
 * A PORT OF THE CLAUDE DESIGN PROTOTYPE, NOT AN IMPRESSION OF IT
 * (~/Downloads/OpenTV Wrapped — Year in TV-4.html). Every card is drawn on the
 * prototype's own 430×932 frame with its exact px values, then the whole frame
 * is scaled to the screen — so a number here is the number in the design's
 * CSS, and the two cannot drift by being "about the same". The keyframes are
 * the CSS keyframes, eased with the same cubic-beziers.
 *
 * Three cards ask before they tell, as in the prototype: the hours (guess),
 * the #1 show (pick one of three) and the film of the year (a drumroll). A tap
 * on the right first moves the card to its next phase, then to the next card.
 *
 * ponytail: English copy inline for the preview; move to src/locales before release.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { RewatchGlyph } from '@/components/rewatch-glyph';
import { currentLocale, genreText, t } from '@/i18n';
import { formatCount, intlTag } from '@/locale-resolve';
import { watchingType, type WrappedShape } from '@/pure';
import { SITE_HOST } from '@/share-link';
import type { Wrapped } from '@/stats-calc';

import type { CardProps } from './cards';
import { APP_ICON, SquareCorners } from './primitives';

const n = (v: number) => formatCount(v, currentLocale());
const tt = (key: string, opts?: Record<string, unknown>) => t(key as any, opts as any) as string;

const Y = '#FFD400';
const INK = '#111111';
const CREAM = '#FFF1D6';
const PINK = '#FF4FA3';
const FW = 430;
const FH = 932;

export type YearSlideId =
  | 'intro'
  | 'hours'
  | 'everything'
  | 'number1'
  | 'top5shows'
  | 'top5films'
  | 'filmOfYear'
  | 'newShows'
  | 'rewatch'
  | 'genre'
  | 'when'
  | 'biggestDay'
  | 'activeDays'
  | 'type'
  | 'post';

/** Best-rated film; of equals, the latest. Stars are out of ten. */
function filmOfYear(d: Wrapped) {
  let best: Wrapped['filmList'][number] | null = null;
  for (const f of d.filmList) if (f.stars != null && (!best || f.stars > (best.stars ?? 0) || (f.stars === best.stars && f.at >= best.at))) best = f;
  return best && (best.stars ?? 0) >= 7 ? best : null;
}

function topFilms(d: Wrapped) {
  return [...d.filmList].sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0) || b.at.localeCompare(a.at)).slice(0, 5);
}

/** Which cards this year can fill. Never a zero. */
export function yearSlides(d: Wrapped & WrappedShape): YearSlideId[] {
  const out: YearSlideId[] = ['intro', 'hours', 'everything'];
  if (d.topShows.length > 0) out.push('number1');
  if (d.topShows.length >= 2) out.push('top5shows');
  if (d.films >= 2) out.push('top5films');
  if (filmOfYear(d)) out.push('filmOfYear');
  if (d.newShows >= 2) out.push('newShows');
  // new, then again: two is the smallest number the card can celebrate, like the shows above
  if (d.rewatches >= 2 && rewatchArts(d).length > 0) out.push('rewatch');
  if (d.topGenres.length > 0) out.push('genre');
  if (d.episodes + d.films >= 10) out.push('when');
  if (d.biggestDay.count >= 3) out.push('biggestDay');
  if (d.activeDays >= 5) out.push('activeDays');
  if (d.episodes + d.films >= 2) out.push('type');
  out.push('post');
  return out;
}

/* ── the deck around the card ───────────────────────────────────────────── */

/**
 * What the screen hands the card: the story bar's clock, a hook the right-hand
 * tap asks first ("do you have another phase?"), and the share / replay the
 * last card's buttons call.
 */
export type YearDeck = {
  count: number;
  index: number;
  progress: SharedValue<number>;
  step: RefObject<(() => boolean) | null>;
  /** Restart the card's clock: a phase changed. */
  restart: () => void;
  share: () => void;
  again: () => void;
  /** The deck is filming itself: no buttons in the picture. */
};
export const YearDeckContext = createContext<YearDeck | null>(null);

const Dims = createContext({ W: FW, H: FH });

/** Off while the card is photographed, so the picture is the settled card. */
function useStill() {
  return useContext(SquareCorners);
}

/**
 * A card with phases. The right-hand tap advances the phase before the deck;
 * while photographed the card is always in its last phase.
 */
function usePhase(max: number) {
  const still = useStill();
  const deck = useContext(YearDeckContext);
  const [ph, setPh] = useState(0);
  useEffect(() => {
    if (!deck) return;
    const ref = deck.step as { current: (() => boolean) | null };
    ref.current = () => {
      if (ph >= max) return false;
      setPh(ph + 1);
      return true;
    };
    return () => {
      ref.current = null;
    };
  }, [ph, max, deck]);
  const advance = () => {
    setPh((p) => Math.min(max, p + 1));
    deck?.restart();
  };
  return [still || max === 0 ? 1 : ph, advance] as const;
}

/* ── motion: the prototype's keyframes ──────────────────────────────────── */

const B = Easing.bezier;
const LIN = Easing.linear;
const EOUT = B(0, 0, 0.58, 1);
const EIO = Easing.inOut(Easing.sin);
const c1 = (p: number) => {
  'worklet';
  return Math.max(0, Math.min(1, p));
};
const seg = (p: number, a: number, b: number) => {
  'worklet';
  return c1((p - a) / (b - a));
};
const lerpK = (p: number, at: number[], v: number[]) => {
  'worklet';
  for (let i = 1; i < at.length; i++) if (p <= at[i]!) return v[i - 1]! + (v[i]! - v[i - 1]!) * seg(p, at[i - 1]!, at[i]!);
  return v[v.length - 1]!;
};

type Loop = 0 | 1 | 2; // none, restart, back and forth
type KF = { dur: number; ease: Parameters<typeof withTiming>[1] extends infer C ? (C extends { easing?: infer E } ? E : never) : never; loop?: Loop; f: (p: number) => any };

const KFS = {
  land: { dur: 600, ease: B(0.2, 1.5, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateY: 50 * (1 - p) }, { rotate: `${-10 * (1 - p)}deg` }, { scale: 0.6 + 0.4 * p }] }; } },
  pop: { dur: 500, ease: B(0.2, 1.6, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: Math.max(0.001, p) }] }; } },
  ring: { dur: 700, ease: B(0.2, 1.4, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: Math.max(0.001, p) }] }; } },
  up: { dur: 500, ease: EOUT, f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateY: 28 * (1 - p) }] }; } },
  zoomIn: { dur: 550, ease: B(0.2, 0.9, 0.3, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: 1.4 - 0.4 * p }] }; } },
  spin: { dur: 22000, ease: LIN, loop: 1, f: (p: number) => { 'worklet'; return { transform: [{ rotate: `${360 * p}deg` }] }; } },
  bob: { dur: 1500, ease: EIO, loop: 2, f: (p: number) => { 'worklet'; return { transform: [{ translateY: -10 * p }] }; } },
  nudge: { dur: 600, ease: EIO, loop: 2, f: (p: number) => { 'worklet'; return { transform: [{ translateX: 8 * p }] }; } },
  laneL: { dur: 18000, ease: LIN, loop: 1, f: (p: number) => { 'worklet'; return { transform: [{ translateX: -780 * p }] }; } },
  laneR: { dur: 18000, ease: LIN, loop: 1, f: (p: number) => { 'worklet'; return { transform: [{ translateX: -780 + 780 * p }] }; } },
  lanesIn: { dur: 1000, ease: B(0.2, 0.9, 0.3, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateX: 560 * (1 - p) }] }; } },
  fall: {
    dur: 750,
    ease: LIN,
    f: (p: number) => {
      'worklet';
      const a = seg(p, 0, 0.72);
      const y = p <= 0.72 ? -1150 * (1 - a * a) : p <= 0.84 ? -16 * Math.sin(seg(p, 0.72, 0.84) * (Math.PI / 2)) : -16 * (1 - seg(p, 0.84, 1));
      return { transform: [{ translateY: y }] };
    },
  },
  pfill: { dur: 700, ease: B(0.2, 0.9, 0.2, 1), f: (p: number) => { 'worklet'; return { opacity: 0.4 + 0.6 * c1(p), transform: [{ scale: 0.3 + 0.7 * p }, { rotate: `${-8 * (1 - p)}deg` }] }; } },
  rowIn: { dur: 600, ease: B(0.2, 1.6, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateY: 140 * (1 - p) }, { scale: 0.7 + 0.3 * p }] }; } },
  tkIn: { dur: 500, ease: B(0.2, 1.2, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateX: 460 * (1 - p) }] }; } },
  tear: { dur: 450, ease: B(0.3, 1.6, 0.5, 1), f: (p: number) => { 'worklet'; return { transform: [{ translateX: 9 * p }, { translateY: 5 * p }, { rotate: `${10 * p}deg` }] }; } },
  drum: {
    dur: 110,
    ease: LIN,
    loop: 1,
    f: (p: number) => {
      'worklet';
      return { transform: [{ translateX: lerpK(p, [0, 0.25, 0.5, 0.75, 1], [0, -4, 3, -2, 0]) }, { translateY: lerpK(p, [0, 0.25, 0.5, 0.75, 1], [0, 3, -3, -2, 0]) }] };
    },
  },
  dot: { dur: 300, ease: EIO, loop: 2, f: (p: number) => { 'worklet'; return { transform: [{ translateY: -14 * p }] }; } },
  flash: { dur: 600, ease: EOUT, f: (p: number) => { 'worklet'; return { opacity: 1 - c1(p) }; } },
  dropIn: { dur: 800, ease: B(0.3, 1.3, 0.5, 1), f: (p: number) => { 'worklet'; return { transform: [{ translateY: -700 * (1 - p) }, { rotate: `${14 * (1 - p)}deg` }] }; } },
  sealIn: { dur: 700, ease: B(0.2, 1.4, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: Math.max(0.001, p) }, { rotate: `${-368 + 360 * p}deg` }] }; } },
  growX: { dur: 600, ease: B(0.2, 0.9, 0.3, 1), f: (p: number) => { 'worklet'; return { transform: [{ scaleX: Math.max(0.001, p) }] }; } },
  stamp: { dur: 350, ease: B(0.6, 0, 1, 0.7), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: 3.4 - 2.4 * p }, { rotate: `${-40 * (1 - p)}deg` }] }; } },
  conf: { dur: 3000, ease: LIN, loop: 1, f: (p: number) => { 'worklet'; return { transform: [{ translateX: 30 * p }, { translateY: 1020 * p }, { rotate: `${560 * p}deg` }] }; } },
  dealIn: { dur: 550, ease: B(0.2, 1.3, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateY: 480 * (1 - p) }, { scale: 0.5 + 0.5 * p }] }; } },
  flood: { dur: 800, ease: B(0.6, 0, 0.2, 1), f: (p: number) => { 'worklet'; return { transform: [{ scale: Math.max(0.001, p) }] }; } },
  fadeIn: { dur: 250, ease: LIN, f: (p: number) => { 'worklet'; return { opacity: c1(p) }; } },
  fadeOut: { dur: 250, ease: LIN, f: (p: number) => { 'worklet'; return { opacity: 1 - c1(p) }; } },
  grow: { dur: 600, ease: B(0.2, 1.5, 0.4, 1), f: (p: number) => { 'worklet'; return { transform: [{ scaleY: Math.max(0.001, p) }] }; } },
  flip: { dur: 550, ease: B(0.5, 0, 0.8, 0.5), f: (p: number) => { 'worklet'; return { opacity: 1 - c1(p), transform: [{ perspective: 900 }, { rotateX: `${96 * p}deg` }] }; } },
  shake: {
    dur: 500,
    ease: LIN,
    f: (p: number) => {
      'worklet';
      const at = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1];
      return { transform: [{ translateX: lerpK(p, at, [0, -12, 10, -8, 6, -3, 0]) }, { translateY: lerpK(p, at, [0, 7, -8, 5, -4, 2, 0]) }] };
    },
  },
  slam: { dur: 260, ease: B(0.7, 0, 1, 0.6), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: 3.6 - 2.6 * p }, { rotate: `${-19 * (1 - p)}deg` }] }; } },
  dust: { dur: 600, ease: EOUT, f: (p: number) => { 'worklet'; return { opacity: 1 - c1(p), transform: [{ scale: Math.max(0.001, 2.6 * p) }] }; } },
  burstPop: { dur: 450, ease: B(0.2, 1.5, 0.4, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: Math.max(0.001, p) }] }; } },
  collapse: { dur: 700, ease: B(0.2, 1.2, 0.3, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ scale: 1.9 - 0.9 * p }, { rotate: `${9 * (1 - p)}deg` }] }; } },
  flyT: { dur: 700, ease: B(0.2, 1.2, 0.3, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateY: -700 * (1 - p) }] }; } },
  flyB: { dur: 700, ease: B(0.2, 1.2, 0.3, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateY: 700 * (1 - p) }] }; } },
  flyL: { dur: 700, ease: B(0.2, 1.2, 0.3, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateX: -520 * (1 - p) }] }; } },
  flyR: { dur: 700, ease: B(0.2, 1.2, 0.3, 1), f: (p: number) => { 'worklet'; return { opacity: c1(p), transform: [{ translateX: 520 * (1 - p) }] }; } },
} satisfies Record<string, KF>;
type K = keyof typeof KFS;

/** 0 → 1 after `delay`, once or for ever. Settled (or at rest) while photographed. */
function useP(delay: number, dur: number, ease: KF['ease'], loop: Loop = 0) {
  const still = useStill();
  const v = useSharedValue(still ? (loop ? 0 : 1) : 0);
  useEffect(() => {
    if (still) {
      v.value = loop ? 0 : 1;
      return;
    }
    v.value = 0;
    const t1 = withTiming(1, { duration: dur, easing: ease });
    v.value = withDelay(delay, loop ? withRepeat(t1, -1, loop === 2) : t1);
    return () => cancelAnimation(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);
  return v;
}

/** One element moving to one of the prototype's keyframes. */
function Mo({ k, delay = 0, dur, style, children, box }: { k: K; delay?: number; dur?: number; style?: ViewStyle | ViewStyle[]; children?: ReactNode; box?: boolean }) {
  const kf: KF = KFS[k];
  const f = kf.f;
  const v = useP(delay, dur ?? kf.dur, kf.ease, kf.loop ?? 0);
  const st = useAnimatedStyle(() => f(v.value));
  return (
    <Animated.View pointerEvents={box ? 'box-none' : undefined} style={[style, st]}>
      {children}
    </Animated.View>
  );
}

/* ── type and pieces ────────────────────────────────────────────────────── */

/**
 * The prototype's text: system font, 900, letter-spacing -.035em. The line box
 * is the font size and the CSS line-height is made up with margins — a line
 * box shorter than the glyphs clips them on iOS.
 */
function T({
  s,
  c,
  w = '900',
  lh = 0.95,
  ls = -0.035,
  style,
  children,
  lines,
  fit,
}: {
  s: number;
  c?: string;
  w?: TextStyle['fontWeight'];
  lh?: number;
  ls?: number;
  style?: TextStyle | (TextStyle | false | undefined)[];
  children: ReactNode;
  lines?: number;
  fit?: boolean;
}) {
  // ROOM FOR THE LAST GLYPH. Negative tracking shrinks the text box by one
  // letter-space and iOS clips the drawing to it — the 6 of "2026" lost its
  // right side. The padding gives the ink its room; the margin takes the
  // layout back, so nothing moves.
  // only for the script itself: a year or a count keeps the design's tracking in every language
  if (ls < 0 && LOOSE.has(currentLocale()) && !isLatin(children)) ls = 0;
  // a line box of one em cuts the marks stacked above and below these scripts; the
  // margin gives the extra height back, so nothing moves
  // and those scripts want air between lines too: the design's 0.95 leading makes their lines touch
  const tall = TALL.has(currentLocale()) && !isLatin(children) ? 1.4 : 1;
  const room = Math.max(0, -ls) * s + s * 0.05;
  // a tanween over a lam-alef rises past even that line box, and a one-line fitted Text clips to
  // its box: padding is drawing room, the margin takes it back
  const pad = tall > 1 ? s * 0.25 : 0;
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={lines}
      adjustsFontSizeToFit={fit}
      style={[{ fontSize: s, lineHeight: s * tall, marginVertical: ((lh + (tall > 1 ? 0.2 : 0) - tall) * s) / 2 - pad, paddingVertical: pad, paddingHorizontal: room, marginHorizontal: -room, fontWeight: w, letterSpacing: ls * s, color: c }, style as TextStyle]}>
      {children}
    </Text>
  );
}

/** Plain Latin text and digits, as far as can be told without rendering. An element is a CountUp: digits. */
const isLatin = (c: ReactNode): boolean =>
  Array.isArray(c) ? c.every(isLatin) : typeof c === 'string' || typeof c === 'number' ? !/[^\u0000-\u024F]/.test(String(c)) : true;

const abs = (s: ViewStyle): ViewStyle => ({ position: 'absolute', ...s });
const hard = (colour: string, dy: number, dx = 0): ViewStyle => ({ shadowColor: colour, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: dx, height: dy } });
const rot = (deg: number): ViewStyle => ({ transform: [{ rotate: `${deg}deg` }] });

type Word = { t: string; d: number; hl?: boolean } | 'br';

/** `.words`: one word at a time, each landing on its own delay. */
function Words({ s, items, c, style, rowGap = 0, hlBg = Y, hlInk = INK }: { s: number; items: Word[]; c?: string; style?: ViewStyle; rowGap?: number; hlBg?: string; hlInk?: string }) {
  // reversed only where the words run against the frame: a Latin show title in an Arabic deck
  const rtl = items.some((it) => it !== 'br' && /[\u0590-\u08FF]/.test(it.t)) !== RTL.has(currentLocale());
  return (
    // the frame is left-to-right, so a right-to-left sentence has its words laid from the
    // right by hand; `flex-end` keeps the block on the design's left edge. Judged by the
    // words, not the app language: a Latin show title in an Arabic app still reads left to right
    <View style={[{ flexDirection: rtl ? 'row-reverse' : 'row', justifyContent: rtl ? 'flex-end' : 'flex-start', flexWrap: 'wrap', columnGap: s * 0.2, rowGap }, style]}>
      {items.map((it, i) =>
        it === 'br' ? (
          <View key={i} style={{ flexBasis: '100%', height: 0 }} />
        ) : (
          <Mo key={i} k="land" delay={it.d} style={{ maxWidth: '100%' }}>
            {it.hl ? (
              <View style={{ backgroundColor: hlBg, borderRadius: 12, paddingLeft: 10, paddingRight: 12, paddingTop: s * 0.06, paddingBottom: s * 0.1 }}>
                <T s={s} c={hlInk} lh={1}>{it.t}</T>
              </View>
            ) : (
              // a language without spaces is one long item: it shrinks to the line instead of breaking mid-word
              <T s={s} c={c} lines={1} fit>{it.t}</T>
            )}
          </Mo>
        ),
      )}
    </View>
  );
}

/** Counts up from zero after `delay`, easing out — the prototype's `cnt()`. */
function CountUp({ to, delay, ms }: { to: number; delay: number; ms: number }) {
  const still = useStill();
  const [v, setV] = useState(still ? to : 0);
  useEffect(() => {
    if (still) {
      setV(to);
      return;
    }
    let id: ReturnType<typeof setInterval> | undefined;
    const start = Date.now() + delay;
    id = setInterval(() => {
      const x = Math.min(1, Math.max(0, (Date.now() - start) / ms));
      setV(Math.round(to * (1 - Math.pow(1 - x, 3))));
      if (x >= 1 && id) clearInterval(id);
    }, 33);
    return () => clearInterval(id);
  }, [to, delay, ms, still]);
  return <>{n(v)}</>;
}

const TINTS = ['#12456E', '#8A1F74', '#4A1D55', '#D2602F', '#3C0C63', '#17A398', '#3147B8', '#1F6F63'];

type Art = { uri: string | null; title: string };

/** `.p`: a poster, 2:3, radius .07w, the soft drop. */
function P({ a, w, i = 0, shadow = 'soft' }: { a: Art; w: number; i?: number; shadow?: 'soft' | 'none' | ViewStyle }) {
  const r = w * 0.07;
  const tint = TINTS[i % TINTS.length];
  const sh: ViewStyle | null =
    shadow === 'soft' ? { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: w * 0.09, shadowOffset: { width: 0, height: w * 0.08 } } : shadow === 'none' ? null : shadow;
  return (
    <View style={[{ width: w, height: w * 1.5, borderRadius: r, backgroundColor: tint }, sh]}>
      <View style={{ flex: 1, borderRadius: r, overflow: 'hidden' }}>
        {a.uri ? (
          <Image source={{ uri: a.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" recyclingKey={a.uri} />
        ) : (
          <View style={{ flex: 1, justifyContent: 'flex-end', padding: w * 0.08 }}>
            <T s={w * 0.125} c="#FFFFFF" lh={1} ls={0} lines={4} style={{ textTransform: 'uppercase' }}>
              {a.title}
            </T>
          </View>
        )}
      </View>
    </View>
  );
}

/** `repeating-conic-gradient`: wedges of `deg` from the centre, every other one painted. */
function Burst({ size, deg, colour, base }: { size: number; deg: number; colour: string; base?: string }) {
  const R = size / 2;
  const half = R * Math.tan(((deg / 2) * Math.PI) / 180) * 1.02;
  const count = Math.round(360 / (deg * 2));
  return (
    <View style={{ width: size, height: size, borderRadius: R, overflow: 'hidden', backgroundColor: base }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={abs({ left: 0, top: 0, width: size, height: size, transform: [{ rotate: `${i * deg * 2 + deg / 2}deg` }] })}>
          <View
            style={abs({
              left: R - half,
              top: 0,
              width: 0,
              height: 0,
              borderLeftWidth: half,
              borderRightWidth: half,
              borderTopWidth: R,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderTopColor: colour,
            })}
          />
        </View>
      ))}
    </View>
  );
}

const CONF = [
  { l: 0.06, c: Y, d: 100, ms: 3000 },
  { l: 0.2, c: '#FF4FA3', d: 900, ms: 2600 },
  { l: 0.34, c: '#7CF5C4', d: 400, ms: 3400 },
  { l: 0.48, c: CREAM, d: 1400, ms: 3000 },
  { l: 0.62, c: '#19D3FF', d: 600, ms: 2800 },
  { l: 0.76, c: '#FF7A1A', d: 1800, ms: 3000 },
  { l: 0.9, c: Y, d: 1100, ms: 3300 },
];

function Confetti() {
  const still = useStill();
  if (still) return null;
  return (
    <View style={abs({ left: 0, top: 0, right: 0, bottom: 0 })}>
      {Array.from({ length: 14 }, (_, i) => {
        const c = CONF[i % 7]!;
        const dot = i >= 7;
        return (
          <Mo
            key={i}
            k="conf"
            delay={c.d}
            dur={dot ? 3800 : c.ms}
            style={abs({ left: FW * (c.l + (dot ? 0.07 : 0)), top: -40, width: dot ? 11 : 12, height: dot ? 11 : 20, borderRadius: dot ? 6 : 3, backgroundColor: c.c })}
          />
        );
      })}
    </View>
  );
}

/** The story bar segment that is playing. */
function Fill({ progress, colour }: { progress: SharedValue<number>; colour: string }) {
  const st = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  return <Animated.View style={[{ height: '100%', backgroundColor: colour }, st]} />;
}

/**
 * THE FRAME: the prototype's 430×932 stage, scaled to the room it is given and
 * centred on a ground of the card's own colour. Story bar and header are the
 * stage's chrome (dark ink on light cards). `children` are pictures and never
 * take a touch; `controls` (chips, picks, buttons) sit above them.
 */
function Frame({ bg, light = false, children, controls, entry = 'zoomIn' }: { bg: string; light?: boolean; children: ReactNode; controls?: ReactNode; entry?: 'zoomIn' | 'up' }) {
  const { W, H } = useContext(Dims);
  const { handle, name } = useContext(HandleCtx);
  const k = Math.min(W / FW, H / FH);
  return (
    <View pointerEvents="box-none" style={{ width: W, height: H, backgroundColor: bg, overflow: 'hidden' }}>
      <View pointerEvents="box-none" style={abs({ left: (W - FW) / 2, top: (H - FH) / 2, width: FW, height: FH, direction: RTL.has(currentLocale()) ? 'rtl' : 'ltr', transform: [{ scale: k }] })}>
        <Mo k={entry === 'up' ? 'flyB' : 'zoomIn'} box style={abs({ left: 0, top: 0, width: FW, height: FH })}>
          <View pointerEvents="none" style={abs({ left: 0, top: 0, width: FW, height: FH })}>
            {children}
          </View>
          {controls ? (
            <View pointerEvents="box-none" style={abs({ left: 0, top: 0, width: FW, height: FH })}>
              {controls}
            </View>
          ) : null}
        </Mo>
      </View>
      <StoryChrome light={light} handle={handle} name={name} />
    </View>
  );
}

// on every card, not only the last: most people share one card, not the deck
const HandleCtx = createContext<{ handle: string | null; name: string | null }>({ handle: null, name: null });

/**
 * THE STORY'S CHROME, the full width of whatever it is laid over: the segment
 * bar (never photographed) and the OpenTV Wrapped line. The month deck wears
 * the same one, so the two Wrappeds open the same way.
 */
export function StoryChrome({ light = false, handle, name }: { light?: boolean; handle: string | null; name?: string | null }) {
  const deck = useContext(YearDeckContext);
  const still = useStill();
  const c = light ? INK : '#FFFFFF';
  return (
    <View pointerEvents="none" style={abs({ left: 0, right: 0, top: 0 })}>
      {deck && !still ? (
        <View style={abs({ left: 10, right: 10, top: 10, flexDirection: 'row', gap: 3 })}>
          {Array.from({ length: deck.count }, (_, j) => (
            <View key={j} style={{ flex: 1, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: light ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.36)' }}>
              {j < deck.index || (j === deck.index && j === deck.count - 1) ? (
                <View style={{ flex: 1, backgroundColor: c }} />
              ) : j === deck.index ? (
                <Fill progress={deck.progress} colour={c} />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={abs({ left: 14, right: 14, top: 24, flexDirection: 'row', alignItems: 'center', gap: 8 })}>
        <Image source={APP_ICON} style={{ width: 26, height: 26, borderRadius: 7 }} />
        <T s={13} w="800" ls={0} lh={1} c={c}>OpenTV Wrapped</T>
        {handle || name ? (
          // the profile's address, not just the handle: a card seen alone should lead back to the person
          <T s={13} w="700" ls={0} lh={1} c={c} lines={1} fit style={{ marginStart: 'auto', opacity: 0.85, maxWidth: 230 }}>
            {handle ? `${SITE_HOST}/@${handle}` : name}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/* ── data helpers ───────────────────────────────────────────────────────── */

const hoursOf = (d: Wrapped) => Math.round(d.minutes / 60);
const year = (d: Wrapped) => d.start.slice(0, 4);
const loc = () => intlTag(currentLocale());
const fmtDay = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(loc(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** The deck's own strings, `wrappedYear.deck.*`. */
const tk = (k: string, vars?: Record<string, unknown>) => tt(`wrappedYear.deck.${k}`, vars);
const hoursText = (m: number) =>
  m >= 120 ? tk('durHours', { count: Math.round(m / 60) }) : m >= 60 ? tk('durHm', { h: Math.floor(m / 60), m: m % 60 }) : tk('durMin', { m });
/**
 * A LINE WITH A LIVE NUMBER IN IT. The translation says where the number goes
 * (`{{n}}`); the card puts a counting node there. So "13 shows." and
 * "13 مسلسلًا." keep their own word order and the number still counts up.
 */
const SLOT = '\u0001';
function around(k: string, count: number): [string, string] {
  const line = tk(k, { count, n: SLOT });
  const i = line.indexOf(SLOT);
  return i < 0 ? [line, ''] : [line.slice(0, i), line.slice(i + 1)];
}
/**
 * A SENTENCE AS LANDING WORDS: split on spaces, `*like this*` is the
 * highlighted run, a newline is a forced break. A language without spaces is
 * one item, which lands whole and wraps inside itself.
 */
function wordsOf(line: string, from: number, step: number): Word[] {
  const out: Word[] = [];
  let d = from;
  // t() opens Arabic and Hebrew lines with a direction mark; as a word of its own it is a gap
  for (const m of line.replace(/\u200F/g, '').match(/\*[^*]+\*|\n|[^\s*]+/g) ?? []) {
    const prev = out[out.length - 1];
    if (m === '\n') out.push('br');
    // punctuation left alone after a highlight wraps to a line of its own; the chip ends the thought
    else if (prev && prev !== 'br' && prev.hl && /^[.。،,:;!?]+$/.test(m)) continue;
    else {
      out.push(m.startsWith('*') ? { t: m.slice(1, -1), d, hl: true } : { t: m, d });
      d += step;
    }
  }
  return out;
}
/** Tight tracking is drawn for Latin capitals; it tears joined and stacked scripts apart. */
const RTL = new Set(['ar', 'he']);
/** Digits read left to right in every language; in a mirrored frame the row still sits on its leading edge. */
const DIGITS = (): ViewStyle => (RTL.has(currentLocale()) ? { flexDirection: 'row-reverse', justifyContent: 'flex-end' } : { flexDirection: 'row' });
const TALL = new Set(['ar', 'hi', 'th', 'vi']);
const LOOSE = new Set(['ar', 'he', 'hi', 'th', 'ja', 'ko', 'zh-Hant']);
const showCount = (d: Wrapped) => d.newShows + d.continuedShows;

/** Every title with art, shows first, then films best-rated first. */
function arts(d: Wrapped): Art[] {
  const out: Art[] = [...d.topShows.map((s) => ({ uri: s.poster, title: s.name })), ...topFilms(d).map((f) => ({ uri: f.poster, title: f.title }))];
  for (const f of d.filmList) if (!out.some((a) => a.title === f.title)) out.push({ uri: f.poster, title: f.title });
  return out.length > 0 ? out : [{ uri: null, title: 'OpenTV' }];
}
const cyc = <A,>(list: A[], i: number) => list[i % list.length]!;

/** Five stars as the ticket writes them: ★★★★½. */
function starText(stars10: number | null) {
  if (stars10 == null) return '';
  const s = Math.round(stars10) / 2;
  return '★'.repeat(Math.floor(s)) + (s % 1 >= 0.5 ? '½' : '');
}

/** A REWATCH WEARS ITS MARK WHEREVER ITS POSTER IS (5 Dec): a rewatched film counts
 *  in the year, so on every card it must not pass for a first viewing. The yellow ↻
 *  seal of the rewatch card, sized to the poster, on its top corner. */
const againOf = (d: Wrapped) => new Set(d.rewatched.map((x) => x.title));
function RewatchMark({ w }: { w: number }) {
  const s = Math.max(20, w * 0.42);
  return (
    <View style={[abs({ end: -s * 0.28, top: -s * 0.28, width: s, height: s, borderRadius: s / 2, backgroundColor: Y, alignItems: 'center', justifyContent: 'center' }), hard('rgba(0,0,0,0.4)', 2, 2)]}>
      <RewatchGlyph size={Math.round(s * 0.62)} color="#000" />
    </View>
  );
}

/* ── 1 intro ────────────────────────────────────────────────────────────── */

function Intro({ d }: CardProps) {
  const still = useStill();
  const a = arts(d);
  const lane = (off: number) => Array.from({ length: 12 }, (_, i) => ({ art: cyc(a, off + (i % 6)), i: off + (i % 6) }));
  return (
    <Frame bg="#3A0CA3">
      {/* THE OPENING FRAME IS NEVER EMPTY (3 Dec): the shapes and the year are
          there almost at once, the lanes already moving; only the words follow. */}
      <Mo k="pop" delay={250} style={abs({ right: -150, bottom: -130 })}>
        <Mo k="spin">
          <Burst size={460} deg={12} colour={Y} base="#FFB800" />
        </Mo>
      </Mo>
      <Mo k="pop" delay={0} style={abs({ left: -120, top: -70, width: 330, height: 300, backgroundColor: '#FF4FA3', borderTopLeftRadius: 140, borderTopRightRadius: 150, borderBottomRightRadius: 150, borderBottomLeftRadius: 115 })} />
      <View style={abs({ left: -90, top: 366, width: 620, height: 368, ...rot(-9) })}>
        <Mo k="lanesIn" delay={0} style={{ gap: 14 }}>
          {[0, 6].map((off) => (
            <Mo key={off} k={off ? 'laneR' : 'laneL'} style={{ flexDirection: 'row', gap: 12, width: 1548 }}>
              {lane(off).map((q, i) => (
                <P key={i} a={q.art} w={118} i={q.i} />
              ))}
            </Mo>
          ))}
        </Mo>
      </View>
      <View style={abs({ left: 22, right: 22, top: 86, alignItems: 'flex-start' })}>
        <Mo k="land" delay={80}>
          <T s={138} c={Y} lh={0.85} ls={-0.06}>{year(d)}.</T>
        </Mo>
        <Words s={52} c={CREAM} style={{ marginTop: 10 }} items={wordsOf(tk('intro'), 450, 90)} />
      </View>
      <View style={abs({ left: 22, bottom: 84, ...rot(-4) })}>
        <Mo k="pop" delay={1200}>
          <View style={[{ backgroundColor: Y, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 14, borderRadius: 18 }, hard('rgba(0,0,0,0.35)', 9, 8)]}>
            <T s={46} c={INK} lines={1} fit style={{ maxWidth: 330 }}>{tk('introCta')}</T>
          </View>
        </Mo>
      </View>
      {still ? null : (
        // `nudge` only moves it: without the fade it sat there from the first frame, before anything else
        <Mo k="up" delay={1800} style={abs({ right: 20, bottom: 34 })}>
          <Mo k="nudge" delay={2400}>
            <T s={15} w="800" ls={0.01} c={CREAM}>{tk('introTap')}</T>
          </Mo>
        </Mo>
      )}
    </Frame>
  );
}

/* ── 2 hours ────────────────────────────────────────────────────────────── */

/** Rounded the way a person guesses. */
function nice(x: number) {
  if (x < 20) return Math.max(1, Math.round(x));
  if (x < 200) return Math.round(x / 10) * 10;
  return Math.round(x / 50) * 50;
}

function Reel({ digit, i, size }: { digit: number; i: number; size: number }) {
  const p = useP(250, 1500 + 500 * i, B(0.1, 0.75, 0.2, 1));
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: -(10 + digit) * 170 * p.value }] }));
  return (
    <View style={[{ flex: 1, height: 170, borderRadius: 26 }, hard('rgba(0,0,0,0.22)', 12)]}>
      <View style={{ flex: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: INK }}>
        <Animated.View style={st}>
          {Array.from({ length: 20 }, (_, j) => (
            <View key={j} style={{ height: 170, alignItems: 'center', justifyContent: 'center', paddingTop: size * 0.11 }}>
              <T s={size} c={Y} lh={1}>{j % 10}</T>
            </View>
          ))}
        </Animated.View>
      </View>
    </View>
  );
}

function Hours({ d }: CardProps) {
  // ponytail: the guess is off — its chips took no touches on the phone (3 Dec). The ask
  // phase stays below; give usePhase a 1 once the touch path is proven in a simulator.
  const [ph, advance] = usePhase(0);
  const [guess, setGuess] = useState<'under' | 'about' | 'over' | null>(null);
  const h = hoursOf(d);
  const digits = String(h).split('').map(Number);
  const size = digits.length <= 3 ? 150 : Math.round(450 / digits.length);
  const days = Math.round(h / 24);
  const chips = [
    { g: 'under' as const, label: `Under ${n(nice(h * 0.6))}` },
    { g: 'about' as const, label: `About ${n(nice(h))}` },
    { g: 'over' as const, label: `Over ${n(nice(h * 1.6))}` },
  ];
  const react = guess === 'about' ? 'You know yourself well.' : guess === 'under' ? 'More than you thought!' : guess === 'over' ? 'Less than you thought!' : null;
  return (
    <Frame
      bg="#FF3B2F"
      controls={
        ph === 0 ? (
          <View style={abs({ left: 22, right: 22, top: 524, flexDirection: 'row', gap: 10 })}>
            {chips.map((c, i) => (
              <Mo key={c.g} k="pop" delay={1300 + i * 100} style={{ flex: 1 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setGuess(c.g);
                    advance();
                  }}
                  style={[{ height: 62, borderRadius: 31, backgroundColor: CREAM, alignItems: 'center', justifyContent: 'center' }, hard('rgba(0,0,0,0.22)', 6)]}>
                  <T s={17} c={INK} lh={1}>{c.label}</T>
                </Pressable>
              </Mo>
            ))}
          </View>
        ) : null
      }>
      <Mo k="spin" style={abs({ left: -485, top: -300 })}>
        <Burst size={1400} deg={10} colour="rgba(255,241,214,0.16)" />
      </Mo>
      <Mo k="bob" style={abs({ right: -70, bottom: -90, width: 260, height: 260, borderRadius: 130, backgroundColor: Y })} />
      {ph === 0 ? (
        <>
          <Words
            s={58}
            c={CREAM}
            style={abs({ left: 22, right: 22, top: 92 })}
            items={[{ t: 'How', d: 300 }, { t: 'many', d: 400 }, { t: 'hours', d: 500 }, { t: 'of TV', d: 600 }, { t: 'this', d: 700 }, { t: 'year?', d: 800 }]}
          />
          <View style={abs({ left: 22, right: 22, top: 300, gap: 12, ...DIGITS() })}>
            {[0, 1, 2].map((i) => (
              <Mo key={i} k="pop" delay={900 + i * 100} style={{ flex: 1 }}>
                <View style={[{ height: 170, borderRadius: 26, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }, hard('rgba(0,0,0,0.22)', 12)]}>
                  <T s={150} c={CREAM} lh={1}>?</T>
                </View>
              </Mo>
            ))}
          </View>
          <Mo k="up" delay={2000} style={abs({ left: 22, right: 22, top: 618 })}>
            <T s={17} w="700" ls={0} c={CREAM} style={{ textAlign: 'center' }}>Take a guess, or tap to spin</T>
          </Mo>
        </>
      ) : (
        <>
          <Mo k="land" style={abs({ left: 22, right: 22, top: 214, alignItems: 'flex-start' })}>
            <T s={56} c={CREAM} lines={1} fit>{tk('hoursBefore')}</T>
          </Mo>
          <View style={abs({ left: 22, right: 22, top: 300, gap: 12, ...DIGITS() })}>
            {digits.map((dg, i) => (
              <Reel key={i} digit={dg} i={i} size={size} />
            ))}
          </View>
          <Mo k="land" delay={2700} style={abs({ left: 22, right: 22, top: 500, alignItems: 'flex-start' })}>
            <T s={64} c={CREAM} lines={1} fit>{tk('hoursAfter', { count: h })}</T>
          </Mo>
          {days >= 1 ? (
            <View style={abs({ left: 22, top: 598, ...rot(-3) })}>
              <Mo k="pop" delay={3200}>
                <View style={{ backgroundColor: INK, paddingTop: 12, paddingHorizontal: 18, paddingBottom: 15, borderRadius: 16 }}>
                  <T s={34} c={Y} lines={1} fit style={{ maxWidth: 340 }}>{tk('hoursDays', { count: days })}</T>
                </View>
              </Mo>
            </View>
          ) : null}
          {react ? (
            <Mo k="up" delay={3600} style={abs({ left: 24, right: 22, top: 700 })}>
              <T s={24} w="800" ls={-0.01} c={CREAM}>{react}</T>
            </Mo>
          ) : null}
        </>
      )}
    </Frame>
  );
}

/* ── 3 everything ───────────────────────────────────────────────────────── */

/** Every title in the order it was watched: the heap is laid oldest first, so the latest lands on top. */
function artsByDate(d: Wrapped): (Art & { film?: boolean })[] {
  const all = [...(d.heapShows ?? d.topShows).map((s) => ({ uri: s.poster, title: s.name, at: s.lastAt, film: false })), ...d.filmList.map((f) => ({ uri: f.poster, title: f.title, at: f.at, film: true }))];
  const seen = new Set<string>();
  const out = all.sort((x, y) => x.at.localeCompare(y.at)).filter((x) => !seen.has(x.title) && !!seen.add(x.title));
  return out.length > 0 ? out : [{ uri: null, title: 'OpenTV' }];
}

function Everything({ d }: CardProps) {
  const a = artsByDate(d);
  const shows = showCount(d);
  const quiet = a.length < 5;
  // THE HEAP GROWS WITH THE YEAR (3 Dec): 39 places of 62pt up to 39 titles, then
  // smaller posters in more rows, up to ~100, and the rest as +N, so 720 titles look like 720 and not 39.
  // At 62 the geometry is the design's own: 65 across, 64 up, the top two rows one and two short.
  const total = a.length;
  // ponytail: at most ~100 (96 at 46pt) — smaller read as noise, not as a year (3 Dec)
  const w = total <= 39 ? 62 : total <= 80 ? 50 : 46;
  const full = total <= 39 ? 7 : Math.floor(466 / (w * 1.05));
  const rowsN = total <= 39 ? 6 : Math.floor((836 - 330) / (w * 1.03)) + 1;
  const rows = Array.from({ length: rowsN }, (_, r) => full - Math.max(0, r - (rowsN - 3)));
  const shown = a.slice(-rows.reduce((x, y) => x + y, 0));
  const pile: { art: Art; i: number; x: number; y: number; w: number; r: number; dl: number }[] = [];
  if (quiet) {
    a.slice(0, 4).forEach((art, j) => pile.push({ art, i: j, x: 4 + j * 91, y: 440 + Math.round(Math.abs(j - 1.5) * 22), w: 150, r: [-9, -3, 4, 10][j]!, dl: 500 + j * 220 }));
  } else {
    const k1 = w / 62;
    // the drop takes the same ~1.5 s however many rows there are
    const rowMs = Math.round(1440 / rowsN);
    let k = 0;
    rows.forEach((cols, r) => {
      for (let c = 0; c < cols; c++) {
        const j = (k * 7 + 3) % 97;
        // each title once before any comes round again, and never beside itself
        const ix = k;
        if (ix >= shown.length) continue;
        pile.push({
          art: shown[ix]!,
          i: ix,
          x: Math.round(-18 + (full - cols) * w * 0.52 + c * w * 1.05 + ((j % 13) - 6) * k1),
          y: Math.round(836 - r * w * 1.03 + ((j % 9) - 4) * k1),
          w,
          r: (j % 29) - 14,
          dl: 350 + r * rowMs + ((c * 3) % 7) * 45,
        });
        k++;
      }
    });
    // NEVER THE SAME POSTER TWICE: the heap stops when the titles run out
    pile.length = Math.min(pile.length, a.length);
  }
  // MORE THAN THE HEAP HOLDS: the rest is a number on the pile, not left unsaid —
  // shows and films apart, in the headline's own colours (yellow shows, cream films)
  const inPile = new Set(pile.map((q) => q.art.title));
  const restOf = (film: boolean) => (quiet ? 0 : a.filter((x) => !!x.film === film && !inPile.has(x.title)).length);
  const rests = [
    { v: restOf(false), icon: 'tv' as const, bg: Y },
    { v: restOf(true), icon: 'film' as const, bg: CREAM },
  ].filter((x) => x.v > 0);
  const heapTop = Math.round(836 - (rowsN - 1) * w * 1.03);
  // A REWATCH WEARS ITS MARK HERE TOO (5 Dec): a rewatched film counts in the year, and
  // without the ↻ the heap passed it off as a first viewing
  const again = againOf(d);
  return (
    <Frame bg="#1F3DFF">
      <Mo k="spin" style={abs({ right: -160, top: 300, width: 340, height: 340, borderRadius: 170, borderWidth: 40, borderColor: '#FF4FA3', borderStyle: 'dashed' })} />
      {pile.map((q, i) => (
        <Mo key={i} k="fall" delay={q.dl} style={abs({ left: q.x, top: q.y })}>
          <View style={rot(q.r)}>
            <P a={q.art} w={q.w} i={q.i} />
            {again.has(q.art.title) ? <RewatchMark w={q.w} /> : null}
          </View>
        </Mo>
      ))}
      <View style={abs({ end: 12, top: heapTop - 40, flexDirection: 'row', gap: 8 })}>
        {rests.map((x, i) => (
          <Mo key={x.icon} k="stamp" delay={2000 + i * 180} dur={300} style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 30, backgroundColor: x.bg }, rot(i ? 5 : -4), hard('rgba(0,0,0,0.4)', 5, 4)]}>
            <Ionicons name={x.icon} size={20} color="#000" />
            <T s={24} c="#000" lh={1} ls={-0.03}>{`+${n(x.v)}`}</T>
          </Mo>
        ))}
      </View>
      <View style={abs({ left: 22, right: 22, top: 92, alignItems: 'flex-start' })}>
        <Mo k="up" delay={300}>
          <T s={24} w="800" ls={-0.01} c={CREAM}>{tk('everything')}</T>
        </Mo>
        {shows > 0 ? (
          <Mo k="land" delay={2200} style={{ marginTop: 16, ...rot(-3) }}>
            <T s={68} lh={0.92} c={Y} lines={1} fit>
              {around('showsCount', shows)[0]}
              <CountUp to={shows} delay={2300} ms={700} />
              {around('showsCount', shows)[1]}
            </T>
          </Mo>
        ) : null}
        {d.films > 0 ? (
          <Mo k="land" delay={2600}>
            <T s={68} lh={0.92} c={CREAM} lines={1} fit>
              {around('filmsCount', d.films)[0]}
              <CountUp to={d.films} delay={2700} ms={700} />
              {around('filmsCount', d.films)[1]}
            </T>
          </Mo>
        ) : null}
      </View>
    </Frame>
  );
}

/* ── 4 guess your #1 show ───────────────────────────────────────────────── */

function Number1({ d }: CardProps) {
  const top = d.topShows[0]!;
  // off with the hours guess, for the same reason: posters that cannot be tapped
  const canAsk = false as boolean;
  const [ph, advance] = usePhase(canAsk ? 1 : 0);
  const [pick, setPick] = useState<boolean | null>(null);
  // the right answer is not always in the middle
  const at = top.episodes % 3;
  const others = d.topShows.slice(1, 3);
  const picks = [...others];
  picks.splice(at, 0, top);
  const words = `${top.name}.`.split(' ');
  const size = top.name.length > 18 ? 58 : 82;
  const full = top.poster ?? top.backdrop;
  return (
    <Frame
      bg={ph === 0 ? CREAM : INK}
      light={ph === 0}
      controls={
        ph === 0 ? (
          <View style={abs({ left: 24, right: 24, top: 310, flexDirection: 'row', justifyContent: 'space-between' })}>
            {picks.map((s, i) => (
              <View key={s.id} style={{ marginTop: i === 1 ? 26 : 0, ...rot([-6, 2, 6][i]!) }}>
                <Mo k="pop" delay={1100 + i * 200}>
                  <Mo k="bob" delay={1700 + i * 400}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Guess ${s.name}`}
                      onPress={() => {
                        setPick(s.id === top.id);
                        advance();
                      }}>
                      <P a={{ uri: s.poster, title: s.name }} w={118} i={i} />
                    </Pressable>
                  </Mo>
                </Mo>
              </View>
            ))}
          </View>
        ) : null
      }>
      {ph === 0 ? (
        <>
          <View style={abs({ right: -6, top: 560 })}>
            <Mo k="bob">
              <T s={280} c="#FF4FA3" lh={1} style={rot(14) as TextStyle}>?</T>
            </Mo>
          </View>
          <View style={abs({ left: 6, top: 640 })}>
            <Mo k="bob">
              <T s={180} c="#1F3DFF" lh={1} style={rot(-18) as TextStyle}>?</T>
            </Mo>
          </View>
          <Words
            s={60}
            c={INK}
            style={abs({ left: 22, right: 22, top: 92 })}
            items={[{ t: 'Can', d: 300 }, { t: 'you', d: 400 }, { t: 'guess', d: 500 }, { t: 'your', d: 700 }, { t: '#1 show?', d: 800, hl: true }]}
          />
          <Mo k="up" delay={2000} style={abs({ left: 0, right: 0, top: 540 })}>
            <T s={20} w="800" ls={0} c={INK} style={{ textAlign: 'center' }}>Tap your guess</T>
          </Mo>
        </>
      ) : (
        <>
          <Mo k="pfill" style={abs({ left: 0, top: 0, width: FW, height: FH })}>
            {full ? <Image source={{ uri: full }} style={{ width: FW, height: FH }} contentFit="cover" /> : <View style={{ flex: 1, backgroundColor: TINTS[0] }} />}
          </Mo>
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} locations={[0, 0.2]} style={abs({ left: 0, top: 0, width: FW, height: FH })} />
          {/* a real poster can be pale at the bottom; the design's were dark */}
          <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']} locations={[0.45, 1]} style={abs({ left: 0, top: 0, width: FW, height: FH })} />
          {pick != null ? (
            <View style={abs({ right: 22, top: 92, ...rot(5) })}>
              <Mo k="pop" delay={600}>
                <View style={{ backgroundColor: Y, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 13, borderRadius: 14 }}>
                  <T s={28} c={INK}>{pick ? 'You got it!' : 'Not quite!'}</T>
                </View>
              </Mo>
            </View>
          ) : null}
          <View style={abs({ left: 22, right: 22, bottom: 70, alignItems: 'flex-start' })}>
            <Mo k="up" delay={800}>
              <T s={28} w="800" ls={-0.01} c={CREAM}>{tk('top1')}</T>
            </Mo>
            <Words s={size} c={CREAM} style={{ marginTop: 8 }} items={words.map((t1, i) => ({ t: t1, d: 1000 + i * 200 }))} />
            <Mo k="up" delay={1600} style={{ marginTop: 16 }}>
              <T s={30} c={Y}>
                {around('episodesCount', top.episodes)[0]}
                <CountUp to={top.episodes} delay={1500} ms={800} />
                {around('episodesCount', top.episodes)[1]} {hoursText(top.minutes)}.
              </T>
            </Mo>
          </View>
        </>
      )}
    </Frame>
  );
}

/* ── 5 top shows ────────────────────────────────────────────────────────── */

function Top5Shows({ d }: CardProps) {
  const list = d.topShows.slice(0, 5);
  const quiet = list.length <= 3;
  return (
    <Frame bg="#FF7A1A" light>
      <Mo k="land" delay={200} style={abs({ left: 22, top: 84 })}>
        <T s={44} c={INK} lines={1} fit style={{ maxWidth: 386 }}>{tk('topShows', { count: list.length })}</T>
      </Mo>
      <View style={abs({ left: 16, right: 16, top: 158, gap: quiet ? 14 : 10 })}>
        {list.map((s, j) => {
          const first = j === 0;
          const w = quiet ? (first ? 110 : 92) : first ? 96 : 58;
          const num = quiet ? (first ? 104 : 76) : first ? 100 : 58;
          const numW = quiet ? (first ? 58 : 50) : first ? 56 : 40;
          const name = quiet ? (first ? 28 : 30) : first ? 32 : 24;
          return (
            <Mo key={s.id} k="rowIn" delay={400 + (list.length - 1 - j) * 480 + (first ? 250 : 0)}>
              <View
                style={[
                  { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: first ? INK : CREAM, borderRadius: 22, paddingVertical: first ? 14 : 10, paddingHorizontal: 16 },
                  hard('rgba(0,0,0,0.18)', 8),
                  rot(j % 2 === 0 ? -1.2 : 1),
                ]}>
                <T s={num} c={first ? Y : INK} lh={1} style={{ width: numW, textAlign: 'center' }}>{j + 1}</T>
                <P a={{ uri: s.poster, title: s.name }} w={w} i={j} shadow="none" />
                <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
                  <T s={name} lh={1} c={first ? Y : INK} lines={2}>{s.name}</T>
                  <T s={quiet ? 20 : first ? 19 : 17} w="700" ls={0} lh={1} c={first ? CREAM : INK} style={{ opacity: first ? 1 : 0.75 }}>
                    {hoursText(s.minutes)}
                  </T>
                </View>
              </View>
            </Mo>
          );
        })}
      </View>
    </Frame>
  );
}

/* ── 6 top films ────────────────────────────────────────────────────────── */

function Top5Films({ d }: CardProps) {
  const list = topFilms(d);
  const again = againOf(d);
  return (
    <Frame bg="#7CF5C4" light>
      {/* the zigzag along the bottom: downward teeth, 40 apart */}
      {Array.from({ length: 12 }, (_, i) => (
        <View
          key={i}
          style={abs({ left: i * 40 - 20, top: FH - 40, width: 0, height: 0, borderLeftWidth: 20, borderRightWidth: 20, borderTopWidth: 20, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: INK })}
        />
      ))}
      <Mo k="land" delay={200} style={abs({ left: 22, top: 84 })}>
        <T s={44} c={INK} lines={1} fit style={{ maxWidth: 386 }}>{tk('topFilms', { count: list.length })}</T>
      </Mo>
      <View style={abs({ left: 18, right: 18, top: 158, gap: 14 })}>
        {list.map((f, j) => (
          <Mo key={j} k="tkIn" delay={300 + j * 120}>
            <View style={[{ flexDirection: 'row', height: 118 }, hard('rgba(0,0,0,0.18)', 8), rot(j % 2 === 0 ? -1 : 1)]}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 13, backgroundColor: CREAM, borderTopLeftRadius: 16, borderBottomLeftRadius: 16, minWidth: 0 }}>
                <View>
                  <P a={{ uri: f.poster, title: f.title }} w={56} i={j + 3} shadow="none" />
                  {again.has(f.title) ? <RewatchMark w={56} /> : null}
                </View>
                <View style={{ flex: 1, gap: 8, minWidth: 0 }}>
                  <T s={22} lh={1} c={INK} lines={2}>{f.title}</T>
                  {f.stars != null ? (
                    <T s={20} lh={1} ls={0.1} c="#E0241A">{starText(f.stars)}</T>
                  ) : f.year ? (
                    <T s={17} w="700" ls={0} lh={1} c={INK} style={{ opacity: 0.6 }}>{f.year}</T>
                  ) : null}
                </View>
                {/* the perforation */}
                <View style={abs({ right: 0, top: 0, bottom: 0, width: 3, justifyContent: 'space-between', paddingVertical: 2 })}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <View key={i} style={{ width: 3, height: 6, backgroundColor: INK }} />
                  ))}
                </View>
              </View>
              <Mo k="tear" delay={1300 + j * 300} style={{ width: 84, transformOrigin: 'left top' }}>
                <View style={{ flex: 1, backgroundColor: CREAM, borderTopRightRadius: 16, borderBottomRightRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                  <T s={12} w="800" ls={0.04} lh={1} c={INK}>{tk('no')}</T>
                  <T s={56} lh={1} c={INK}>{j + 1}</T>
                </View>
              </Mo>
            </View>
          </Mo>
        ))}
      </View>
    </Frame>
  );
}

/* ── 7 film of the year ─────────────────────────────────────────────────── */

function FilmOfYear({ d }: CardProps) {
  const film = filmOfYear(d)!;
  const [ph, advance] = usePhase(1);
  // the drumroll reveals itself after a beat
  useEffect(() => {
    if (ph !== 0) return;
    const id = setTimeout(advance, 2400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ph]);
  const lead = wordsOf(tk('filmLead'), 200, 200);
  const full = Math.floor(Math.round(film.stars ?? 0) / 2);
  const same = d.filmList.filter((f) => (f.stars ?? 0) >= (film.stars ?? 0)).length;
  return (
    <Frame bg="#160B2E">
      {ph === 0 ? (
        <>
          <Mo k="drum" style={abs({ left: 65, top: 470, width: 300, height: 300 })}>
            <View style={abs({ left: -60, top: -60, width: 420, height: 420, borderRadius: 210, backgroundColor: 'rgba(255,212,0,0.12)' })} />
            <View style={abs({ left: -26, top: -26, width: 352, height: 352, borderRadius: 176, backgroundColor: 'rgba(255,212,0,0.25)' })} />
            <View style={{ width: 300, height: 300, borderRadius: 150, backgroundColor: Y }} />
          </Mo>
          <View style={abs({ left: 22, right: 22, top: 120, flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, alignItems: 'flex-end' })}>
            <Words s={60} c={CREAM} items={lead.slice(0, -1)} />
            {/* "is" and its dots share a line of their own: left to wrap, the
                dots fell alone onto a third line, under "of" */}
            <View style={{ width: '100%', flexDirection: 'row', alignItems: 'flex-end', columnGap: 14 }}>
              <Words s={60} c={CREAM} items={lead.slice(-1)} />
              <Mo k="fadeIn" delay={1400} style={{ flexDirection: 'row', gap: 8, paddingBottom: 12 }}>
                {[0, 150, 300].map((dl) => (
                  <Mo key={dl} k="dot" delay={1400 + dl} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: Y }} />
                ))}
              </Mo>
            </View>
          </View>
        </>
      ) : (
        <>
          <Mo k="spin" style={abs({ left: -485, top: -400 })}>
            <Burst size={1400} deg={8} colour="rgba(255,212,0,0.2)" />
          </Mo>
          <Confetti />
          <Mo k="up" delay={200} style={abs({ left: 0, right: 0, top: 86 })}>
            <T s={24} w="800" ls={0} c={Y} style={{ textAlign: 'center' }}>{tk('filmTitle')}</T>
          </Mo>
          <View style={abs({ left: 90, top: 126, ...rot(-4) })}>
            <Mo k="dropIn" delay={150}>
              <P a={{ uri: film.poster, title: film.title }} w={250} i={6} />
              {againOf(d).has(film.title) ? <RewatchMark w={150} /> : null}
            </Mo>
          </View>
          <Mo k="land" delay={700} style={abs({ left: 10, right: 10, top: 540 })}>
            <T s={film.title.length > 18 ? 34 : 46} c={CREAM} lines={2} style={{ textAlign: 'center' }}>{film.title}</T>
          </Mo>
          <View style={abs({ left: 0, right: 0, top: 616, flexDirection: 'row', justifyContent: 'center', gap: 10 })}>
            {Array.from({ length: full }, (_, j) => (
              <Mo key={j} k="stamp" delay={1000 + j * 250} style={{ width: 66, height: 66, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="star" size={66} color={Y} />
              </Mo>
            ))}
          </View>
          <Mo k="up" delay={2400} style={abs({ left: 22, right: 22, top: 722 })}>
            <T s={24} w="800" ls={-0.01} c={CREAM} style={{ textAlign: 'center' }}>
              {tk(same === 1 ? 'filmOnly' : 'filmBest')}
            </T>
          </Mo>
          <Mo k="flash" style={abs({ left: 0, top: 0, width: FW, height: FH, backgroundColor: '#FFFFFF' })} />
        </>
      )}
    </Frame>
  );
}

/* ── 8 new shows ────────────────────────────────────────────────────────── */

const DEAL = [
  { x: 6, y: 30, r: -14 },
  { x: 84, y: 10, r: -7 },
  { x: 163, y: 0, r: 0 },
  { x: 242, y: 10, r: 7 },
  { x: 320, y: 30, r: 14 },
];

function NewShows({ d }: CardProps) {
  const a = arts(d);
  const big = d.newShows >= 100 ? 190 : 250;
  return (
    <Frame bg="#FF4FA3" light>
      <View style={abs({ right: -150, top: -150, width: 300, height: 300, borderRadius: 150, backgroundColor: Y })} />
      {/* a tall script's line ends lower: the star steps down and in, and the posters step down under it */}
      <Mo k="spin" style={abs({ right: 24, top: TALL.has(currentLocale()) ? 480 : 452, width: 110, height: 110, alignItems: 'center', justifyContent: 'center' })}>
        <Ionicons name="star" size={TALL.has(currentLocale()) ? 92 : 110} color={INK} />
      </Mo>
      <View style={abs({ left: 22, right: 22, top: 92, alignItems: 'flex-start' })}>
        <Mo k="land" delay={300}>
          <T s={50} c={INK} lines={1} fit>{tk('startedBefore')}</T>
        </Mo>
        <Mo k="pop" delay={500}>
          <T s={big} lh={0.82} ls={-0.07} c={INK} style={{ textShadowColor: Y, textShadowOffset: { width: 9, height: 9 }, textShadowRadius: 0.01, paddingRight: 40, marginRight: -40, paddingBottom: 14, marginBottom: -14 - 0.09 * big, marginTop: big * 0.06 }}>
            <CountUp to={d.newShows} delay={500} ms={900} />
          </T>
        </Mo>
        <Mo k="land" delay={1000} style={{ marginTop: 10 }}>
          <T s={60} c={INK} lines={1} fit>{tk('startedAfter', { count: d.newShows })}</T>
        </Mo>
      </View>
      <View style={abs({ left: 0, right: 0, top: TALL.has(currentLocale()) ? 596 : 548, height: 200 })}>
        {DEAL.map((p, j) => (
          <Mo key={j} k="dealIn" delay={1300 + j * 150} style={abs({ left: p.x, top: p.y })}>
            <View style={rot(p.r)}>
              <P a={cyc(a, j)} w={104} i={j} />
            </View>
          </Mo>
        ))}
      </View>
      {d.continuedShows > 0 ? (
        <Mo k="up" delay={2500} style={abs({ left: 22, right: 22, bottom: 64 })}>
          <T s={22} w="800" ls={-0.01} c={INK}>{tk('kept', { count: d.continuedShows })}</T>
        </Mo>
      ) : null}
    </Frame>
  );
}

/* ── 8½ rewatch: the other half of "new" ────────────────────────────────── */

/** What was rewatched, the titles that can be drawn. */
const rewatchArts = (d: Wrapped) => d.rewatched.filter((x) => x.title || x.poster).slice(0, 4);

/** OpenTV's rewatch mark, the seal's ring: a real glyph centred in the seal, the count drawn over it. */
/** The seal's face: a small arrow ABOVE the count, never behind it — the
 *  count drawn over a full-size arrow read as one tangled glyph (3 Dec). */
function SealFace({ size, s, spin, children }: { size: number; s: number; spin?: boolean; children: React.ReactNode }) {
  const g = <RewatchGlyph size={Math.round(size * 0.3)} color="#000" />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: size * 0.02 }}>
      {spin ? <Mo k="spin" delay={1700} dur={6000}>{g}</Mo> : g}
      <T s={s} c="#000" lh={1} ls={-0.03}>{children}</T>
    </View>
  );
}

/** `×N` grows a digit, the type shrinks a size: ×300 fills the same seal as ×2. */
const sealClass = (s: string) => (s.length <= 2 ? 0 : s.length === 3 ? 1 : 2);

/** The fan for one to four posters: start, top, rotation, per the design's n1–n4. */
const RW_FAN = {
  1: { top: 470, w: 174, em: 17, at: [[128, 16, -4]] },
  2: { top: 470, w: 150, em: 14, at: [[46, 26, -6], [234, 26, 5]] },
  3: { top: 500, w: 122, em: 14, at: [[20, 26, -7], [154, 10, 0], [288, 26, 7]] },
  4: { top: 526, w: 94, em: 12.5, at: [[14, 26, -7], [118, 10, -2], [222, 10, 2], [326, 26, 7]] },
} as const;

function Rewatch({ d }: CardProps) {
  const top = rewatchArts(d);
  const fan = RW_FAN[Math.max(1, Math.min(4, top.length)) as 1 | 2 | 3 | 4];
  const tall = TALL.has(currentLocale());
  const rtl = RTL.has(currentLocale());
  const head = tk('rewatchHead');
  // a translation longer than the design's "You couldn't" steps the size down instead of wrapping into the seal
  const base = tall ? 50 : 56;
  const hs = Math.min(base, Math.round((base * 13) / Math.max(...head.split('\n').map((l) => l.length))));
  // the big seal means what the small ones do: times watched, summed over every title rewatched
  const big = `×${n(d.rewatchTimes)}`;
  const mini = top.length === 4 ? { s: 50, off: [-12, -16], f: [14, 13, 11] } : { s: 58, off: [-14, -18], f: [16, 15, 12] };
  // the bar grows from the reading edge
  const origin = rtl ? 'right' : 'left';
  return (
    <Frame bg="#1F3DFF">
      <View style={abs({ end: -130, top: -100, width: 300, height: 280, backgroundColor: PINK, borderTopStartRadius: 143, borderTopEndRadius: 126, borderBottomEndRadius: 132, borderBottomStartRadius: 178 })} />
      <Mo k="pop" delay={900} dur={450} style={abs({ left: -485, top: -365 })}>
        <Mo k="spin" delay={1400} dur={40000}>
          <Burst size={1400} deg={9} colour="rgba(255,255,255,0.11)" />
        </Mo>
      </Mo>
      <Words s={hs} c={CREAM} style={abs({ left: 22, right: 22, top: tall ? 78 : 84 })} items={wordsOf(head, 300, 100)} />
      <Mo k="sealIn" delay={1000} style={[abs({ start: 119, top: 238, width: 192, height: 192, borderRadius: 96, backgroundColor: Y }), hard('rgba(0,0,0,0.35)', 10, 8)]}>
        <SealFace size={192} s={[64, 52, 40][sealClass(big)]!} spin>
          ×<CountUp to={d.rewatchTimes} delay={1200} ms={600} />
        </SealFace>
      </Mo>
      <View style={abs({ left: 0, right: 0, top: fan.top, height: 340 })}>
        {top.map((x, j) => {
          const [start, y, r] = fan.at[j]!;
          // the share card's seal: times watched — a film 1 + its rewatches, a show its rewatched episodes
          const label = `×${n(x.times)}`;
          return (
            <Mo key={j} k="dealIn" delay={1500 + j * 150} style={abs({ start, top: y, width: fan.w, gap: 10 })}>
              <View style={rot(r)}>
                <P a={{ uri: x.poster, title: x.title }} w={fan.w} i={j} />
              </View>
              <T s={fan.em} w="800" ls={0} lh={1.2} c={CREAM} lines={2} style={{ textAlign: 'center' }}>{x.title}</T>
              {/* one title: the big seal already says it */}
              {top.length > 1 ? (
                <Mo k="stamp" delay={1950 + j * 150} dur={300} style={[abs({ end: mini.off[0], top: mini.off[1], width: mini.s, height: mini.s, borderRadius: mini.s / 2, backgroundColor: Y, alignItems: 'center', justifyContent: 'center' }), hard('rgba(0,0,0,0.4)', 4, 3)]}>
                  <SealFace size={mini.s} s={mini.f[sealClass(label)]!}>{label}</SealFace>
                </Mo>
              ) : null}
            </Mo>
          );
        })}
      </View>
      <View style={abs({ left: 22, right: 22, bottom: 42 })}>
        <View style={{ flexDirection: 'row', gap: 4, height: 12 }}>
          <Mo k="growX" delay={2600} style={{ flex: d.firstTimes, borderRadius: 6, backgroundColor: CREAM, transformOrigin: origin }} />
          <Mo k="growX" delay={2900} style={{ flex: d.rewatches, minWidth: 12, borderRadius: 6, backgroundColor: Y, transformOrigin: origin }} />
        </View>
        <Mo k="up" delay={2900} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          {[
            { v: d.firstTimes, k: 'rewatchFirst', c: CREAM },
            { v: d.rewatches, k: 'rewatchAgain', c: Y },
          ].map((x, i) => (
            <View key={x.k} style={{ gap: 3, alignItems: i ? 'flex-end' : 'flex-start', maxWidth: '50%' }}>
              <T s={24} c={x.c} lh={1} ls={-0.03}>{n(x.v)}</T>
              <T s={14} w="700" ls={0} lh={1.2} c={CREAM} lines={1} fit>{tt(`plus.wrapped.cards.m.${x.k}`)}</T>
            </View>
          ))}
        </Mo>
      </View>
    </Frame>
  );
}

/* ── 9 genre ────────────────────────────────────────────────────────────── */

function Genre({ d }: CardProps) {
  const still = useStill();
  const [light, setLight] = useState(!still);
  useEffect(() => {
    if (still) return;
    const id = setTimeout(() => setLight(false), 1300);
    return () => clearTimeout(id);
  }, [still]);
  const total = d.topGenres.reduce((a, g) => a + g.minutes, 0) || 1;
  const pct = (m: number) => Math.round((m / total) * 100);
  const [g1, ...rest] = d.topGenres;
  const name = genreText(g1!.name);
  const gSize = Math.min(102, Math.floor(380 / (0.52 * (name.length + 1))));
  const R = 905;
  const share = around('genreShare', pct(g1!.minutes));
  const text = (ink: string) => (
    <View style={{ alignItems: 'flex-start' }}>
      <Mo k="land" delay={300}>
        <T s={50} c={ink} lines={1} fit>{tk('genre')}</T>
      </Mo>
      <Mo k="land" delay={1500} style={{ marginTop: 26, marginLeft: -2, ...rot(-5) }}>
        <T s={gSize} c={ink} style={{ textShadowColor: INK, textShadowOffset: { width: 7, height: 7 }, textShadowRadius: 0.01, paddingRight: 24, marginRight: -24, paddingBottom: 10, marginBottom: -10 }}>
          {name}.
        </T>
      </Mo>
      <Mo k="up" delay={2000} style={{ marginTop: 36 }}>
        <T s={26} w="800" ls={-0.01} lh={1.1} c={ink} style={{ lineHeight: 38, marginVertical: -5 }}>
          {share[0]}
          <Text style={{ color: Y, fontSize: 34, fontWeight: '900' }}>
            <CountUp to={pct(g1!.minutes)} delay={2000} ms={800} />%
          </Text>
          {share[1]}
        </T>
      </Mo>
    </View>
  );
  return (
    <Frame bg={CREAM} light={light}>
      <Mo k="flood" delay={1000} style={abs({ left: 215 - R, top: 522 - R, width: R * 2, height: R * 2, borderRadius: R, backgroundColor: '#7B2CFF' })} />
      <Mo k="ring" delay={1650} style={abs({ left: 330 - 230, top: 770 - 230, width: 460, height: 460, borderRadius: 230, borderWidth: 10, borderColor: '#FF4FA3' })} />
      <Mo k="ring" delay={1500} style={abs({ left: 330 - 150, top: 770 - 150, width: 300, height: 300, borderRadius: 150, borderWidth: 10, borderColor: Y })} />
      {/* the words change ink as the flood passes under them */}
      <Mo k="fadeOut" delay={1200} style={abs({ left: 22, right: 22, top: 190 })}>
        {text(INK)}
      </Mo>
      <Mo k="fadeIn" delay={1200} style={abs({ left: 22, right: 22, top: 190 })}>
        {text(CREAM)}
      </Mo>
      <View style={abs({ left: 22, right: 22, top: 640, alignItems: 'flex-start', gap: 14 })}>
        {rest.slice(0, 2).map((g, i) => (
          <View key={i} style={{ marginLeft: i ? 40 : 0, ...rot(i ? 2 : -3) }}>
            <Mo k="pop" delay={2500 + i * 300}>
              <View style={{ backgroundColor: i ? Y : '#19D3FF', paddingTop: 12, paddingHorizontal: 20, paddingBottom: 15, borderRadius: 40 }}>
                <T s={30} c={INK}>
                  {i + 2}. {genreText(g.name)}, {pct(g.minutes)}%
                </T>
              </View>
            </Mo>
          </View>
        ))}
      </View>
    </Frame>
  );
}

/* ── 11 sundays at 10 pm ────────────────────────────────────────────────── */

function HourHand({ to }: { to: number }) {
  const p = useP(900, 1700, B(0.3, 1.15, 0.4, 1));
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${to * p.value}deg` }] }));
  return <Animated.View style={[abs({ left: 93 - 7, top: 93 - 52, width: 14, height: 52, borderRadius: 8, backgroundColor: '#FF3B2F', transformOrigin: 'bottom' }), st]} />;
}

function When({ d }: CardProps) {
  const order = [1, 2, 3, 4, 5, 6, 0]; // weekdays is Sunday = 0; Monday first
  const top = order.reduce((a, b) => (d.weekdays[b]! > d.weekdays[a]! ? b : a), 1);
  const max = Math.max(1, ...d.weekdays);
  const hour = d.hours.indexOf(Math.max(...d.hours));
  const dayName = (i: number, style: 'long' | 'short') => new Date(Date.UTC(2023, 0, 1 + i)).toLocaleDateString(loc(), { weekday: style, timeZone: 'UTC' });
  const hourName = new Date(Date.UTC(2023, 0, 1, hour)).toLocaleTimeString(loc(), { hour: 'numeric', timeZone: 'UTC' })
    .replace(/AM|PM/, (m) => m.toLowerCase())
    // a bare "2" (ru, uk…) is not a time of day
    .replace(/^\d+$/, (m) => `${m.padStart(2, '0')}:00`);
  const tick = (x: number, y: number, r: number, key: string) => (
    <View key={key} style={abs({ left: 93 - 4 + x, top: 93 - 10 + y, width: 8, height: 20, borderRadius: 4, backgroundColor: INK, ...rot(r) })} />
  );
  return (
    <Frame bg={Y} light>
      <Words
        s={58}
        c={INK}
        rowGap={4}
        hlBg={INK}
        hlInk={Y}
        style={abs({ left: 22, right: 22, top: 86 })}
        items={wordsOf(tk('when', { day: dayName(top, 'long'), hour: hourName }), 300, 200)}
      />
      <Mo k="pop" delay={600} style={[abs({ left: 110, top: 306, width: 210, height: 210, borderRadius: 105, backgroundColor: CREAM, borderWidth: 12, borderColor: INK }), hard('rgba(0,0,0,0.2)', 10)]}>
        {tick(0, -74, 0, 't12')}
        {tick(74, 0, 90, 't3')}
        {tick(0, 74, 0, 't6')}
        {tick(-74, 0, 90, 't9')}
        <View style={abs({ left: 93 - 4, top: 93 - 72, width: 8, height: 72, borderRadius: 8, backgroundColor: INK })} />
        <HourHand to={360 + (hour % 12) * 30} />
        <View style={abs({ left: 93 - 11, top: 93 - 11, width: 22, height: 22, borderRadius: 11, backgroundColor: INK })} />
      </Mo>
      <View style={abs({ left: 22, right: 22, bottom: 54, height: 290, flexDirection: 'row', gap: 10 })}>
        {order.map((i, j) => (
          <View key={i} style={{ flex: 1, justifyContent: 'flex-end', gap: 8 }}>
            <Mo
              k="grow"
              delay={1600 + j * 80}
              style={{ height: Math.max(8, (d.weekdays[i]! / max) * 250), backgroundColor: i === top ? '#FF3B2F' : INK, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, transformOrigin: 'bottom' }}
            />
            <T s={15} w="800" ls={0} lh={1} c={i === top ? '#C8140A' : INK} style={{ textAlign: 'center' }}>{dayName(i, 'short')}</T>
          </View>
        ))}
      </View>
    </Frame>
  );
}

/* ── 12 biggest day ─────────────────────────────────────────────────────── */

function CalPage({ date, month }: { date: Date; month: string }) {
  return (
    <>
      <View style={{ height: 64, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }}>
        <T s={30} c={CREAM} lh={1}>{month}</T>
      </View>
      <View style={{ height: 236, alignItems: 'center', justifyContent: 'center' }}>
        <T s={date.getUTCDate() > 9 ? 168 : 210} c={INK} lh={1} ls={-0.05}>{date.getUTCDate()}</T>
      </View>
    </>
  );
}

function BiggestDay({ d }: CardProps) {
  const day = new Date(`${d.biggestDay.date.slice(0, 10)}T12:00:00Z`);
  const back = (k: number) => new Date(day.getTime() - k * 86400000);
  const month = (x: Date) => x.toLocaleDateString(loc(), { month: 'long', timeZone: 'UTC' });
  const what = around(d.episodes === 0 ? 'bigFilms' : 'bigEpisodes', d.biggestDay.count);
  return (
    <Frame bg="#FF3B2F">
      <View style={abs({ left: -140, top: -120, width: 420, height: 420, borderRadius: 210, backgroundColor: '#FF7A1A' })} />
      <View style={abs({ left: 80, top: 112, width: 270, height: 310, ...rot(-5) })}>
        <Mo k="pop" delay={300} style={[{ width: 270, height: 310, borderRadius: 26, backgroundColor: CREAM }, hard('rgba(0,0,0,0.25)', 14, 12)]}>
          <CalPage date={day} month={month(day)} />
          {[back(1), back(2)].map((x, i) => (
            <Mo key={i} k="flip" delay={i ? 900 : 1350} style={abs({ left: 0, top: 0, width: 270, height: 310, borderRadius: 26, backgroundColor: CREAM, transformOrigin: 'top' })}>
              <CalPage date={x} month={month(x)} />
            </Mo>
          ))}
        </Mo>
      </View>
      <View style={abs({ left: 22, right: 22, top: 496, alignItems: 'flex-start' })}>
        <Mo k="land" delay={1800}>
          <T s={60} c={CREAM} lines={1} fit>
            {what[0]}
            <Text style={{ color: Y }}>
              <CountUp to={d.biggestDay.count} delay={1800} ms={600} />
            </Text>
            {what[1]}
          </T>
        </Mo>
        <Mo k="land" delay={2100}>
          <T s={60} c={CREAM} lines={1} fit>{tk('bigInOneDay')}</T>
        </Mo>
        <Mo k="up" delay={2600} style={{ marginTop: 22 }}>
          <T s={30} w="800" ls={-0.01} c={CREAM}>{tk('bigDate', { date: fmtDay(d.biggestDay.date) })}</T>
        </Mo>
      </View>
    </Frame>
  );
}

/* ── 13 active days ─────────────────────────────────────────────────────── */

function ActiveDays({ d }: CardProps) {
  // THE YEAR AS A HEATMAP: a row a month, a square a day, brighter the more
  // was watched. A line of monthly totals only ever said "it went down".
  // The longest run, found here so the squares that made it can be lit: the
  // chip names a number, the heatmap shows WHEN.
  let best = -1, len = 0, run = 0;
  d.days.forEach((x, i) => {
    run = x.count > 0 ? run + 1 : 0;
    if (run > len) { len = run; best = i; }
  });
  const hot = (i: number) => len >= 2 && i > best - len && i <= best;
  const rows: { c: number; hot: boolean }[][] = Array.from({ length: 12 }, () => []);
  d.days.forEach((x, i) => rows[Number(x.date.slice(5, 7)) - 1]!.push({ c: x.count, hot: hot(i) }));
  const peak = Math.max(1, ...d.days.map((x) => x.count));
  const shade = (c: number) => (c === 0 ? 'rgba(255,255,255,0.13)' : c / peak > 0.5 ? Y : c / peak > 0.2 ? '#FFE566' : CREAM);
  return (
    <Frame bg="#1F3DFF">
      <View style={abs({ right: -130, top: -70, width: 340, height: 320, backgroundColor: '#FF4FA3', borderTopLeftRadius: 170, borderTopRightRadius: 130, borderBottomRightRadius: 120, borderBottomLeftRadius: 175 })} />
      <View style={abs({ left: 22, right: 22, top: 92, alignItems: 'flex-start' })}>
        <Mo k="land" delay={300}>
          <T s={46} c={CREAM} lines={1} fit>{tk('daysBefore')}</T>
        </Mo>
        <Mo k="pop" delay={500}>
          <T s={212} lh={0.84} ls={-0.07} c={Y} style={{ marginTop: 14 }}>
            <CountUp to={d.activeDays} delay={500} ms={1300} />
          </T>
        </Mo>
        <Mo k="land" delay={1200} style={{ marginTop: 4 }}>
          <T s={72} c={CREAM} lines={1} fit>{tk('daysAfter', { count: d.activeDays })}</T>
        </Mo>
      </View>
      {d.longestStreak >= 2 ? (
        <View style={abs({ left: 22, top: 516, ...rot(-3) })}>
          <Mo k="pop" delay={2600}>
            <View style={{ backgroundColor: PINK, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 13, borderRadius: 14 }}>
              <T s={26} c="#fff" lines={1} fit style={{ maxWidth: 340 }}>{tk('run', { count: d.longestStreak })}</T>
            </View>
          </Mo>
        </View>
      ) : null}
      <View style={abs({ left: 22, top: 590, width: 386, gap: 3.5 })}>
        {rows.map((row, m) => (
          <Mo key={m} k="up" delay={1400 + m * 70} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <T s={11} w="800" ls={0} lh={1} c={CREAM} style={{ width: 16, opacity: 0.8 }}>
            {/* Arabic's one-letter months (ي ف م ا…) name nothing, and its month names differ by country: a number does not */}
            {currentLocale() === 'ar' ? m + 1 : new Date(Date.UTC(2023, m, 1)).toLocaleDateString(loc(), { month: 'narrow', timeZone: 'UTC' })}</T>
            {row.map((x, i) =>
              x.hot ? (
                // Pink like its chip, and a size up: the run reads as one bar.
                <View key={i} style={{ width: 9.9, height: 12, transform: [{ scaleY: 1.35 }] }}>
                  <Mo k="pop" delay={2900} style={{ flex: 1, borderRadius: 3, backgroundColor: PINK }} />
                </View>
              ) : (
                <View key={i} style={{ width: 9.9, height: 12, borderRadius: 3, backgroundColor: shade(x.c) }} />
              ),
            )}
          </Mo>
        ))}
      </View>
    </Frame>
  );
}

/* ── 14 your type ───────────────────────────────────────────────────────── */

function typeParts(d: Wrapped) {
  const full = tt(`plus.wrapped.cards.types.${watchingType(d, d.totalDays)}.name`);
  const [a, ...b] = full.split('\n');
  return b.length > 0 ? { the: a!, name: b.join(' ') } : { the: '', name: full };
}

function reasons(d: Wrapped): string[] {
  const out: string[] = [];
  if (d.biggestDay.count >= 3) out.push(tk(d.episodes === 0 ? 'whyDayFilms' : 'whyDayEpisodes', { count: d.biggestDay.count }));
  if (d.longestStreak >= 3) out.push(tk('whyRun', { count: d.longestStreak }));
  if ((d.topShows[0]?.episodes ?? 0) >= 10) out.push(tk('whyOneShow', { count: d.topShows[0]!.episodes }));
  if (d.films >= 5) out.push(tk('whyFilms', { count: d.films }));
  return out.slice(0, 2);
}

function Type({ d }: CardProps) {
  const { the, name } = typeParts(d);
  return (
    <Frame bg="#3A0CA3">
      <Mo k="shake" delay={1460} style={abs({ left: 0, top: 0, width: FW, height: FH })}>
        <Mo k="burstPop" delay={1440} style={abs({ left: -485, top: -340 })}>
          <Burst size={1400} deg={9} colour="rgba(255,79,163,0.6)" />
        </Mo>
        <Words s={50} c={CREAM} style={abs({ left: 22, right: 22, top: 104 })} items={wordsOf(tk('typeLead'), 300, 100)} />
        <Mo k="slam" delay={1200} style={abs({ left: 22, right: 22, top: 262 })}>
          <View style={[{ backgroundColor: Y, padding: 9 }, hard('rgba(0,0,0,0.4)', 12, 10), rot(-5)]}>
            <View style={{ borderWidth: 4, borderColor: INK, paddingTop: 20, paddingHorizontal: 18, paddingBottom: 14 }}>
              {the ? (
                <T s={36} c={INK} style={{ textTransform: 'uppercase' }}>{the}</T>
              ) : null}
              <T s={44} ls={-0.045} c={INK} lines={1} fit style={{ textTransform: 'uppercase', marginTop: 2 }}>
                {name}
              </T>
              <T s={15} ls={0.2} c={INK} style={{ alignSelf: 'flex-end', marginTop: 14 }}>{year(d)}</T>
            </View>
          </View>
        </Mo>
        {[{ left: 16, top: 290 }, { right: 20, top: 330 }, { left: 200, top: 470 }].map((p, i) => (
          <Mo key={i} k="dust" delay={1440} style={abs({ ...p, width: 26, height: 26, borderRadius: 13, backgroundColor: CREAM })} />
        ))}
        <View style={abs({ left: 22, right: 22, top: 566, gap: 24 })}>
          {reasons(d).map((r, i) => (
            <Mo key={i} k="up" delay={2100 + i * 300}>
              <View style={{ paddingLeft: 44 }}>
                <Ionicons name="star" size={30} color={Y} style={{ position: 'absolute', left: 0, top: 2 }} />
                <T s={32} lh={1.02} c={CREAM}>{r}</T>
              </View>
            </Mo>
          ))}
        </View>
      </Mo>
    </Frame>
  );
}

/* ── 15 the one to post ─────────────────────────────────────────────────── */

function Post({ d, handle, name }: CardProps) {
  const deck = useContext(YearDeckContext);
  const still = useStill();
  const shows = d.topShows.slice(0, 3);
  const film = topFilms(d)[0] ?? null;
  const { the, name: tname } = typeParts(d);
  const type = the ? `${the} ${tname}` : tname;
  const h = hoursOf(d);
  const who = handle ? tk('whoYear', { who: `@${handle}` }) : name ? tk('whoYear', { who: name }) : tk('yourYear');
  const shot: ViewStyle = hard('rgba(0,0,0,0.25)', 5);
  return (
    <Frame
      bg="#0B0B0F"
      entry="up"
      controls={
        still || !deck ? null : (
          <View style={abs({ left: 0, right: 0, bottom: 52, alignItems: 'center', gap: 10 })}>
            <Mo k="pop" delay={2400}>
              <Pressable accessibilityRole="button" onPress={deck.share} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 66, paddingHorizontal: 40, borderRadius: 33, backgroundColor: CREAM }}>
                <Ionicons name="share-outline" size={26} color={INK} />
                <T s={26} c={INK} lh={1}>{tk('share')}</T>
              </Pressable>
            </Mo>
            <Mo k="up" delay={2700}>
              <Pressable accessibilityRole="button" onPress={deck.again} style={{ paddingVertical: 6, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' }}>
                <T s={16} w="800" ls={0} lh={1} c={CREAM} style={{ textDecorationLine: 'underline' }}>{tk('again')}</T>
              </Pressable>
            </Mo>
          </View>
        )
      }>
      <Confetti />
      <Mo k="collapse" delay={100} style={abs({ left: 20, right: 20, top: 64 })}>
        <View style={{ backgroundColor: Y, borderRadius: 30, padding: 22, alignItems: 'flex-start' }}>
          <Mo k="flyT" delay={500}>
            <T s={132} lh={0.82} ls={-0.07} c={INK} style={{ marginLeft: -5 }}>{year(d)}</T>
          </Mo>
          <Mo k="up" delay={800} style={{ marginTop: 12 }}>
            <T s={17} w="800" ls={0} lh={1} c={INK}>{who}</T>
          </Mo>
          <View style={{ marginTop: 14, ...rot(-3) }}>
            <Mo k="pop" delay={1100}>
              <View style={{ backgroundColor: INK, paddingTop: 8, paddingHorizontal: 14, paddingBottom: 10, borderRadius: 10 }}>
                <T s={type.length > 14 ? 20 : 26} c={Y} style={{ textTransform: 'uppercase' }}>{type}</T>
              </View>
            </Mo>
          </View>
          <Mo k="flyL" delay={900} style={{ marginTop: 18, flexDirection: 'row', alignItems: 'baseline', gap: 10, alignSelf: 'stretch' }}>
            <T s={92} lh={0.85} ls={-0.06} c={INK}>
              <CountUp to={h} delay={900} ms={1200} />
            </T>
            <T s={24} c={INK} lines={1} fit style={{ flexShrink: 1 }}>{tk('hoursWatched', { count: h })}</T>
          </Mo>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 18, alignSelf: 'stretch' }}>
            {shows.length > 0 ? (
              <View style={{ gap: 8 }}>
                <T s={14} w="800" ls={0} lh={1} c={INK} lines={1} fit style={{ maxWidth: 238 }}>{tk('topShowsLabel')}</T>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {shows.map((s, i) => (
                    <Mo key={s.id} k={i ? 'flyB' : 'flyL'} delay={i ? 1100 : 900}>
                      <P a={{ uri: s.poster, title: s.name }} w={74} i={i} shadow={shot} />
                    </Mo>
                  ))}
                </View>
              </View>
            ) : null}
            {film ? (
              <View style={{ gap: 8, paddingStart: shows.length > 0 ? 14 : 0, borderStartWidth: shows.length > 0 ? 3 : 0, borderStartColor: INK }}>
                <T s={14} w="800" ls={0} lh={1} c={INK} lines={1} fit style={{ maxWidth: 74 }}>{tk('topFilmLabel')}</T>
                <Mo k="flyR" delay={1300}>
                  <View>
                    <P a={{ uri: film.poster, title: film.title }} w={74} i={4} shadow={shot} />
                    {againOf(d).has(film.title) ? <RewatchMark w={74} /> : null}
                  </View>
                </Mo>
              </View>
            ) : null}
          </View>
          <Mo k="up" delay={2000} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, alignSelf: 'stretch', paddingTop: 14, borderTopWidth: 3, borderTopColor: INK }}>
            <Image source={APP_ICON} style={{ width: 42, height: 42, borderRadius: 10 }} />
            <View style={{ gap: 3 }}>
              <T s={18} lh={1} c={INK}>{tk('madeWith')}</T>
              <T s={13} w="700" ls={0} lh={1} c={INK}>{handle ? `${SITE_HOST}/@${handle}` : SITE_HOST}</T>
            </View>
          </Mo>
        </View>
      </Mo>
    </Frame>
  );
}

/* ── the switch ─────────────────────────────────────────────────────────── */

/**
 * `width` × `height` is the room on screen; the 430×932 frame is scaled into
 * it and the card's colour fills the rest. No height: the frame's own shape.
 */
export function YearCard({ slide, height, ...p }: CardProps & { slide: YearSlideId | undefined; height?: number }) {
  const dims = { W: p.width, H: height ?? (p.width * FH) / FW };
  const card = (() => {
    switch (slide) {
      case 'intro':
        return <Intro {...p} />;
      case 'hours':
        return <Hours {...p} />;
      case 'everything':
        return <Everything {...p} />;
      case 'number1':
        return <Number1 {...p} />;
      case 'top5shows':
        return <Top5Shows {...p} />;
      case 'top5films':
        return <Top5Films {...p} />;
      case 'filmOfYear':
        return <FilmOfYear {...p} />;
      case 'newShows':
        return <NewShows {...p} />;
      case 'rewatch':
        return <Rewatch {...p} />;
      case 'genre':
        return <Genre {...p} />;
      case 'when':
        return <When {...p} />;
      case 'biggestDay':
        return <BiggestDay {...p} />;
      case 'activeDays':
        return <ActiveDays {...p} />;
      case 'type':
        return <Type {...p} />;
      case 'post':
        return <Post {...p} />;
      default:
        return null;
    }
  })();
  return (
    <Dims.Provider value={dims}>
      <HandleCtx.Provider value={{ handle: p.handle, name: p.name ?? null }}>{card}</HandleCtx.Provider>
    </Dims.Provider>
  );
}
