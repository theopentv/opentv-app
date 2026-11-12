/**
 * A shelf of favourites as one picture.
 *
 * IT PICKS FOR YOU, AND THEN YOU CAN ARGUE WITH IT.
 *
 * The first version had no picker at all, reasoning that `favorites/[type]`
 * already has drag-to-reorder and `favoriteRank` already stores that order --
 * so the top four IS the first four, and asking again would be two orderings
 * that can disagree.
 *
 * That was wrong, and the reason is worth keeping. `favoriteRank` is
 * PERSISTENT CURATION: the order you keep. A share is AD HOC: these four, for
 * this post, today. They are not the same act. Somebody with fifty favourites
 * wanting to post a particular four would have had to drag them to the top of
 * a permanent list and then drag them back -- a worse chore than the picker
 * being avoided, and it damages the list to do it.
 *
 * So the rank still does the work nobody wants to repeat: the top N arrive
 * already chosen, and doing nothing gives a good card. Tapping is how you
 * disagree with it, and it costs the permanent order nothing.
 *
 * WHY THE COUNT IS NOT FREE EITHER. The output is a fixed rectangle, so a
 * count that does not tile leaves a hole: five posters is a row of three and a
 * row of two, and the gap reads as a missing image rather than a choice. Only
 * counts that fill their grid are offered — and that is a fact about pictures,
 * not a preference, which is why it is not a setting.
 *
 * Posters and no titles, deliberately. A title under each poster is six
 * translations, three truncation cases and a row of text competing with the
 * artwork it sits under. The posters already say what they are.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { type ViewInstance, Alert, Dimensions, FlatList, PixelRatio, Pressable, ScrollView, Share, StyleSheet, TextInput, View, I18nManager } from 'react-native';
import { Text } from '@/components/text';

import { posterSpeech } from '@/components/poster';
import { NavHeader, Screen, useScreenWidth } from '@/components/ui';
import { getHandle } from '@/community-session';
import { getCustomLists, getFavoriteMovies, getFavoriteShows, getLibraryMovies, getLibraryShows, getRecentMovies, getRecentShows } from '@/db';
import { tapLight, tapSelection } from '@/haptics';
import { currentLocale, t } from '@/i18n';
import { profileImageUri } from '@/library';
import { withLink } from '@/share-link';
import { colors, radius, ls, space } from '@/theme';
import { oneAtATime } from '@/one-at-a-time';
import { intlTag } from '@/locale-resolve';

/* The picture is 1080 wide; the preview is not. Same reasoning as the title
   share card — `captureRef` snapshots the view's own bounds at device scale,
   so the card is laid out at export size and only displayed small. */
const STORY_PX = 1080;
const EXPORT_W = Math.round(STORY_PX / PixelRatio.get());
/* Two tall shapes, Post first. The full argument is by `POST_H` in
   share-card.tsx: 4:5 is the tallest a picture can be and still be shown whole
   by Reddit, Twitter and the Instagram feed, and the bottom of this card is
   where the mark and the tagline live -- so on a 9:16 the one part that has to
   survive is the exact part a feed cuts off. */
const STORY_H = Math.round((EXPORT_W * 16) / 9);
const POST_H = Math.round((EXPORT_W * 5) / 4);
const SCREEN_H = Dimensions.get('window').height;
// Smaller than the title card's: this screen also carries a picker, and a
// 9:16 preview plus a shelf of posters plus a button does not fit otherwise.
// Width from useScreenWidth, not the window (closed iPhone Duo side strip).
function usePreview() {
  // 580 of the height is everything that is not the card: header, counts,
  // toggles, shape, title, Shows/Films, search, shelf, hints and Share. It was
  // 420 before the title and search fields, and the page scrolled (11 Nov).
  const w = Math.round(Math.min(Math.min(useScreenWidth(), 420) - 120, 244, ((SCREEN_H - 580) * 9) / 16));
  return { w, scale: w / EXPORT_W, storyH: Math.round((w * 16) / 9), postH: Math.round((w * 5) / 4) };
}
const SF = EXPORT_W / 268;
const ss = (n: number) => Math.round(n * SF * 2) / 2;

/**
 * THE COUNTS, AND THE COLUMNS ARE NOT IN THIS LIST.
 *
 * They used to be — `{ n: 9, cols: 3 }` and so on, picked by hand. That is
 * how a 3x3 ended up with a stripe of empty card down each side: three
 * columns of 2:3 posters is a 0.67-wide shape being fitted into a frame that
 * is about 1.0, so it runs out of HEIGHT first and leaves the width unused,
 * and no amount of adjusting the padding changes that. The answer is more
 * columns, which is a different arrangement rather than a different margin.
 *
 * So the columns are computed: every divisor of the count is tried and the one
 * giving the biggest poster wins. Biggest poster and fullest card are the same
 * choice — total area is n x 1.5w², so maximising the cell maximises the grid.
 *
 * 2 and 3 are here so a shelf of three still makes a picture. 16 and 24 are
 * here because a wall of posters is its own thing, and at that size it stops
 * being a top-four and starts being a year.
 */
const COUNTS = [2, 3, 4, 6, 9, 12, 15, 16, 18, 20, 24] as const;

/**
 * THE RECENT SHELF OFFERS FOUR, and that is a different list on purpose.
 *
 * A favourites card is a top-something and every divisor is a plausible
 * answer -- nine, sixteen, twenty-four, a wall. A diary is "the last few", and
 * the last few is two, four, eight or twelve. Twenty of them is not a moment
 * any more, it is an export.
 */
const RECENT_COUNTS = [2, 4, 8, 12] as const;

const GAP = ss(9);
const PAD = ss(16);
/**
 * What the header and the floor ACTUALLY occupy, and the difference matters.
 *
 * This was ss(155) — 208pt of a 640pt card — because the header was a kicker
 * and a heading saying the same thing, the heading at 24pt over two lines
 * with 54 of padding above it. Reserving space the layout does not use is not
 * free: every point of it comes straight off the posters, which is why a 3x3
 * with titles drew 147px covers inside a 1080px picture.
 *
 * Now: 36 of padding, a heading allowed two lines at 26 (one in English, two
 * in the longer locales), and its 18 below. Below the grid: the mark, the
 * tagline, and its 26 of room.
 */
/*
 * ONE LINE, NOT TWO, and the second line is why the card looked half empty.
 *
 * The heading is "My favourite films" -- one line in English and in most of
 * the six -- and this reserved two of them on every card, in every language,
 * for ever. On the 640pt story that was 45pt of slack nobody noticed. On the
 * 450pt post it is a tenth of the whole picture, taken straight off the
 * posters, which is why six covers came out at 48pt with the card's full width
 * unused beside them.
 *
 * The heading still WRAPS to two lines where it needs to -- `numberOfLines={2}`
 * with `adjustsFontSizeToFit`, so a longer locale shrinks a little instead of
 * being cut -- it simply is not paid for in advance by everybody else.
 */
/*
 * WHAT THE CHROME COSTS, and on the 4:5 card it was costing too much.
 *
 * Header plus floor were 185pt of a 450pt card -- 41% of the picture spent on
 * a heading and a logo. The grid got what was left, and because a 2:3 poster
 * is bound by HEIGHT in a squarish card, every point taken off the top came
 * straight off the width of the posters: six covers at 60pt with 78pt of dead
 * card down each side.
 *
 * Trimmed to the padding these two blocks actually need, which is about 133.
 * Nothing is smaller -- the heading is the same size, the mark is the same
 * size -- there is simply less air around them, and the posters grew into it.
 */
const RESERVE_TOP = ss(56);
/**
 * THE PROFILE HEADER, and it only exists at two and four.
 *
 * A shelf of twelve is a wall and its own subject; a shelf of four is a
 * BYLINE -- "here is what I watched" -- and the thing a reader wants first is
 * whose. So at those counts the card grows a Letterboxd-shaped head: the
 * avatar, the handle under it, a rule, and the heading demoted to the small
 * label of the row beneath. The posters then go in ONE row, which is what a
 * top-four looks like everywhere it has ever been posted, rather than the 2x2
 * the grid solver picks on width alone.
 *
 * Measured, not guessed: avatar + its gap + the handle + the rule and the air
 * either side of it + the label line + the gap to the posters.
 */
/* NOT BIGGER, and it was tried. A larger avatar costs the posters nothing at
   four across -- that strip is bound by WIDTH -- but two across is bound by
   HEIGHT, and every point spent up here came straight off it: 92pt covers
   down to 82. The head is the same size on both counts, so it is sized for
   the one that has to pay for it. */
const HEAD_AVATAR = ss(46);
const RESERVE_TOP_PROFILE =
  ss(20) /* the card's own paddingTop, which RESERVE_TOP also counts */ +
  ss(6) + HEAD_AVATAR /* avatar */ +
  ss(7) + ss(16) /* handle */ +
  ss(13) + 1 /* rule */ +
  ss(11) + ss(12) + ss(10) /* label row */;
/* The floor includes a gap, because the grid used to end exactly where OPENTV
   began. `availH` is a budget the grid spends to the last point, so any room
   left between the two has to be reserved here or it does not exist. */
/* The gap, the handle, the mark row and the bottom margin. Every point of this
   is height the grid does not get, which is why it is written as the sum of
   what is actually down there rather than picked. The tagline went and the mark
   shrank (Mahmood, 11 Nov): the posters are the picture, so they take the room. */
const RESERVE_BOTTOM = ss(14) + ss(16) + ss(3) + ss(14) + ss(12);
/* The same floor minus the handle's line: on a profile card the name is at the
   top, and printing it twice is how a byline turns into a watermark. */
const RESERVE_BOTTOM_PROFILE = RESERVE_BOTTOM - ss(16);

/**
 * ALWAYS TWO LINES, and the SIZE is what changes with the grid.
 *
 * One line was the wrong economy. "Ralph Breaks the Inte...", "The Shawshank
 * Rede...", "Bilal: A New Breed of..." -- three of twelve ending in an
 * ellipsis, which is not a title. Two lines hold almost every film ever made;
 * what a dense grid cannot afford is two lines AT READING SIZE, so the type
 * gets smaller rather than the title getting shorter.
 */
/**
 * DENSE IS ABOUT THE CELL, NOT THE ROW COUNT, and that was the bug behind
 * "Manches / ter by t...". Twelve posters are drawn 6x2 -- two rows, so the
 * old test called it sparse and gave it two lines of full-size type -- in
 * cells 42pt wide, which is the narrowest grid on the card. Six columns is
 * what makes a cell narrow; the number of rows says nothing about it.
 */
const isDense = (rows: number, cols: number) => rows >= 3 || cols >= 5;
/** THREE lines in a dense grid. A narrow cell is exactly where a title needs
 *  the extra line, and at these line heights the third one costs about two
 *  points of poster. */
/**
 * A STRIP IS ITS OWN TIER, between sparse and dense.
 *
 * Four posters in one row have cells as narrow as a dense grid's -- 70pt --
 * so they were being captioned at the SPARSE size, ten points of type under a
 * 70pt cover. "Mary and The Witch's Flower" then took two lines of it and the
 * caption block came out taller than a third of the poster it belonged to:
 * the row read as text with pictures above it rather than the other way
 * round.
 *
 * Smaller type, but still two lines and not three -- there is one row here, so
 * a third line buys nothing and only makes the block taller again. Only the
 * profile layout can produce a single row this wide; every other arrangement
 * of four or more is blocked from one row by `bestGrid`.
 */
const isStrip = (rows: number, cols: number) => rows === 1 && cols >= 4;
const labelLines = (rows: number, cols: number) => (isDense(rows, cols) ? 3 : 2);
const labelLine = (rows: number, cols: number) =>
  isDense(rows, cols) ? ss(8.5) : isStrip(rows, cols) ? ss(10.5) : ss(12);
const labelFont = (rows: number, cols: number) =>
  isDense(rows, cols) ? ss(7) : isStrip(rows, cols) ? ss(8.5) : ss(10);
const labelHeight = (titles: boolean, rows: number, cols: number) =>
  titles ? ss(4) + labelLines(rows, cols) * labelLine(rows, cols) : 0;

/**
 * ONE SIZE FOR THE WHOLE GRID, chosen so the longest WORD fits a cell.
 *
 * Per-label `adjustsFontSizeToFit` was worse than the problem it solved: each
 * caption shrank on its own, so "Up" and "Soul" sat at full size beside a
 * "Manchester by the Sea" at two thirds of it, and the row read as a mistake.
 * A grid of captions is one typographic element and has one size.
 *
 * The size is set by the longest word, because a word is what cannot wrap:
 * "Perfect" wider than its cell is what produced "Perfec" / "t Blue". Width is
 * estimated at 0.58em per character, which is about right for this weight at
 * these sizes and does not need to be exact -- it is a floor, and it is capped
 * so a grid of short titles never grows past its design size.
 */
/* An eleventh of the card's width. It was a tenth, and the third caption line
   pushed the 3x3 and 6x3 grids two points under it -- taking nine and
   eighteen off the post's picker for the sake of two points nobody can see in
   a picture that exports at three times this size. It still refuses what it
   was put there for: twenty captioned posters on a post can only be drawn as
   ten columns of 20pt, and that is not offered. */
const MIN_CELL = Math.round(EXPORT_W / 11);

const CHAR_EM = 0.58;
function fittedLabelFont(titles: string[], cellW: number, rows: number, cols: number): number {
  const base = labelFont(rows, cols);
  if (!titles.length) return base;
  // TWO THINGS HAVE TO FIT, and only the first was being checked.
  //
  // The longest WORD, because a word cannot wrap: "Perfect" wider than its
  // cell is what produced "Perfec" / "t Blue".
  const longestWord = titles.reduce((n, t) => Math.max(n, ...t.split(/\s+/).map((w) => w.length)), 1);
  // And the longest TITLE across the lines it is allowed, because a title that
  // needs fourteen characters a line and is given eleven ends in an ellipsis
  // -- "Manches / ter by t...", which is what was on the card.
  const perLine = Math.ceil(
    titles.reduce((n, t) => Math.max(n, t.length), 1) / labelLines(rows, cols),
  );
  const needed = cellW / (CHAR_EM * Math.max(longestWord, perLine));
  // A floor, because past this nothing is readable and one freakish title is
  // not worth shrinking eleven good captions for. `Spider-Man: Across the
  // Spider-Verse` in a 42pt cell is that title, and it still ellipsises.
  return Math.max(base * 0.55, Math.min(base, needed));
}

/**
 * The smallest poster still worth calling a poster -- and it depends on
 * whether anything is written under it.
 *
 * Twenty favourites with titles on the 4:5 card came out as ten columns of
 * 20pt covers captioned "Pe r...", "Ma n...", with half the card empty
 * underneath. The arrangement was not wrong; it was the best of a set of
 * arrangements that should never have been offered, and something has to say
 * where that set ends.
 *
 * A NINTH of the width bare, an EIGHTH with a title, because the title is what
 * needs the room: at a ninth the artwork still reads as artwork -- that is the
 * 24-poster wall, and it is deliberate, a year of watching rather than a
 * top-four -- but a caption that narrow is an abbreviation. The bare floor is
 * set exactly where the wall lives so that nothing which works today stops
 * being offered.
 */
/**
 * How to arrange `count` posters on a card `cardH` tall, and how big they come
 * out. Pure, and at module scope, because the COUNT PICKER has to ask the same
 * question the card does -- a count it cannot draw properly is a count it must
 * not offer.
 *
 * WIDTH FIRST, AND THAT IS A CORRECTION.
 *
 * It used to take the biggest poster, on the reasoning that biggest poster and
 * fullest card are the same choice. They are not. A 2:3 poster in a squarish
 * card is bound by HEIGHT, so the arrangements all end up spending the full
 * height and differing in how much WIDTH they leave behind -- and the rule
 * picked twelve posters as 4x3 at 45pt, filling 60% of the width, over 6x2 at
 * 42pt filling 98%. Three points of poster for a fifth of the card down each
 * side.
 *
 * It also decides where the leftover SITS, which is the part that reads. Empty
 * space down both sides looks like a mistake; the same space above the logo
 * looks like a margin -- and it is the margin that was missing when the bottom
 * row of captions ran into OPENTV.
 *
 * So: widest grid wins, biggest poster breaks the tie, and MIN_CELL stops it
 * degenerating into a stripe of thumbnails. Two guards on top of it: a poster
 * under MIN_CELL is not an arrangement, and beyond three posters a single ROW
 * is not either -- four across an otherwise empty card is not a wall, it is a
 * shelf with nothing under it.
 *
 * WIDTHS ARE FLOORED TO WHOLE POINTS, and that is not tidiness. The cell came
 * out 72.111pt for a 3x3; the row container was set to exactly three of those
 * plus the gaps, and React Native rounds each child to device pixels
 * independently. Three cells rounding up by a third of a point each overflow a
 * container sized to the exact sum, the third poster wraps to a new row, and
 * `overflow: hidden` eats it -- a 3x3 that draws eight posters and leaves no
 * trace of the ninth. A floored width plus a point of slack cannot.
 */
function bestGrid(count: number, titles: boolean, cardH: number, profile = false) {
  let best = { cols: 1, w: 0, h: 0, rows: count, gridW: 0 };
  let widest = { cols: 1, w: 0, h: 0, rows: count, gridW: 0 };
  const top = profile ? RESERVE_TOP_PROFILE : RESERVE_TOP;
  const bottom = profile ? RESERVE_BOTTOM_PROFILE : RESERVE_BOTTOM;
  for (let cols = 1; cols <= count; cols++) {
    if (count % cols !== 0) continue;
    /* ONE ROW, NOT THE WIDEST. A profile card is a strip under a name, so the
       arrangement is decided by what the card IS and there is nothing for the
       solver to choose between. It still runs, because the width it reports is
       what the picker checks a count against. */
    if (profile && cols !== count) continue;
    const rows = count / cols;
    const labelH = labelHeight(titles, rows, cols);
    const availW = EXPORT_W - PAD * 2 - GAP * (cols - 1);
    const availH = cardH - top - bottom - GAP * (rows - 1);
    const floored = Math.floor(Math.min(availW / cols, ((availH / rows - labelH) * 2) / 3));
    /* EVEN, so `w * 3 / 2` is a whole number. An odd cell rounds its poster up
       half a point, and on the one arrangement that spends the card's full
       height -- two posters on a Post -- that half point is more than there
       is, so the band flexes and the bottom of both posters is clipped. Only
       on the profile path: the grid arrangements are tuned around the widths
       they produce today and a point off any of them re-picks ties. */
    const w = profile ? floored - (floored % 2) : floored;
    const here = { cols, w, h: Math.round((w * 3) / 2) + labelH, rows, gridW: w * cols + GAP * (cols - 1) };
    // The fallback, so a count with no acceptable arrangement still reports
    // its best poster width and the picker can refuse it on that.
    if (w > best.w) best = here;
    if (w < MIN_CELL) continue;
    /* "A single row of four is a shelf with nothing under it" -- true of a
       bare card, and the profile header is exactly the thing that was
       missing. */
    if (!profile && count > 3 && rows < 2) continue;
    if (here.gridW > widest.gridW || (here.gridW === widest.gridW && w > widest.w)) widest = here;
  }
  return widest.w > 0 ? widest : best;
}

/** Where a named card points (2.4.1): the public profile page the Worker
 *  already serves on `theopentv.com/@*` (backend `routes/web.ts`), which shows
 *  a private profile's name and nothing else. */
const profileAddress = (handle: string) => `theopentv.com/@${handle}`;

/** The rank badge: a third of the cell, never smaller than a readable dot. */
const rankSize = (cellW: number) => {
  const d = Math.max(ss(13), Math.round(cellW * 0.3));
  return { width: d, height: d, borderRadius: d / 2, bottom: Math.round(d * 0.25) };
};

export default function ShareFavoritesScreen() {
  const preview = usePreview();
  const { type, source, list: listName } = useLocalSearchParams<{ type?: string; source?: string; list?: string }>();
  const isShows = type === 'shows';
  /*
   * TWO SHELVES, ONE CARD.
   *
   * A favourites shelf is curation and changes once a year; a recent shelf is a
   * diary and changes every week. They are worth sharing for opposite reasons
   * and they draw identically -- a grid of posters -- so this screen takes
   * whichever it is told and the readers in `db.ts` return the same shape.
   */
  const isRecent = source === 'recent';
  /* MIXED: the whole library, shows and films on one card (profile menu). The
     Shows / Films switch only filters the picker; picks from both land in the
     same `picked` list. */
  const isMixed = source === 'library';
  /* ONE OF YOUR LISTS, in its own order (2.4.1, the list's ⋯ menu): the order
     the owner dragged is the ranking, so it seeds the picks as it stands. */
  const isList = source === 'list' && !!listName;
  const [tab, setTab] = useState<'shows' | 'movies'>('shows');
  /* Read once: neither can change while this screen is open. */
  const [handle] = useState(getHandle);
  const [avatarUri] = useState(() => profileImageUri('avatar'));
  const cardRef = useRef<ViewInstance>(null);
  /* Post is the default for the same reason it is on the title card: it is the
     only one of the shapes no feed crops. */
  const [shape, setShape] = useState<'post' | 'story'>('post');
  const cardH = shape === 'story' ? STORY_H : POST_H;

  const items = useMemo(() => {
    if (isList) {
      const list = getCustomLists().find((l) => l.name === listName);
      return (list?.items ?? []).map((i) => ({
        key: i.kind === 'show' && i.tvdbId ? `s:${i.tvdbId}` : `m:${i.name}`,
        poster: i.poster,
        title: i.name,
        on: null as string | null,
      }));
    }
    if (isMixed) {
      // Alternated, so the opening picks are already a mix. Keys are prefixed:
      // a show id and a film name must never collide.
      const sh = getLibraryShows().map((s) => ({ key: `s:${s.tvdbId}`, poster: s.posterUrl, title: s.name, on: null as string | null, kind: 'shows' }));
      const mv = getLibraryMovies().map((m) => ({ key: `m:${m.name}`, poster: m.poster, title: m.title, on: null as string | null, kind: 'movies' }));
      const out: typeof sh = [];
      for (let i = 0; i < Math.max(sh.length, mv.length); i++) {
        if (sh[i]) out.push(sh[i]);
        if (mv[i]) out.push(mv[i]);
      }
      return out;
    }
    if (isRecent) {
      return isShows
        ? getRecentShows().map((s) => ({ key: String(s.tvdbId), poster: s.posterUrl, title: s.name, on: s.watchedOn }))
        : getRecentMovies().map((m) => ({ key: m.name, poster: m.poster, title: m.title, on: m.watchedOn }));
    }
    return isShows
      ? getFavoriteShows().map((s) => ({ key: String(s.tvdbId), poster: s.posterUrl, title: s.name, on: null }))
      : getFavoriteMovies().map((m) => ({ key: m.name, poster: m.poster, title: m.title, on: null }));
  }, [isShows, isRecent, isMixed, isList, listName]);

  /** Titles under the posters. OFF by default: the posters are the picture,
   *  and at 16 or 24 a caption under each is a wall of six-point text.
   *  Declared above `options` because it is one of the things that decides
   *  which counts can be drawn at all. */
  const [titles, setTitles] = useState(false);

  /**
   * WHETHER THIS CARD SAYS WHO MADE IT.
   *
   * OFF by default (Mahmood, 11 Nov; it was on). It is a NAME, on a picture
   * that is about to be posted somewhere public, and that is not a decision to
   * make on somebody's behalf -- a shelf of films is worth posting to a group
   * chat or a forum where the reader would rather not be looked up. One tap
   * puts it back.
   *
   * It governs the footer line as well as the profile head, and it has to:
   * a switch called "show my profile" that leaves the handle printed at the
   * bottom is not a switch, it is a place the name moved to.
   *
   * Not offered at all to somebody who never joined the community -- they
   * have no handle, so the card is already anonymous and the control would
   * do nothing.
   */
  const [showProfile, setShowProfile] = useState(false);
  /** 1, 2, 3… on the posters, in the order picked (2.4.1). On for a list,
   *  whose order is the point; off elsewhere, where it is a choice. */
  const [numbers, setNumbers] = useState(isList);

  /* Only the counts they can actually fill -- offering 9 to somebody with five
     favourites is offering a picture with four holes in it -- AND only the
     ones that fit.
     
     The second half is new and it is the shape's doing. The header and the
     floor of this card are fixed content, so they cost the same 221pt on
     either shape; on the 640pt story that is a third of it and on the 450pt
     post it is half, leaving 229pt of grid. Twenty posters with titles do not
     go into 229pt, and the layout did the only thing it could: it found the
     least-bad arrangement and drew it. A control should not offer a result
     nobody would want, so the counts that cannot be drawn are simply not
     there -- turn titles off, or switch to Story, and they come back. */
  /* A count draws as a profile card or as a grid, and the picker has to ask
     `bestGrid` the same question the card will -- otherwise it offers four,
     the card lays four out in one row, and the two disagree about whether
     that fits. Needs the handle, because the header this unlocks is a byline
     and there is nobody to put in it otherwise. */
  const asProfile = useCallback(
    (c: number) => !!handle && showProfile && c <= 4,
    [handle, showProfile],
  );
  const options = (isRecent ? RECENT_COUNTS : COUNTS).filter(
    (c) => c <= items.length && bestGrid(c, titles, cardH, asProfile(c)).w >= MIN_CELL,
  );
  /*
   * FOUR TO BEGIN WITH ON A RECENT CARD, the biggest grid on a favourites one.
   *
   * Opening at the largest option is right for a shelf somebody curated -- they
   * chose those titles and want them all seen. A diary is the other way round:
   * "the last four" is the readable one, twelve is a wall you then have to trim
   * down, and nobody opens a share screen wanting to do subtraction first.
   */
  const initialCount = (opts: readonly number[]) =>
    opts.length === 0
      ? 0
      : isRecent
        ? (opts.includes(4) ? 4 : opts[0])
        : // An empty card to fill from the whole library: nine is a grid you
          // can finish, twenty-four is homework.
          isMixed
          ? (opts.includes(9) ? 9 : opts[opts.length - 1])
          : opts[opts.length - 1];
  const [n, setN] = useState(() => initialCount(options));
  const count = (options as readonly number[]).includes(n) ? n : options[options.length - 1];

  /* Keys in the order they were chosen -- the card draws them in this order, so
     the first one tapped is the top-left poster. Seeded from the shelf's own
     order, which is why doing nothing already produces the right card. */
  const [picked, setPicked] = useState<string[]>(() =>
    // FROM THE WHOLE LIBRARY IT STARTS EMPTY (Mahmood, 11 Nov). Favourites are
    // already a choice, so seeding from them is right; twenty-four titles the
    // app picked out of a whole library are somebody else's card, every one
    // of which had to be tapped away before choosing.
    isMixed ? [] : items.slice(0, initialCount(options)).map((i) => i.key),
  );

  /* Changing the grid keeps what is already chosen and fills the rest from the
     shelf, so switching 4 to 9 does not throw away four taps. Shrinking trims
     the end, which is the half the reader was least attached to. */
  const setCount = useCallback(
    (next: number) => {
      setN(next);
      setPicked((prev) => {
        if (prev.length >= next) return prev.slice(0, next);
        if (isMixed) return prev; // never fill a card the reader is building
        const fill = items.map((i) => i.key).filter((k) => !prev.includes(k));
        return [...prev, ...fill.slice(0, next - prev.length)];
      });
    },
    [items, isMixed],
  );

  /**
   * A FULL GRID USED TO EAT THE TAP.
   *
   * It returned `prev` unchanged once `count` posters were chosen, so the only
   * way to exchange one was to work out — with nothing on screen saying so —
   * that you must first tap a chosen poster to remove it and then tap the new
   * one. Two taps, in an order nobody was told, to do the single thing this
   * shelf is for. Fading the unpicked posters was meant to explain that and
   * explained nothing: it reads as "disabled", which is exactly the wrong
   * lesson.
   *
   * So a tap on a new poster when the grid is full takes the LAST slot. That
   * position is the one the reader has spent the least thought on, the badge
   * number does not move, and the swap is visible in the preview immediately.
   * Nothing dead-ends.
   */
  const toggle = useCallback(
    (key: string) => {
      tapLight();
      setPicked((prev) => {
        if (prev.includes(key)) return prev.filter((k) => k !== key);
        if (prev.length >= count) return [...prev.slice(0, count - 1), key];
        return [...prev, key];
      });
    },
    [count],
  );

  /**
   * The arrangement, chosen rather than declared.
   *
   * WIDTHS ARE FLOORED TO WHOLE POINTS, and that is not tidiness. The cell came
   * out 72.111pt for a 3x3; the row container was set to exactly three of those
   * plus the gaps, and React Native rounds each child to device pixels
   * independently. Three cells rounding up by a third of a point each overflow
   * a container sized to the exact sum, the third poster wraps to a new row,
   * and `overflow: hidden` eats it — a 3x3 that draws eight posters and leaves
   * no trace of the ninth. A floored width plus a point of slack cannot.
   */
  const profile = asProfile(count);
  const layout = useMemo(
    () => bestGrid(count, titles, cardH, profile),
    [count, titles, cardH, profile],
  );

  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
  // The whole library can be thousands of posters: a FlatList draws what is on
  // screen, and the filtered array is memoised so it is not rebuilt every render.
  // A whole library is too long to scroll for one title: the search narrows the
  // shelf only, never what is already picked (11 Nov).
  const [query, setQuery] = useState('');
  const shelf = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ofTab = isMixed ? items.filter((i) => 'kind' in i && i.kind === tab) : items;
    return q ? ofTab.filter((i) => i.title.toLowerCase().includes(q)) : ofTab;
  }, [items, isMixed, tab, query]);
  /* SLICED, because `count` no longer only changes when somebody taps a
     count. Turning titles on, or switching to Post, can take the option they
     were on away -- and then `picked` still holds twenty keys while the grid
     is built for six. Without this the card drew all twenty into a six-cell
     arrangement. */
  const shown = picked.slice(0, count).map((k) => byKey.get(k)).filter((x): x is (typeof items)[number] => !!x);
  const full = picked.length >= count;
  // A card built from scratch goes out whole: its empty slots are only a guide.
  const shareOff = isMixed ? !full : !picked.length;

  /* One size for every caption on the card -- see `fittedLabelFont`. */
  const labelSize = useMemo(
    () => fittedLabelFont(shown.map((i) => i.title), layout.w, layout.rows, layout.cols),
    [shown, layout.w, layout.rows, layout.cols],
  );

  /* The span the grid covers, from the items on it rather than from today:
     a card made on Friday about Monday's watching should say Monday. */
  const watchedRange = useMemo(() => {
    if (!isRecent) return null;
    const dates = shown.map((i) => i.on).filter((d): d is string => !!d).sort();
    if (dates.length === 0) return null;
    const fmt = (d: string) =>
      new Date(d).toLocaleDateString(intlTag(currentLocale()), { day: 'numeric', month: 'short' });
    const first = fmt(dates[0]);
    const last = fmt(dates[dates.length - 1]);
    const range = first === last ? first : `${first} – ${last}`;
    /* TWO FORMS, BECAUSE ONE OF THEM SHARES A LINE. Standing alone under the
       heading it needs the verb -- a bare "Sep 22 – Sep 25" on its own line
       says nothing about what happened then. Beside the section label it does
       not: "FILMS I'VE WATCHED" has already supplied the verb, and repeating
       it was what squeezed the label into "FILMS I'VE WATC...". */
    return { long: t('shareFavorites.watchedRange', { range }), short: range };
  }, [isRecent, shown]);

  const defaultHeading = isList
    ? listName!
    : isMixed
    ? t('shareFavorites.headingMixed')
    : isRecent
    ? isShows
      ? t('shareFavorites.recentShows')
      : t('shareFavorites.recentMovies')
    : isShows
      ? t('shareFavorites.headingShows')
      : t('shareFavorites.headingMovies');
  // THE CARD'S TITLE IS THEIRS TO WRITE (Mahmood, 11 Nov): "What I watch" is a
  // default, not a statement everybody wants to make. Empty means the default.
  const [customTitle, setCustomTitle] = useState('');
  const heading = customTitle.trim() || defaultHeading;

  const share = async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
      // JPEG, NOT PNG, AND THE REASON IS WHAT THIS PICTURE IS.
      //
      // PNG is lossless: it stores every pixel exactly, which is right for flat
      // colour and transparency and wrong for this. A share card is poster
      // artwork -- a photograph, essentially -- with text laid over it, and
      // PNG was spending 3.1 MB encoding film grain byte for byte. At 0.92 the
      // same 1080x1920 card lands in the hundreds of kilobytes with nothing a
      // human can see missing.
      //
      // The alternative somebody reaches for first is dropping to 720, and it
      // is the wrong lever twice over: it costs real sharpness, and 1080 is the
      // width Instagram Stories actually wants. Fix the encoding, keep the
      // pixels.
      //
      // Nothing is lost to JPEG's lack of transparency: every one of these
      // cards is opaque by construction.
      const uri = await captureRef(cardRef, { format: 'jpg', quality: 0.92, useRenderInContext: true });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Sharing = require('expo-sharing') as typeof import('expo-sharing');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/jpeg',
          UTI: 'public.jpeg',
          dialogTitle: heading,
        });
        return;
      }
      await Share.share({ url: uri, message: withLink(heading) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('native module') || msg.includes('RNViewShot')) {
        Alert.alert(t('shareCard.buildNeededTitle'), t('shareCard.buildNeededBody'));
      } else {
        Alert.alert(t('shareCard.shareFailedTitle'), msg);
      }
    }
  };

  if (!count) {
    return (
      <Screen>
        <NavHeader title={isMixed || isList ? t('shareFavorites.titleMixed') : isRecent ? t('shareFavorites.recentTitle') : t('shareFavorites.title')} />
        <Text style={s.empty}>
          {isMixed || isList ? t('shareFavorites.emptyMixed') : isShows ? t('shareFavorites.emptyShows') : t('shareFavorites.emptyMovies')}
        </Text>
      </Screen>
    );
  }

  return (
    <Screen>
      <NavHeader title={isMixed || isList ? t('shareFavorites.titleMixed') : isRecent ? t('shareFavorites.recentTitle') : t('shareFavorites.title')} />
      <ScrollView
        contentContainerStyle={{ alignItems: 'center', gap: 14, paddingBottom: 28, paddingTop: 6 }}>
        {/* The count, and nothing else to decide. Hidden entirely when there is
            only one grid they can fill — a control with one option is furniture. */}
        {options.length > 1 && (
          <View style={[s.counts, s.countsFit]}>
            {options.map((g) => (
              <Pressable accessibilityRole="tab" accessibilityState={{ selected: g === count }}
                key={g}
                style={[s.countTab, s.countTabFit, g === count && s.countTabOn]}
                onPress={() => {
                  tapSelection();
                  setCount(g);
                }}>
                <Text style={[s.countText, g === count && { color: colors.onBrand }]}>{g}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Two switches about what is PRINTED on the card, so they share a
            row. The count and the shape either side of them are about its
            arrangement, which is a different question. Wraps rather than
            squeezing: "Afficher les titres" and "Afficher mon profil" on one
            line is wider than a narrow phone. */}
        <View style={s.toggles}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: titles }}
            style={s.titlesRow}
            onPress={() => {
              tapLight();
              setTitles((v) => !v);
            }}>
            <Ionicons
              name={titles ? 'checkbox' : 'square-outline'}
              size={18}
              color={titles ? colors.brand : colors.faint}
            />
            <Text style={[s.titlesText, titles && { color: colors.text }]}>
              {t('shareFavorites.showTitles')}
            </Text>
          </Pressable>

          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: numbers }}
            style={s.titlesRow}
            onPress={() => {
              tapLight();
              setNumbers((v) => !v);
            }}>
            <Ionicons name={numbers ? 'checkbox' : 'square-outline'} size={18} color={numbers ? colors.brand : colors.faint} />
            <Text style={[s.titlesText, numbers && { color: colors.text }]}>{t('shareFavorites.showNumbers')}</Text>
          </Pressable>

          {!!handle && (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: showProfile }}
              style={s.titlesRow}
              onPress={() => {
                tapLight();
                setShowProfile((v) => !v);
              }}>
              <Ionicons
                name={showProfile ? 'checkbox' : 'square-outline'}
                size={18}
                color={showProfile ? colors.brand : colors.faint}
              />
              <Text style={[s.titlesText, showProfile && { color: colors.text }]}>
                {t('shareFavorites.showProfile')}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Same two shapes as the title card, same default, same words. */}
        <View style={s.counts}>
          {(['post', 'story'] as const).map((k) => (
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: shape === k }}
              key={k}
              style={[s.shapeTab, shape === k && s.countTabOn]}
              onPress={() => {
                tapSelection();
                setShape(k);
              }}>
              <Ionicons
                name={k === 'post' ? 'square-outline' : 'phone-portrait-outline'}
                size={15}
                color={shape === k ? colors.onBrand : colors.dim}
              />
              <Text style={[s.countText, shape === k && { color: colors.onBrand }]}>
                {t(k === 'post' ? 'shareCard.shapePost' : 'shareCard.shapeStory')}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={customTitle}
          onChangeText={setCustomTitle}
          placeholder={defaultHeading}
          placeholderTextColor={colors.faint}
          accessibilityLabel={t('shareFavorites.titleField')}
          style={s.titleInput}
          maxLength={40}
          returnKeyType="done"
        />
        <View style={[s.box, { width: preview.w, height: shape === 'story' ? preview.storyH : preview.postH }]}>
          <View style={[s.scale, { transform: [{ scale: preview.scale }] }]}>
            <View ref={cardRef} collapsable={false} style={[s.card, { height: cardH }]}>
              <LinearGradient
                // THE APP'S OWN COLOUR at the top, as Wrapped has it (Mahmood,
                // 11 Nov): the accent glows in and gives way to the dark the
                // posters sit on, so every card looks like the app it came from.
                // Fading the accent itself to transparent over the card's own
                // black: a stop at an opaque grey drew a hard band mid-card.
                colors={[`${colors.brand}3D`, `${colors.brand}14`, `${colors.brand}00`]}
                locations={[0, 0.35, 0.7]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />

              {/* NO KICKER. It read "MY FAVOURITES" directly above "My
                  favourite shows" — the same words twice, and between them
                  they took 203pt of a 640pt card. A third of the picture
                  spent on a label, while the posters it was labelling were
                  shrunk to fit what was left. */}
              {/* WHEN, which is the whole difference between this shelf and the
                  favourites one. A favourites grid is true whenever you look at
                  it; a recent grid is only true on a date, and a card that
                  leaves the date off is claiming the first about the second. */}
              {profile ? (
                /*
                 * THE BYLINE HEAD. Avatar, handle, rule, then the heading
                 * demoted to the label of the row under it -- which is the
                 * shape every "my recent four" post on the internet already
                 * has, and the reason it works is that the reader is told
                 * WHOSE four before they are told what they are.
                 */
                <>
                  <View style={s.avatar}>
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    ) : (
                      <Text style={s.avatarLetter}>{handle?.[0]?.toUpperCase() ?? '?'}</Text>
                    )}
                  </View>
                  <Text style={s.headHandle}>@{handle}</Text>
                  <View style={s.rule} />
                  {/* The date sits on the label's line rather than under it:
                      one strip of small caps across the card, the way a
                      section header and its timestamp read everywhere else. */}
                  <View style={s.labelRow}>
                    {/* SHRINKS RATHER THAN ELLIPSISING. Small caps with
                        letter-spacing is the widest way to set a line, the
                        heading is a whole sentence in some of the six
                        locales, and it shares the row with a date -- so the
                        one thing it must never do is run out of room and cut
                        itself off mid-word, which is what "FILMS I'VE WATC..."
                        was. */}
                    <Text
                      style={s.sectionLabel}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.62}>
                      {heading}
                    </Text>
                    {!!watchedRange && (
                      <Text style={s.sectionWhen} numberOfLines={1}>
                        {watchedRange.short}
                      </Text>
                    )}
                  </View>
                </>
              ) : (
                <>
                  <Text style={s.heading} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {heading}
                  </Text>
                  {!!watchedRange && <Text style={s.when}>{watchedRange.long}</Text>}
                </>
              )}

              {/* The +1 is the whole fix for the missing ninth poster: the
                  container is a point wider than the sum of its floored
                  children, so per-child pixel rounding can never push the last
                  one in a row onto the next line. */}
              {/* The grid takes the whole middle and sits in the centre of it.
                  Leftover height used to pile up in one place -- under the
                  last row, directly above the mark -- which is the one place
                  it reads as a mistake rather than a margin. Split above and
                  below, the same space is breathing room. */}
              <View style={s.gridBand}>
              <View
                style={[s.grid, { width: layout.w * layout.cols + GAP * (layout.cols - 1) + 1 }]}>
                {shown.map((it, rank) => (
                  <View key={it.key} style={{ width: layout.w }}>
                    <View style={[s.cell, { width: layout.w, height: Math.round((layout.w * 3) / 2) }]}>
                      {it.poster ? (
                        <Image
                          source={{ uri: it.poster }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="disk"
                        />
                      ) : (
                        <View style={[StyleSheet.absoluteFill, s.fallback]}>
                          <Text style={s.fallbackText} numberOfLines={3}>
                            {it.title}
                          </Text>
                        </View>
                      )}
                      {/* THE RANK, bottom centre over the artwork, sized with the
                          cell so a 24-grid and a 4-grid both read it. */}
                      {numbers && (
                        <View style={[s.rank, rankSize(layout.w)]}>
                          <Text style={[s.rankText, { fontSize: Math.round(rankSize(layout.w).width * 0.5) }]}>{rank + 1}</Text>
                        </View>
                      )}
                    </View>
                    {/* SHRINKS RATHER THAN BREAKING. "Perfect Blue" in a cell
                        narrower than the word "Perfect" was wrapped mid-word --
                        "Perfec" then "t Blue" -- because nothing told the label
                        it could be smaller. It can now, down to two thirds,
                        which is the difference between a title and a typo. */}
                    {titles && (
                      <Text
                        style={[
                          s.cellTitle,
                          { fontSize: labelSize, lineHeight: labelLine(layout.rows, layout.cols) },
                        ]}
                        numberOfLines={labelLines(layout.rows, layout.cols)}>
                        {it.title}
                      </Text>
                    )}
                  </View>
                ))}
                {/* The slots still to fill, numbered, on a card being built
                    from scratch. Share stays off until they are all filled,
                    so these never reach the picture. */}
                {isMixed &&
                  Array.from({ length: Math.max(0, count - shown.length) }, (_, i) => (
                    <View key={`slot-${i}`} style={{ width: layout.w }}>
                      <View style={[s.cell, s.slot, { width: layout.w, height: Math.round((layout.w * 3) / 2) }]}>
                        <Text style={s.slotText}>{shown.length + i + 1}</Text>
                      </View>
                    </View>
                  ))}
              </View>
              </View>

              {/* WHOSE CARD, then the app, small: the name is what a reader
                  of the post cares about, the mark only says where it came
                  from (11 Nov). */}
              {/* THE ADDRESS, when they chose to be named (2.4.1): where the
                  reader finds the rest of this person's shelves. */}
              {!!handle && showProfile && !profile && <Text style={s.handle}>{profileAddress(handle)}</Text>}
              <View style={[s.brand, s.brandLeft, !!handle && showProfile && !profile && s.brandUnderHandle]}>
                {/* The mark, then the name, at the card's left edge, and no
                    address (Mahmood, 11 Nov): the card is a picture of what
                    somebody watches, not an advert, and "OpenTV" finds the app
                    on its own. Left-to-right in every language: it is a logo. */}
                <Image
                  source={require('@/assets/images/mark.png')}
                  style={s.mark}
                  contentFit="contain"
                />
                {/* A profile card names them up top; the address takes the
                    brand's place here rather than adding a line the measured
                    floor has no room for. */}
                <Text style={s.brandText}>{!!handle && showProfile && profile ? profileAddress(handle) : 'OPENTV'}</Text>
              </View>
              {/*
                WHOSE CARD THIS IS.
                
                None of the share cards carried a handle, so a grid of twelve
                posters arrived on somebody's timeline as an anonymous picture
                with an app's name on it -- the one thing it was NOT supposed to
                be. The tagline still sells the app; this says who is talking.
                
                Only when there is one to show: somebody who never joined the
                community has no handle, and inventing a name for them would be
                worse than the omission this replaces.
              */}
              {/*
                THE PERSON GETS THEIR OWN LINE.
                
                Squeezed onto the front of the tagline -- "@noddy · Open source
                · your data, forever" -- the handle read as the first clause of
                a slogan rather than as a byline, and the whole thing became one
                grey sentence too long to take in. Whose card it is and what the
                app is are two different facts and they are now two lines: the
                name brighter, because it is the one a reader cares about, and
                the slogan quieter underneath it.
              */}
            </View>
          </View>
        </View>

        {/*
          THE SHELF, and the numbers on it are the point.

          A tick would say "in", which is not enough: the card draws these in
          the order they were tapped, so the badge shows the POSITION. Somebody
          who wants a particular poster top-left can see how to get it without
          being told, and somebody who does not care never looks.

          Horizontal, because it sits under a 9:16 preview and a wrapping grid
          of every favourite would push the share button off the screen for
          anybody with more than a dozen.
        */}
        {isMixed && (
          <View style={s.counts}>
            {(['shows', 'movies'] as const).map((k) => (
              <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
                key={k}
                style={[s.shapeTab, tab === k && s.countTabOn]}
                onPress={() => {
                  tapSelection();
                  setTab(k);
                }}>
                <Text style={[s.countText, tab === k && { color: colors.onBrand }]}>
                  {t(k === 'shows' ? 'shareFavorites.tabShows' : 'shareFavorites.tabMovies')}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('shareFavorites.search')}
          placeholderTextColor={colors.faint}
          style={s.search}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.shelf}
          style={{ alignSelf: 'stretch' }}
          data={shelf}
          keyExtractor={(it) => it.key}
          extraData={picked}
          initialNumToRender={8}
          renderItem={({ item: it }) => {
            const at = picked.indexOf(it.key);
            const on = at >= 0;
            return (
              <Pressable accessibilityRole="checkbox" accessibilityLabel={posterSpeech(it.title)} accessibilityState={{ checked: on }}
                onPress={() => toggle(it.key)}
                style={[s.pick, on && s.pickOn]}>
                {it.poster ? (
                  <Image source={{ uri: it.poster }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                ) : (
                  <View style={[StyleSheet.absoluteFill, s.fallback]}>
                    <Text style={s.pickFallbackText} numberOfLines={3}>
                      {it.title}
                    </Text>
                  </View>
                )}
                {on && (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{at + 1}</Text>
                  </View>
                )}
              </Pressable>
            );
          }}
        />

        {/*
          TWO LINES, AND THE SECOND ONE IS ALWAYS TRUE.

          The first line changes with the state and so can only ever describe
          half of what the shelf does. Removing works whether the grid is full
          or not, and it is the action nobody guesses: a tap that ADDS is
          obvious, a tap that takes something back out is not, and the badge
          showing a position looks like a label rather than a thing you can
          undo. So it is stated outright, all the time, rather than being left
          for the reader to discover by accident.
        */}
        <Text style={s.hint}>
          {full ? t('shareFavorites.hintFull') : t('shareFavorites.hintPick', { count: count - picked.length })}
        </Text>
        <Text style={s.hintQuiet}>{t('shareFavorites.hintRemove')}</Text>

        <Pressable accessibilityRole="button" accessibilityState={{ disabled: shareOff }}
          style={[s.shareBtn, shareOff && s.shareBtnOff]}
          disabled={shareOff}
          onPress={() => void oneAtATime('share', share)}>
          <Ionicons name="share-outline" size={18} color={colors.onBrand} />
          <Text style={s.shareText}>{t('shareFavorites.share')}</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  empty: { color: colors.dim, fontSize: 15, textAlign: 'center', marginTop: 60, paddingHorizontal: 32, lineHeight: 22 },

  counts: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.pill, padding: 3, gap: 2 },
  countTab: { minWidth: 42, alignItems: 'center', paddingVertical: 7, borderRadius: radius.pill },
  countTabOn: { backgroundColor: colors.brand },
  // ELEVEN COUNTS ACROSS ONE ROW, never wider than the screen: at a larger text
  // size the fixed 42pt tabs ran off the right edge (11 Nov). They share it.
  countsFit: { alignSelf: 'stretch', marginHorizontal: space.lg },
  countTabFit: { flex: 1, minWidth: 0 },
  search: {
    alignSelf: 'stretch',
    marginHorizontal: space.lg,
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  countText: { color: colors.dim, fontSize: 13, fontWeight: '700' },

  shapeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },

  // Height comes from the shape — see the preview box above.
  box: { borderRadius: 12, overflow: 'hidden' },
  // The START corner, which in Arabic is the right: an RTL layout puts the
  // export-sized card against the box's right edge, and shrinking it towards
  // the left pulled it out of the box, so the preview was cut in half (11 Nov).
  scale: { transformOrigin: I18nManager.isRTL ? 'top right' : 'top left' },
  card: {
    width: EXPORT_W,
    // Square -- `box` rounds the preview. See the note in share-card.tsx.
    overflow: 'hidden',
    backgroundColor: '#08080A',
    alignItems: 'center',
    paddingTop: ss(20),
  },

  when: { color: 'rgba(255,255,255,0.55)', fontSize: ss(11), fontWeight: '600', marginTop: ss(-10), marginBottom: ss(12), textAlign: 'center' },
  heading: {
    color: '#FFFFFF',
    fontSize: ss(22),
    lineHeight: ss(26),
    fontWeight: '900',
    letterSpacing: ls(-0.3),
    marginBottom: ss(10),
    textAlign: 'center',
    paddingHorizontal: ss(16),
  },

  /* The byline head. Sizes match `RESERVE_TOP_PROFILE` — anything added here
     has to be added there too, or the posters pay for it. */
  avatar: {
    width: HEAD_AVATAR,
    height: HEAD_AVATAR,
    borderRadius: HEAD_AVATAR / 2,
    backgroundColor: '#1C1C1E',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ss(6),
  },
  avatarLetter: { color: colors.brand, fontSize: ss(20), fontWeight: '800' },
  headHandle: {
    color: '#FFFFFF',
    fontSize: ss(12),
    fontWeight: '800',
    letterSpacing: ls(-0.2),
    marginTop: ss(7),
  },
  rule: {
    height: 1,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginTop: ss(13),
    marginHorizontal: PAD,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    paddingHorizontal: PAD,
    marginTop: ss(11),
    marginBottom: ss(10),
    gap: ss(8),
  },
  sectionLabel: {
    flexShrink: 1,
    color: 'rgba(255,255,255,0.62)',
    fontSize: ss(9.5),
    fontWeight: '800',
    letterSpacing: ls(1.1),
    textTransform: 'uppercase',
  },
  sectionWhen: { flexShrink: 0, color: 'rgba(255,255,255,0.42)', fontSize: ss(9), fontWeight: '700' },

  gridBand: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, justifyContent: 'center' },
  cell: { borderRadius: ss(8), overflow: 'hidden', backgroundColor: '#1C1C1E' },
  fallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#26262A', padding: ss(8) },
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: ss(2),
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.22)',
  },
  slotText: { color: 'rgba(255,255,255,0.35)', fontSize: ss(28), fontWeight: '800' },
  fallbackText: { color: colors.brand, fontSize: ss(12), fontWeight: '800', textAlign: 'center' },
  cellTitle: {
    color: 'rgba(255,255,255,0.82)',
    // fontSize and lineHeight come from the grid — see `fittedLabelFont`.
    fontWeight: '600',
    marginTop: ss(4),
    textAlign: 'center',
  },

  // `marginTop: 'auto'` so the mark sits on the floor of the card whatever the
  // grid above it comes out as — a 2x2 and a 3x3 leave very different slack.
  // `marginTop` is the guaranteed gap between the last row of posters and the
  // mark. The band above centres what is left over, but when the grid fills its
  // height there IS nothing left over -- and that is exactly when the two were
  // touching.
  brand: { flexDirection: 'row', alignItems: 'center', gap: ss(5), marginTop: ss(14), marginBottom: ss(12) },
  brandUnderHandle: { marginTop: ss(3) },
  brandLeft: { alignSelf: 'stretch', direction: 'ltr', justifyContent: 'flex-start', paddingStart: ss(20) },
  titleInput: {
    alignSelf: 'stretch',
    marginHorizontal: space.lg,
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
    textAlign: 'center',
  },
  mark: { width: ss(13), height: ss(13) },
  brandText: { color: 'rgba(255,255,255,0.85)', fontSize: ss(9.5), fontWeight: '900', letterSpacing: ls(0.8) },
  handle: { color: '#FFFFFF', fontSize: ss(12), fontWeight: '800', marginTop: ss(14) },
  rank: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderWidth: 1.5,
    borderColor: '#FFD400',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { color: '#FFFFFF', fontWeight: '800', fontVariant: ['tabular-nums'] },

  toggles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    columnGap: 20,
    rowGap: 6,
    paddingHorizontal: 18,
  },
  titlesRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  titlesText: { color: colors.dim, fontSize: 14, fontWeight: '600' },

  shelf: { flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
  pick: {
    width: 58,
    height: 87,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: '#1C1C1E',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  pickOn: { borderColor: colors.brand },
  pickFallbackText: { color: colors.brand, fontSize: 10, fontWeight: '800', textAlign: 'center' },
  badge: {
    position: 'absolute',
    top: 3,
    insetInlineEnd: 3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.onBrand, fontSize: 11, fontWeight: '900' },
  hint: { color: colors.dim, fontSize: 13, fontWeight: '600', textAlign: 'center', paddingHorizontal: 24 },
  hintQuiet: { color: colors.faint, fontSize: 12.5, textAlign: 'center', paddingHorizontal: 24, marginTop: -8 },

  shareBtnOff: { opacity: 0.4 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.brand,
    paddingVertical: 13,
    paddingHorizontal: 30,
    borderRadius: radius.pill,
  },
  shareText: { color: colors.onBrand, fontSize: 15, fontWeight: '800', letterSpacing: ls(0.4) },
});
