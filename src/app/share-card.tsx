import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { type ViewInstance, Alert, Dimensions, PixelRatio, Platform, Pressable, Share, StyleSheet, View, I18nManager } from 'react-native';
import { Text } from '@/components/text';

import { NavHeader, Screen, useScreenWidth } from '@/components/ui';
import { getEpisodeVote, getMovie, getRewatchDates, getSeasonEpisodes, getShowBrief } from '@/db';
import { episodeMeta, showMeta } from '@/metadata';
import { movieMeta } from '@/movie-metadata';
import { colors, radius, ls } from '@/theme';
import { tapSelection } from '@/haptics';
import { currentLocale, statusText, t } from '@/i18n';
import { runtimeLabel } from '@/duration';
import { SITE_HOST, withLink } from '@/share-link';
import { StarRow } from '@/components/half-stars';
import { oneAtATime } from '@/one-at-a-time';
import { intlTag } from '@/locale-resolve';

// A share card is captured as an IMAGE, so a fixed size is correct — it should
// not reflow with orientation. Clamped so a tablet (or a landscape launch)
// doesn't render an enormous card: every type size derives from CARD_W via F.
const W = Math.min(Dimensions.get('window').width, 420);
const CARD_W = W - 32;
const CARD_H = Math.round(CARD_W * 0.62);
const BRAND_H = 34;
/**
 * THE PICTURE IS 1080 WIDE. THE PREVIEW IS NOT. That distinction is the whole
 * of this block, and getting it wrong shipped a blurry export.
 *
 * `captureRef` snapshots `view.bounds.size` at the device scale — the view's
 * OWN layout size, not the screen's. The preview was 268pt to fit above a
 * share button, so on a 3x phone the exported story came out 804x1428 and
 * Instagram stretched it to 1080 wide.
 *
 * So the card is LAID OUT at export size and only DISPLAYED small: the parent
 * scales it down for the preview, and the captured view keeps its full
 * 1080-pixel bounds. `useRenderInContext` on the capture is what makes that
 * safe — it renders the layer tree at those bounds rather than reading back
 * what the screen happens to show, so the transform on the parent and the
 * clipping around it do not reach the file.
 */
const STORY_PX = 1080;
const EXPORT_W = Math.round(STORY_PX / PixelRatio.get());
/**
 * TWO TALL SHAPES, AND THE SECOND ONE EXISTS BECAUSE OF WHERE THE NAME SITS.
 *
 * Reddit's app clamps a tall image to about 4:5 and crops the BOTTOM, so a
 * 9:16 post that reached three thousand people carried the film, the date,
 * the stars, and not one pixel of the app's name. 4:5 is the tallest a
 * picture can be and still be displayed in full by Reddit, Twitter and the
 * Instagram FEED, so Post is the shape that survives everywhere and is the
 * default. Story stays 9:16 because Instagram Stories and TikTok want exactly
 * that.
 *
 * One layout ("Floor", the Dec 2026 design), two heights. The poster is drawn
 * 2:3 at the full width from the top edge, and the words stand on a black
 * floor anchored to the bottom — so Post loses the poster's lowest quarter
 * under the floor and Story its last sixth, and neither ever crops a side.
 */
const STORY_H = Math.round((EXPORT_W * 16) / 9);
const POST_H = Math.round((EXPORT_W * 5) / 4);
/**
 * The preview fits the WIDTH and the HEIGHT. It used to answer only the
 * width, so on a short screen a 9:16 box ran past the share button and out of
 * the view — "sometimes it is too big" is a layout that never measured the
 * one axis 9:16 actually stresses.
 */
const SCREEN_H = Dimensions.get('window').height;
// Width from useScreenWidth, not the window: on a closed iPhone Duo the side
// strip takes a column the screen is padded clear of.
// The preview is measured for the TALLEST shape, so switching shapes never
// moves the share button.
function usePreview() {
  const w = Math.round(Math.min(Math.min(useScreenWidth(), 420) - 120, 268, ((SCREEN_H - 300) * 9) / 16));
  return { w, scale: w / EXPORT_W, storyH: Math.round((w * 16) / 9), postH: Math.round((w * 5) / 4) };
}
/**
 * THE DESIGN IS IN IMAGE PIXELS, so the code is too. Every number in the
 * Floor styles below is the design's own px value on a 1080-wide image, and
 * `px()` turns it into points on this device — so the export is the design at
 * 1:1 on any density, and the numbers can be checked against it by eye.
 */
const px = (n: number) => Math.round(((n * EXPORT_W) / STORY_PX) * 4) / 4;
/** Green CONFIRMS — the share picture has no theme, so not `colors.green`'s
 *  light-mode variant either; the design's own value. */
const GREEN = '#78BE3D';
/**
 * SCRIPTS WITH TALL MARKS get more line height and no tracking. Arabic's
 * shadda and tanween, Devanagari's matras, Thai's stacked tone marks and
 * Vietnamese's double diacritics all sit above (or below) a Latin line box,
 * and a title set at 1.06 cut them off. The fix is room, never stripping the
 * marks.
 */
const TALL_SCRIPTS = new Set(['ar', 'he', 'hi', 'th', 'vi']);
/** The title steps down a size as it grows, so a long one wraps into lines
 *  that still read rather than being cut. Character counts, because the
 *  design's sizes were chosen by length (a 57-character title is the 50px
 *  case). */
/** The seal's ring is drawn in a 128-unit box scaled to the 132px seal. */
const SEAL_K = 132 / 128;
const titlePx = (name: string) => (name.length <= 22 ? 72 : name.length <= 38 ? 60 : 50);
// scale type against a 358pt reference card so proportions hold on any phone
const F = CARD_W / 358;
const fs = (n: number) => Math.round(n * F * 2) / 2;

const pad = (n: number) => String(n).padStart(2, '0');

export default function ShareCardScreen() {
  const preview = usePreview();
  // The card is export-sized (CARD_W, fixed at import); on a screen narrower than
  // it was measured for (closed iPhone Duo: side strip) it is scaled to fit on
  // screen only — the capture is on the inner card and never sees the scale.
  const fit = Math.min(1, (useScreenWidth() - 32) / CARD_W);
  const { type, id, season, episode, name, poster: posterHint } = useLocalSearchParams<{
    type?: string;
    id?: string;
    season?: string;
    episode?: string;
    name?: string;
    /** For a film that is not in the library — see `inLibrary` below. Without
     *  it the card has no artwork at all, because every other field it draws
     *  comes from the row. */
    poster?: string;
  }>();
  const cardRef = useRef<ViewInstance>(null);

  const isMovie = type === 'movie';
  const isEpisode = type === 'episode';
  const tvdbId = Number(id) || 0;
  const s = Number(season) || 0;
  const e = Number(episode) || 0;

  // movies are keyed by name; shows/episodes by tvdbId
  const movie = isMovie && name ? getMovie(decodeURIComponent(name)) : null;
  const brief = !isMovie ? getShowBrief(tvdbId) : null;
  const meta = !isMovie ? showMeta(tvdbId) : undefined;
  const em = isEpisode ? episodeMeta(tvdbId, s, e) : undefined;

  // `title` not `name`: a card somebody posts is the LEAST forgiving place to
  // print a title the reader cannot read, and `getMovie` has already chosen.
  const displayName = isMovie
    ? (movie?.title ?? (name ? decodeURIComponent(name) : null) ?? t('shareCard.untitled'))
    : (brief?.name ?? meta?.name ?? t('shareCard.untitled'));
  const poster = isMovie
    ? (movie?.poster ?? (posterHint ? decodeURIComponent(posterHint) : null))
    : (brief?.poster ?? meta?.poster ?? null);

  // Films and episodes are both out of ten since 2.0.0 (half stars), so one
  // row draws either.
  const stars = isMovie ? (movie?.stars ?? 0) : isEpisode ? (getEpisodeVote(tvdbId, s, e).stars ?? 0) : 0;
  const canRate = isMovie || isEpisode;

  /**
   * THERE IS A THIRD ANSWER, AND IT IS NO BADGE AT ALL.
   *
   * This read `watchedAt ? WATCHED : WATCHLIST`, which has no way to say "not
   * mine". A film that is in neither list -- one being previewed from search,
   * or shared to a friend because they should see it -- fell into the else
   * and the card announced it was on a watchlist it was not on. The card's
   * whole value is that it is a true sentence about a person; a false one is
   * worse than a plain poster.
   *
   * `null` is that third answer. The badge row is not drawn, and the card
   * becomes what it honestly is: this film, and who is showing it to you.
   */
  const trackedLabel = isMovie
    ? movie?.watchedAt
      ? t('shareCard.watched')
      : movie
        ? t('shareCard.watchlist')
        : null
    : isEpisode
      ? t('shareCard.watched')
      : t('shareCard.tracked');

  /**
   * WHEN, and it is the line that makes the picture yours.
   *
   * Without it the story is a poster with a title on it, which anybody could
   * have posted about any film at any time. "Watched 21 August 2026" is a
   * sentence about a person — and it is the part a friend replies to.
   *
   * Only for a film actually watched: a watchlist entry has no date, and
   * inventing one would be the card claiming something untrue.
   */
  const watchedOn =
    isMovie && movie?.watchedAt
      ? new Date(movie.watchedAt).toLocaleDateString(intlTag(currentLocale()), {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : null;

  /**
   * THE YEAR NEEDS COMPANY, or it reads as a second date.
   *
   * The badge above now says "WATCHED · 21 AUGUST 2026", and a bare "2026"
   * under it is two years on a card with nothing saying which is which — is
   * that when it came out, or when I saw it? Beside a runtime it is plainly
   * the film's own line: "2026 · 1h 11m" is a sentence about the film, not
   * about the viewer.
   *
   * The runtime is what the LIBRARY holds rather than what a fetch returns, so
   * it is whatever the card already knows and never a request this screen has
   * to wait for. Absent for a film that has never had one, and then the year
   * stands alone as it did.
   *
   * TWO UNITS, and mixing them shipped "2023 · 120h 0m" onto a card somebody
   * was about to post. `movies.runtime` is SECONDS (see `db.ts`) and
   * `runtimeLabel` takes MINUTES. The bundled metadata is the second half of
   * the same bug: TV Time's export leaves the column empty for a lot of films,
   * which is why the line was missing altogether for some of them — and that
   * metadata is already in minutes, so it goes in unconverted.
   *
   * No ~100-minute guess like `stats-calc`'s `filmMinutes`. A total can
   * average over an assumption; a card naming one film cannot.
   */
  const runtimeMins =
    movie?.runtime != null && movie.runtime > 0
      ? Math.round(movie.runtime / 60)
      : (movieMeta(movie?.tmdbId ?? null)?.runtime ?? null);

  const subtitle = isMovie
    ? [movie?.year ?? null, runtimeLabel(runtimeMins) || null].filter(Boolean).join(' · ')
    : isEpisode
      ? `S${pad(s)} | E${pad(e)}`
      : [meta?.totalSeasons ? t('show.seasonsCount', { count: meta.totalSeasons }) : null, meta?.network]
          .filter(Boolean)
          .join(' · ');

  /*
   * THE POST AND STORY (Floor) — what they say, decided once.
   *
   * Same status decision as the Card above (`trackedLabel`), in the design's
   * sentence-case words rather than the Card's shouted badge. One addition:
   * a REWATCH. "Watched again" plus a yellow seal with the count — the number
   * needs no translation, which is why the design chose a seal over "3rd
   * time" (ordinals differ in every one of thirty languages).
   *
   * THE SEAL COUNTS VIEWINGS, NOT REWATCHES: "×3" is "watched 3 times" in the
   * design's own label, so a film rewatched twice shows ×3. Films keep
   * `rewatchCount` beyond the first watch; episodes keep one `rewatch = 1`
   * row per extra viewing. Either way the seal is 1 + that, and only drawn
   * when it is at least 2.
   */
  const lang = currentLocale();
  const epWatch = isEpisode ? getSeasonEpisodes(tvdbId, s).find((w) => w.episode === e) : undefined;
  const timesWatched = isMovie
    ? movie?.watchedAt
      ? 1 + (movie.rewatchCount ?? 0)
      : 0
    : epWatch
      ? 1 + (epWatch.rewatches ?? 0)
      : 0;
  const again = timesWatched > 1;
  // The date beside "Watched again" is the LATEST viewing — that is the one
  // being announced. An imported rewatch has no `lastRewatchAt`; then the
  // only date there is, rather than none.
  const lastWatch = isMovie
    ? again
      ? (movie?.lastRewatchAt ?? movie?.watchedAt ?? null)
      : (movie?.watchedAt ?? null)
    : epWatch
      ? again
        ? (getRewatchDates(tvdbId, s, e).at(-1) ?? epWatch.watchedAt)
        : epWatch.watchedAt
      : null;
  const floorWhen = lastWatch
    ? new Date(lastWatch).toLocaleDateString(intlTag(lang), { day: 'numeric', month: 'short', year: 'numeric' })
    : null;
  const floorStatus: { kind: 'watched' | 'list' | 'show'; label: string } | null = !trackedLabel
    ? null
    : isMovie && !movie?.watchedAt
      ? { kind: 'list', label: t('shareCard.statusWatchlist') }
      : !isMovie && !isEpisode
        ? { kind: 'show', label: t('shareCard.statusTracked') }
        : { kind: 'watched', label: t(again ? 'shareCard.statusWatchedAgain' : 'shareCard.statusWatched') };
  // The year, and only the year: the design's line under the title. An
  // episode puts "S2 · E5 · its name" in that place instead; a show keeps its
  // seasons and network.
  const floorMeta = isMovie
    ? (movie?.year ?? null)
    : isEpisode
      ? [`S${s}`, `E${e}`, em?.title].filter(Boolean).join(' · ')
      : subtitle || null;
  const tall = TALL_SCRIPTS.has(lang);
  const tPx = titlePx(displayName);

  const share = async () => {
    try {
      // lazy-load: needs the native module from the latest build
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
      // `useRenderInContext` draws the LAYER TREE at the view's own bounds
      // instead of reading back the screen, which is what lets the card be
      // laid out at 1080 and shown at a third of that. Without it the capture
      // follows what is visible and the scale-down lands in the file.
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
      // THE SIZE IS STATED, NOT MEASURED, for Post and Story. iOS sizes the
      // file from `view.bounds`, and in Arabic the card's bounds came out a
      // fraction of a point over 450, which the renderer rounds UP: a
      // 1080x1351 file with a white hairline along its foot. iOS takes the
      // size in points, Android in pixels.
      const exact =
        shape === 'card'
          ? {}
          : Platform.OS === 'ios'
            ? { width: EXPORT_W, height: shape === 'story' ? STORY_H : POST_H }
            : { width: STORY_PX, height: Math.round((STORY_PX * (shape === 'story' ? 16 : 5)) / (shape === 'story' ? 9 : 4)) };
      const uri = await captureRef(cardRef, { format: 'jpg', quality: 0.92, useRenderInContext: true, ...exact });
      // share the FILE via expo-sharing so it lands as an image on both platforms
      // (RN's Share only attaches `url` on iOS)
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Sharing = require('expo-sharing') as typeof import('expo-sharing');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/jpeg',
          UTI: 'public.jpeg',
          dialogTitle: t('shareCard.dialogTitle', { name: displayName }),
        });
        return;
      }
      await Share.share({ url: uri, message: withLink(t('shareCard.shareMessage', { name: displayName })) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('native module') || msg.includes('RNViewShot')) {
        Alert.alert(t('shareCard.buildNeededTitle'), t('shareCard.buildNeededBody'));
      } else {
        Alert.alert(t('shareCard.shareFailedTitle'), msg);
      }
    }
  };

  /** Which shape to capture. Three shapes but two LAYOUTS — Post and Story
   *  differ only in height — and one ref: whichever is on screen is what
   *  `captureRef` takes, so the share button needs to know nothing.
   *
   *  Post is the default because it is the only one of the three that no
   *  platform crops. See the note by `POST_H`. */
  const [shape, setShape] = useState<'card' | 'post' | 'story'>('post');

  const shareTitle = isMovie ? t('shareCard.shareMovieTitle') : isEpisode ? t('shareCard.shareEpisodeTitle') : t('shareCard.shareShowTitle');

  return (
    <Screen>
      <NavHeader title={shareTitle} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
        <View style={styles.shapes}>
          {(['card', 'post', 'story'] as const).map((k) => (
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: shape === k }}
              key={k}
              style={[styles.shapeTab, shape === k && styles.shapeTabOn]}
              onPress={() => {
                tapSelection();
                setShape(k);
              }}>
              <Ionicons
                name={
                  k === 'card' ? 'tablet-landscape-outline' : k === 'post' ? 'square-outline' : 'phone-portrait-outline'
                }
                size={15}
                color={shape === k ? colors.onBrand : colors.dim}
              />
              <Text style={[styles.shapeText, shape === k && { color: colors.onBrand }]}>
                {t(k === 'card' ? 'shareCard.shapeCard' : k === 'post' ? 'shareCard.shapePost' : 'shareCard.shapeStory')}
              </Text>
            </Pressable>
          ))}
        </View>

        {shape !== 'card' ? (
          // The box is preview-sized; the card inside it is export-sized and
          // scaled to fit. `cardRef` is on the card, so the capture never sees
          // the scale.
          <View style={[styles.storyBox, { width: preview.w, height: shape === 'story' ? preview.storyH : preview.postH }]}>
            <View style={[styles.storyScale, { transform: [{ scale: preview.scale }] }]}>
          <View
            ref={cardRef}
            collapsable={false}
            style={[styles.story, { height: shape === 'story' ? STORY_H : POST_H }]}>
            {/* The poster at 2:3, full width, from the top edge. The floor
                below covers its foot; the sides are never cropped. */}
            <View style={styles.floorPoster}>
              {poster ? (
                <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
              ) : (
                <View style={[StyleSheet.absoluteFill, styles.posterFallback]}>
                  <Text style={{ color: colors.brand, fontSize: px(200), fontWeight: '900' }}>
                    {displayName[0]?.toUpperCase()}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.floorBottom}>
              {/*
                EVERY WORD STANDS ON SOLID BLACK, under the art rather than
                over it, so it reads on any poster and can never land on the
                film's own lettering. The short fade above only stops the
                floor's edge slicing through that lettering.

                The fade reaches opaque black at 90% and OVERLAPS the floor by
                a couple of points. Two adjacent views meet on a fraction of a
                point and rounding can leave a hairline of poster between them
                (it did, on the old scrim); an overlap of black on black has
                no seam to show.
              */}
              <LinearGradient
                colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.86)', '#000000']}
                locations={[0, 0.3, 0.62, 0.9]}
                style={styles.floorFade}
                pointerEvents="none"
              />
              <View style={[styles.floor, shape === 'story' && styles.floorStory]}>
                {!!floorStatus && (
                  <View
                    style={[styles.floorStatus, tall && styles.floorTallRow, again && styles.floorStatusSeal]}>
                    {floorStatus.kind === 'watched' ? (
                      <View style={[styles.floorIcon, { backgroundColor: GREEN }]}>
                        <Ionicons name="checkmark-sharp" size={px(30)} color="#000" />
                      </View>
                    ) : floorStatus.kind === 'show' ? (
                      // Still happening, so it takes the yellow that marks
                      // actions; green is kept for what is finished.
                      <View style={[styles.floorIcon, { backgroundColor: colors.brand }]}>
                        <Ionicons name="play" size={px(20)} color={colors.onBrand} style={{ marginStart: px(3) }} />
                      </View>
                    ) : (
                      <View style={[styles.floorIcon, styles.floorIconList]}>
                        <Ionicons name="add" size={px(30)} color="#FFF" />
                      </View>
                    )}
                    <Text style={styles.floorStatusText} numberOfLines={2}>
                      <Text
                        style={{
                          color:
                            floorStatus.kind === 'watched' ? GREEN : floorStatus.kind === 'show' ? colors.brand : '#FFF',
                        }}>
                        {floorStatus.label}
                      </Text>
                      {/* THE DATE BELONGS TO THE STATUS, not under the year:
                          on its own line it read as a second bare date beside
                          the release year. Attached to "Watched" it is one
                          fact. A watchlist entry has no date, and inventing
                          one would be the picture claiming something untrue. */}
                      {floorStatus.kind === 'watched' && !!floorWhen && (
                        <Text style={styles.floorWhen}>{` · ${floorWhen}`}</Text>
                      )}
                    </Text>
                  </View>
                )}
                <Text
                  style={[
                    styles.floorTitle,
                    {
                      fontSize: px(tPx),
                      lineHeight: px(tPx * (tall ? 1.38 : 1.06)),
                      letterSpacing: tall ? 0 : ls(px(tPx * -0.025)),
                    },
                    tall && { marginTop: px(4) },
                  ]}
                  numberOfLines={3}>
                  {displayName}
                </Text>
                <View style={[styles.floorMeta, tall && styles.floorTallRow]}>
                  {!!floorMeta && <Text style={styles.floorMetaText}>{floorMeta}</Text>}
                  {/* An episode's line is long, so the rating starts a row of its own. */}
                  {isEpisode && stars > 0 && <View style={styles.floorBreak} />}
                  {canRate && stars > 0 && (
                    /* WHOSE STARS THEY ARE, which bare stars do not say: beside
                       a title on a picture going to strangers, five stars read
                       as a score somebody else gave it. "My rating", not the
                       Card's "I rated:" — the design names no colon-label.
                       THE EMPTY STARS ARE THE DENOMINATOR: four filled beside
                       one dark reads as four out of five. No rating draws no
                       stars at all — the row closes on the year and the logo,
                       so nothing looks missing. */
                    <View style={styles.floorRate}>
                      <Text style={styles.floorMetaText}>{t('shareCard.myRating')}</Text>
                      {/* StarRow draws a glyph at 0.82 of its box: a 46 box holds the design's 38px star, and -3 brings the pitch back to its 38 + 5. */}
                      <StarRow ten={stars} size={px(46)} lineHeight={px(44)} gap={px(-3)} on={colors.brand} off="#3A3A3E" />
                    </View>
                  )}
                  {/* Logo and address, always left to right — it is a URL —
                      and pushed to the END of the row, which mirrors in
                      Arabic. The share sheet carries only this picture, so a
                      link not drawn here never arrives. */}
                  <View style={styles.floorBrand}>
                    {/* mark.png is the logo centred in a square; `cover` on a
                        64x34 box crops it to the glyph's own 56x34. */}
                    <Image source={require('@/assets/images/mark.png')} style={styles.floorLogo} contentFit="cover" />
                    <Text style={styles.floorBrandText}>{SITE_HOST}</Text>
                  </View>
                </View>
                {again && (
                  /* THE SEAL — the one loud thing on the image, on the floor's
                     top edge at the end side. The count is viewings ("×3" =
                     watched three times). The ring is the design's SVG redrawn
                     in views (no SVG library here): a circle, a gap cut at the
                     top by a patch of the seal's own colour, and a triangle at
                     the gap's left end pointing on, clockwise. */
                  <View style={styles.seal}>
                    <View style={styles.sealRing} />
                    <View style={styles.sealGapTurn}>
                      <View style={styles.sealGap} />
                    </View>
                    <View style={styles.sealArrow} />
                    <Text style={styles.sealText}>{`×${timesWatched}`}</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
            </View>
          </View>
        ) : (
        <View style={[styles.cardFrame, fit < 1 && { transform: [{ scale: fit }] }]}>
        <View ref={cardRef} collapsable={false} style={styles.card}>
          {/* poster left */}
          <View style={styles.left}>
            {poster ? (
              <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
            ) : (
              <View style={[StyleSheet.absoluteFill, styles.posterFallback]}>
                <Text style={{ color: colors.brand, fontSize: fs(30), fontWeight: '900' }}>
                  {displayName[0]?.toUpperCase()}
                </Text>
              </View>
            )}
          </View>

          {/* yellow panel right */}
          <View style={styles.right}>
            {/*
              THE DATE GETS ITS OWN LINE HERE, and on the story it does not.

              On the story the words run the full width of the picture, so
              "WATCHED · 21 AUGUST 2026" is one line and reads as one fact.
              This panel is under two thirds of a card that is itself narrower
              than the screen, and the same string wrapped mid-badge — a bold
              uppercase shout broken across two lines, with the second line
              orphaning a year. "MINHA NOTA" is not the long label in this app;
              a date is.

              So the badge keeps the single word it can always hold, and the
              date sits under it quieter and smaller. Same two facts, ranked
              rather than run together, which is what the narrower column was
              asking for.
            */}
            {!!trackedLabel && (
              <View style={styles.trackedRow}>
                <Ionicons name="checkmark-circle" size={fs(14)} color="#141414" />
                <Text style={styles.tracked} numberOfLines={1}>
                  {trackedLabel}
                </Text>
              </View>
            )}
            {!!watchedOn && <Text style={styles.trackedOn}>{watchedOn}</Text>}

            <Text style={styles.name} numberOfLines={2}>
              {displayName}
            </Text>
            {!!subtitle && <Text style={styles.sub}>{subtitle}</Text>}

            {/*
              PINNED TO THE FLOOR, and that is the actual repair.

              The panel was a plain stack inside a card of FIXED height with
              `overflow: hidden`, so every line above the stars pushed them
              down and the card simply cut off whatever no longer fitted —
              which is how a two-line badge silently sliced the bottom off
              somebody's rating. `marginTop: 'auto'` takes the block out of
              that race: the title may run to two lines, the date may be long,
              and the rating still sits exactly above the brand bar. Nothing
              downstream of the title can be clipped by something upstream of
              it growing.
            */}
            <View style={styles.foot}>
              <View style={styles.dash} />
              {canRate && stars > 0 ? (
                // One row, not a label with a block of stars beneath it: the
                // label is three short words and the stars are five glyphs,
                // and stacking them spent two lines saying one thing.
                <View style={styles.rateRow}>
                  <Text style={styles.voted}>{t('shareCard.iRated')}</Text>
                  <StarRow
                    ten={stars}
                    size={styles.stars.fontSize}
                    lineHeight={styles.stars.lineHeight}
                    on="#141414"
                    off="rgba(20,20,20,0.22)"
                  />
                </View>
              ) : isEpisode && em?.title ? (
                <Text style={styles.epTitle} numberOfLines={2}>
                  {em.title}
                </Text>
              ) : !isMovie && !isEpisode && meta?.status ? (
                <Text style={styles.voted}>{meta.inProduction ? t('shareCard.watching') : statusText(meta.status)}</Text>
              ) : null}
            </View>
          </View>

          {/* bottom brand bar */}
          <View style={styles.brandBar}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              {/* The real mark. This was a brand-coloured square with the
                  letter O in it, which is not the logo — and this bar is the
                  one part of the app that ends up on other people's timelines,
                  so it is the worst place to wear something else. */}
              <Image
                source={require('@/assets/images/mark.png')}
                style={styles.otBadge}
                contentFit="contain"
              />
              {/* The address under the name (2.0.3): the share sheet carries
                  only this picture, so a link not drawn here never arrives. */}
              <View>
                <Text style={styles.brandText}>OPENTV</Text>
                <Text style={styles.brandUrl}>{SITE_HOST}</Text>
              </View>
            </View>
            <Text style={styles.brandCta} numberOfLines={2}>{t('shareCard.openSourceTagline')}</Text>
          </View>
        </View>
        </View>
        )}

        <Pressable accessibilityRole="button" style={styles.shareBtn} onPress={() => void oneAtATime('share', share)}>
          <Ionicons name="share-outline" size={18} color={colors.onBrand} />
          <Text style={styles.shareText}>{t('shareCard.share')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

/*
 * THE SHARE CARD IS A PICTURE, AND A PICTURE DOES NOT HAVE A THEME.
 *
 * It paints with `brand`/`onBrand` rather than `yellow`/`onYellow` because the
 * light theme turns the accent to ink so that filled CONTROLS go black-on-white
 * — and this is neither a control nor a screen. It is an image somebody posts,
 * seen by people who have never opened this app and have no idea what a theme
 * setting is. Two users sharing the same profile must produce the same card.
 *
 * It rendered as a black panel with dark text on it: the surface followed the
 * theme, the ink on top did not, and the whole card became unreadable the
 * moment the light theme was switched on.
 */
const styles = StyleSheet.create({
  /*
   * NO ROUNDED CORNERS ON THE THING THAT GETS CAPTURED.
   *
   * A rounded corner on an exported image is not a rounded corner, it is four
   * filled triangles. The card is what `captureRef` photographs, so the radius
   * was baked into the file -- and a JPEG has no transparency, so each corner
   * came out as a solid block of the backdrop colour. On a dark timeline that
   * reads as a faint frame around the picture; dropped on a light Instagram
   * story it is four black wedges.
   *
   * The rounding belongs to the PREVIEW, which is a thing on a screen with a
   * background behind it, and that is where it now lives: the frame below
   * clips the card on this screen and the exported rectangle is full-bleed,
   * which is what every app that displays it wants -- they all apply their own
   * rounding anyway.
   */
  cardFrame: { borderRadius: 10, overflow: 'hidden' },
  card: {
    width: CARD_W,
    height: CARD_H,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: colors.brand,
  },
  // STOPS WHERE THE BRAND BAR STARTS. The bar is an absolute overlay across
  // the full width, so a full-height poster column had its bottom 34pt covered
  // — which on a poster with its title at the foot reads as the artwork being
  // sliced off rather than as a footer sitting on top of it.
  left: { width: '37%', height: CARD_H - BRAND_H, backgroundColor: '#1C1C1E' },
  posterFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#26262A' },
  // paddingBottom clears the brand bar with room to spare -- the bar is an
  // absolute overlay, so anything the panel lays out under it is hidden by it
  // rather than pushing it down.
  right: { flex: 1, backgroundColor: colors.brand, paddingHorizontal: 18, paddingTop: 15, paddingBottom: BRAND_H + 11 },
  trackedRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tracked: { color: '#141414', fontSize: fs(12), fontWeight: '900', letterSpacing: ls(0.6) },
  trackedOn: { color: '#3A3A1E', fontSize: fs(11.5), fontWeight: '700', marginTop: fs(2), opacity: 0.85 },
  name: { color: '#141414', fontSize: fs(20), fontWeight: '900', marginTop: fs(8), lineHeight: fs(23) },
  sub: { color: '#3A3A1E', fontSize: fs(12.5), fontWeight: '600', marginTop: fs(3) },
  foot: { marginTop: 'auto', paddingTop: fs(10) },
  dash: { width: fs(30), height: fs(4), backgroundColor: '#141414', marginBottom: fs(9) },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: fs(7) },
  voted: { color: '#141414', fontSize: fs(12), fontWeight: '900', letterSpacing: ls(0.5) },
  // an explicit lineHeight: a bare fontSize leaves the glyph's descent to the
  // platform, and the row it produced was taller on iOS than the stars drawn
  // in it -- which is the other half of why they sat under the brand bar.
  stars: { fontSize: fs(17), lineHeight: fs(20) },
  epTitle: { color: '#3A3A1E', fontSize: fs(12.5), fontWeight: '600' },
  brandBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: BRAND_H,
    backgroundColor: '#0D0D0F',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  otBadge: { width: 22, height: 22 },
  brandText: { color: '#FFF', fontSize: fs(11.5), lineHeight: fs(13.5), fontWeight: '800', letterSpacing: ls(0.8) },
  brandUrl: { color: '#8A8A92', fontSize: fs(9), lineHeight: fs(11), fontWeight: '700' },
  brandCta: { color: '#C9C9CF', fontSize: fs(9.5), flexShrink: 1, marginStart: 12 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingVertical: 14,
    paddingHorizontal: 44,
  },
  shareText: { color: colors.onBrand, fontSize: 13.5, fontWeight: '800', letterSpacing: ls(1) },

  // ── the shape toggle ──────────────────────────────────────────────────
  shapes: {
    flexDirection: 'row',
    gap: 6,
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  shapeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  shapeTabOn: { backgroundColor: colors.brand },
  shapeText: { color: colors.dim, fontSize: 13, fontWeight: '700' },

  // ── the story ─────────────────────────────────────────────────────────
  // The visible slot: preview-sized, and it clips the oversized card in it.
  // Height comes from the shape — see the tall branch above.
  storyBox: { borderRadius: 12, overflow: 'hidden' },
  // The START corner, which in Arabic is the right: an RTL layout puts the
  // export-sized card against the box's right edge, and shrinking it towards
  // the left pulled it out of the box, so the preview was cut in half (11 Nov).
  storyScale: { transformOrigin: I18nManager.isRTL ? 'top right' : 'top left' },
  story: {
    // Export size, not preview size. This is the rectangle that becomes the
    // JPEG; `storyScale` is the only thing that makes it look small.
    width: EXPORT_W,
    // Square. `storyBox` is what rounds the preview -- see `cardFrame`.
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  // ── Floor: every value is the design's px on a 1080-wide image ─────────
  floorPoster: { position: 'absolute', top: 0, left: 0, width: EXPORT_W, height: px(1620), overflow: 'hidden' },
  floorBottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  floorFade: { height: px(180), marginBottom: -2 },
  floor: { backgroundColor: '#000', paddingTop: px(16), paddingHorizontal: px(56), paddingBottom: px(52) },
  /** INSTAGRAM'S BOTTOM BAR covers the lowest 340px of a Story, so the block
   *  ends 20px above it and that strip is left empty black. */
  floorStory: { paddingBottom: px(364) },
  floorStatus: { flexDirection: 'row', alignItems: 'center', gap: px(14), minHeight: px(44) },
  // Clear of the seal, which overlaps the end of this row.
  floorStatusSeal: { paddingEnd: px(160) },
  floorTallRow: { minHeight: px(56) },
  floorIcon: { width: px(40), height: px(40), borderRadius: px(20), alignItems: 'center', justifyContent: 'center' },
  floorIconList: { borderWidth: px(4), borderColor: '#FFF' },
  floorStatusText: { flexShrink: 1, fontSize: px(34), fontWeight: '800', letterSpacing: ls(px(-0.34)) },
  floorWhen: { color: '#FFF', fontWeight: '600' },
  floorTitle: { color: '#FFF', fontWeight: '900', marginTop: px(12) },
  floorMeta: {
    marginTop: px(14),
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: px(24),
    rowGap: px(8),
    minHeight: px(44),
  },
  floorMetaText: { color: '#A7A7AE', fontSize: px(32), fontWeight: '600' },
  floorBreak: { flexBasis: '100%', height: 0 },
  floorRate: { flexDirection: 'row', alignItems: 'center', gap: px(14) },
  floorBrand: { marginStart: 'auto', flexDirection: 'row', alignItems: 'center', gap: px(12), direction: 'ltr' },
  floorLogo: { width: px(64), height: px(34), marginHorizontal: px(-4) },
  floorBrandText: { color: '#A7A7AE', fontSize: px(28), fontWeight: '600' },
  seal: {
    position: 'absolute',
    end: px(56),
    top: px(-70),
    width: px(132),
    height: px(132),
    borderRadius: px(66),
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: px(6) },
    shadowOpacity: 0.55,
    shadowRadius: 0,
  },
  // The design's ring, in its own 128-unit viewBox drawn into the 132px seal:
  // r 47, stroke 6, the gap 46 units of arc centred 7.5° left of the top.
  sealRing: {
    position: 'absolute',
    left: px(66 - SEAL_K * 50),
    top: px(66 - SEAL_K * 50),
    width: px(SEAL_K * 100),
    height: px(SEAL_K * 100),
    borderRadius: px(SEAL_K * 50),
    borderWidth: px(SEAL_K * 6),
    borderColor: colors.onBrand,
  },
  sealGapTurn: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ rotate: '-7.5deg' }] },
  sealGap: {
    position: 'absolute',
    left: px(66 - SEAL_K * 22),
    top: px(66 - SEAL_K * 53),
    width: px(SEAL_K * 44),
    height: px(SEAL_K * 14),
    backgroundColor: colors.brand,
  },
  // A triangle (the border trick): base 18 units on the ring's end, 14 deep,
  // turned to the arc's direction of travel there.
  sealArrow: {
    position: 'absolute',
    left: px(SEAL_K * 36.9),
    top: px(SEAL_K * (25.6 - 9.05)),
    width: 0,
    height: 0,
    borderTopWidth: px(SEAL_K * 9.05),
    borderBottomWidth: px(SEAL_K * 9.05),
    borderLeftWidth: px(SEAL_K * 14),
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: colors.onBrand,
    transformOrigin: 'left center',
    transform: [{ rotate: '-35.4deg' }],
  },
  sealText: { color: colors.onBrand, fontSize: px(44), fontWeight: '900', letterSpacing: px(-0.88), direction: 'ltr' },
});
