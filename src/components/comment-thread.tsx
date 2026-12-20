/**
 * A community thread: the comments on one episode, one show, or one film.
 *
 * READING NEEDS NO ACCOUNT. `GET /v1/comments` is open, and that is the point
 * — somebody who has not joined can still see what everyone thought of last
 * night's episode. What they do not get is the composer, which is replaced by
 * a row that opens the join screen. Nothing else is hidden, nothing is blurred
 * to sell an account.
 *
 * MODERATION IS NOT A LATER PHASE. Every row carries a `⋯` that opens Report
 * and Block — two taps from the comment to the control, which is what App
 * Store guideline 1.2 asks for on any app carrying user-generated content.
 * Your own comment offers Delete instead, and never offers you the chance to
 * report or block yourself.
 *
 * TEXT ONLY. There is no attach button, no picker, no image field. Accepting
 * pictures from the public is a different product with a legal obligation
 * attached to it, and shipping the button before the scanning is how that goes
 * wrong.
 *
 * `FlatList`, never `ScrollView` + `.map()` — the P2 bug in INSTRUCTIONS.md is
 * literally about this screen. Replies are flattened into the same list rather
 * than nested in a second one, so there is exactly one virtualised list here.
 */
import type { BoardTarget, SharedComment } from '@/commsuni';
import { BoardBanner, BoardMore, ConsentSheet, SharedRow, useBoard, useReport } from '@/components/commsuni-board';
import { StripClose } from '@/components/strip-close';
import { CommsuniNotice, markCommsuniNoticeSeen } from '@/components/commsuni-notice';
import { decision as commsuniDecision, share as shareToCommsuni, sharingOn } from '@/commsuni';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/components/text';

import { ApiError } from '@/api';
import type { Comment, CommentRevision, ThreadTarget } from '@/community-comments';
import { targetLabel } from '@/community-target';
import { cachedTranslation, forgetTranslations, translateComment } from '@/community-translate';
import {
  avatarUri,
  commentImageUri,
  blockProfile,
  deleteComment,
  editComment,
  fetchRevisions,
  fetchReplies,
  fetchThread,
  likeComment,
  postComment,
  reportComment,
  unlikeComment,
} from '@/community-comments';
import { getHandle, getProfileId, useJoined } from '@/community-session';
import { useCommentAttachment } from '@/components/comment-attachment';
import { isPlus, usePaywallOverModal } from '@/plus';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { editActions } from '@/components/comment-moderation';
import { CONTENT_MAX_WIDTH } from '@/components/ui';
import { tapLight, tapSelection } from '@/haptics';
import { currentLocale, t } from '@/i18n';
import { formatCount, formatPagedCount, intlTag } from '@/locale-resolve';
import {
  COMMENT_BODY_MAX,
  REPORT_REASONS,
  type ReportReason,
  canReplyTo,
  commentBodyError,
  commentErrorKey,
  relativeTime,
  reportReasonKey,
  spoilerHidden,
  isOrphanedReply,
  localPictureIndex,
  pictureKeyOf,
  type LocalCommentPicture,
  archivedCommentKey,
} from '@/pure';
import { addOwnComment, editOwnCommentText, getComments, tombstoneArchivedComment } from '@/db';
import { documentFileUri } from '@/library';
import { colors, radius, space, ls } from '@/theme';

/**
 * One rendered line. Replies are flattened INTO the top-level list with a
 * depth flag rather than nested in their own `FlatList`: a virtualised list
 * inside a virtualised list is the warning React Native prints and the
 * scrolling bug it warns about.
 */
/** A comment and how deep it sits. Exported with `CommentRow`, which takes it. */
export type Row = { comment: Comment; depth: 0 | 1 };

/**
 * ANDROID KEYBOARD GAP (21 Oct): with the keyboard up a composer's toolbar sits
 * on the keyboard, not the gesture bar, so its bottom inset was a gap above it.
 * Always false on iOS, whose composers were calibrated with the inset.
 */
export function useAndroidKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setUp(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

/** One line of the merged thread: one of ours, or one from CommsUni. */
type Item = { kind: 'own'; row: Row } | { kind: 'shared'; c: SharedComment };

/** A pending optimistic row. Prefixed so it can never collide with a server id. */
const TEMP_PREFIX = 'tmp_';
let tempSeq = 0;

function isTemp(c: Comment): boolean {
  return c.id.startsWith(TEMP_PREFIX);
}

/** The message for a failed write, from the code — never from the server's English. */
export function errorMessage(e: unknown): string {
  return t(commentErrorKey(e instanceof ApiError ? e.code : 'unknown'));
}

// ── one row ──────────────────────────────────────────────────────────────────

function Avatar({ author }: { author: Comment['author'] }) {
  const uri = avatarUri(author.avatar_key);
  if (uri) return <Image source={{ uri }} style={styles.avatar} contentFit="cover" cachePolicy="disk" />;
  // Avatars are not served yet (no R2 binding on the Worker), so the letter is
  // the real state of the world rather than a loading placeholder.
  return (
    <View style={[styles.avatar, styles.avatarLetter]}>
      <Text style={styles.avatarLetterText}>{(author.handle[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

/**
 * EDIT HISTORY: every version of a comment, newest first, the current one
 * marked. Spoiler versions sit behind the same tap-to-show as a comment does.
 * Mounted only while open, so nothing is fetched for a card nobody asked about.
 */
function EditHistory({ id, onClose }: { id: string; onClose: () => void }) {
  const [versions, setVersions] = useState<CommentRevision[] | null>(null);
  const [shown, setShown] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    let cancelled = false;
    void fetchRevisions(id).then((v) => {
      if (!cancelled) setVersions(v);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);
  return (
    <ActionSheet visible title={t('community.comments.historyTitle')} actions={[]} onClose={onClose}>
      {versions == null ? (
        <ActivityIndicator style={{ marginVertical: space.lg }} color={colors.dim} />
      ) : (
        versions.map((v, i) => (
          <View key={`${v.created_at}-${i}`} style={[styles.version, i > 0 && styles.versionLine]}>
            <Text style={styles.versionMeta}>
              {new Date(v.created_at).toLocaleString(intlTag(currentLocale()), { dateStyle: 'medium', timeStyle: 'short' })}
              {v.current ? ` · ${t('community.comments.historyCurrent')}` : ''}
            </Text>
            {v.is_spoiler === 1 && !shown.has(i) ? (
              <Pressable accessibilityRole="button" style={styles.spoiler} onPress={() => setShown((p) => new Set(p).add(i))}>
                <Ionicons name="eye-off-outline" size={16} color={colors.dim} />
                <Text style={styles.spoilerText}>{t('community.comments.spoilerHidden')}</Text>
              </Pressable>
            ) : v.body.length > 0 ? (
              <Text style={styles.body}>{v.body}</Text>
            ) : null}
          </View>
        ))
      )}
    </ActionSheet>
  );
}

/**
 * ONE COMMENT, wherever it appears.
 *
 * Exported because a person's profile shows their comments too, and a card
 * copied into that screen would be a second implementation of likes, spoilers,
 * pictures and the reply rules — which is how the two ended up looking
 * different in the first place. The thread passes a `Row`; anything else wraps
 * its comment as `{ comment, depth: 0 }`.
 */
export function CommentRow({
  row,
  now,
  mine,
  revealed,
  expanded,
  onReveal,
  onLike,
  onReply,
  onToggleReplies,
  onPress,
  onMenu,
  onPressAuthor,
  picture,
  localOnly,
  onBoard,
}: {
  row: Row;
  /** In a thread merged with CommsUni: say this one is not on the shared board. */
  localOnly?: boolean;
  /** In a thread merged with CommsUni: every OpenTV comment carries the OPENTV pill. */
  onBoard?: boolean;
  /** Stamped when the page loaded, not read during render — see `now` below. */
  now: number;
  mine: boolean;
  revealed: boolean;
  expanded: boolean;
  onReveal: () => void;
  onLike: () => void;
  onReply: () => void;
  /** Omitted on a screen that already shows every reply — the permalink, where
   *  "3 replies" / "Hide replies" would offer to fold away the only thing on
   *  the page. */
  onToggleReplies?: () => void;
  /** The whole card. Opens this comment on its own screen with its replies —
   *  a tap on a comment used to do nothing at all. */
  onPress?: () => void;
  onMenu: () => void;
  /** The avatar and the handle. Opens whoever wrote it — a name that is not a
   *  link on a screen full of other people is a dead end, and it is the only
   *  route to the block and report controls a profile carries. */
  onPressAuthor: () => void;
  /** This device's copy of the comment's photograph, when it has one. */
  picture?: (c: Comment) => LocalCommentPicture | undefined;
}) {
  const c = row.comment;
  /*
   * SEEDED FROM THE MODULE CACHE, once, in a `useState` initialiser. A row
   * scrolls out of a FlatList and is unmounted; without this it comes back
   * untranslated and asks the server again for something it already has. The
   * initialiser runs per mount rather than per render, so the React Compiler
   * has nothing to memoise away.
   */
  const [translation, setTranslation] = useState(() => cachedTranslation(c.id));
  const [showTranslated, setShowTranslated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const hidden = spoilerHidden(c, revealed ? new Set([c.id]) : new Set());
  const age = relativeTime(c.created_at, now);
  const [historyOpen, setHistoryOpen] = useState(false);
  // AN EDIT CHANGES THE WORDS UNDER A MOUNTED CARD: a translation held here is
  // of the old ones, so it goes (React's "adjust state on a prop change").
  const [seenBody, setSeenBody] = useState(c.body);
  if (seenBody !== c.body) {
    setSeenBody(c.body);
    setTranslation(null);
    setShowTranslated(false);
  }

  return (
    // Not an element itself: the author, the ⋯, like and reply are all inside
    // it, and a Pressable is a leaf to VoiceOver — see `a11y.ts`.
    <Pressable
      style={[styles.card, row.depth === 1 && styles.cardReply]}
      onPress={onPress}
      accessible={false} importantForAccessibility="no"
      disabled={onPress == null}>
      {/* RTL: `flexDirection: 'row'` already mirrors under I18nManager.isRTL,
          so avatar → handle → time reads right-to-left in Arabic with no
          per-language branch. `marginStart`/`textAlign: 'left'` below are the
          writing-direction-relative forms, for the same reason. */}
      <View style={styles.head}>
        {/* Avatar AND handle together: two separate targets for one destination
            is two chances to miss, and the pair is what reads as a person. */}
        <Pressable accessibilityRole="button" style={styles.headTap} onPress={onPressAuthor} hitSlop={6}>
          <Avatar author={c.author} />
          <View style={styles.headText}>
            <Text style={styles.handle} numberOfLines={1}>
              {c.author.display_name || `@${c.author.handle}`}
            </Text>
            {/* BOTH NAMES, as X and Instagram show them: the display name
                above, the @handle beside the age. The display name alone hid a
                rename (2 Oct: @itsnoddy.dev still read "mahmoodbashar08"), and
                the handle is what people search and mention. Once, when there
                is no display name to differ from it. */}
            {/* TWO LINES, not one: "@handle · 3 years ago · From TV Time ·
                OpenTV only" is wider than a 430pt phone, and one line cut off
                the very part that says where the comment lives. */}
            <Text style={styles.meta} numberOfLines={2}>
              {c.author.display_name ? `@${c.author.handle} · ` : ''}
              {/* Not yet on the server: say so, instead of "just now" (facc's checklist). */}
              {isTemp(c) ? t('community.comments.sending') : age ? t(age.key, { count: age.count }) : ''}
              {/* "edited" OPENS THE HISTORY: every earlier version stays
                  readable, so a reply can be read against what it answered. */}
              {c.edited_at ? (
                <Text
                  style={styles.editedLink}
                  accessibilityRole="button"
                  accessibilityLabel={t('community.comments.historyTitle')}
                  onPress={() => setHistoryOpen(true)}>
                  {` · ${t('community.comments.edited')}`}
                </Text>
              ) : (
                ''
              )}
              {c.imported_at ? ` · ${t('community.comments.imported')}` : ''}
              {localOnly ? ` · ${t('commsuni.localOnly')}` : ''}
            </Text>
          </View>
        </Pressable>
        <Pressable hitSlop={12} onPress={onMenu} style={styles.menuBtn} accessibilityRole="button" accessibilityLabel={t('a11y.more')}>
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.dim} />
        </Pressable>
      </View>
      {historyOpen && <EditHistory id={c.id} onClose={() => setHistoryOpen(false)} />}

      {/* Where it lives, in the same pill the shared board's rows carry
          (WATCHFORGE, TV TIME…), so one list reads as one list. */}
      {onBoard ? (
        <View style={styles.sourcePill}>
          <Text style={styles.sourcePillText}>OPENTV</Text>
        </View>
      ) : null}

      {hidden ? (
        <Pressable accessibilityRole="button" style={styles.spoiler} onPress={onReveal}>
          <Ionicons name="eye-off-outline" size={16} color={colors.dim} />
          <Text style={styles.spoilerText}>{t('community.comments.spoilerHidden')}</Text>
        </Pressable>
      ) : (
        <>
          {/* A REPLY WITH NO ORIGINAL. The export carried the user's own
              comments and nobody else's, so an imported reply answers words
              that are not here and cannot be — it arrives with `parent_id`
              null and renders at the top of a thread as a stray sentence.
              Saying what it is costs one line and turns a non-sequitur back
              into a comment. */}
          {isOrphanedReply(picture?.(c), c.parent_id, c.orphan_reply) && (
            <Text style={styles.orphanReply}>{t('community.comments.orphanReply')}</Text>
          )}
          {c.body.length > 0 && <Text style={styles.body}>{showTranslated && translation ? translation.text : c.body}</Text>}
          {/*
            TRANSLATE — the row that makes six locales a translation of the
            community rather than of the buttons.

            ONLY WHEN THERE IS SOMETHING TO TRANSLATE. A comment already in the
            reader's language, an empty body, or a picture-only card offers
            nothing: the server answers `same` for the first, and this hides the
            row for good once it has been told.
          */}
          {c.body.length > 0 && !translation?.same && (
            <Pressable accessibilityRole="button"
              hitSlop={6}
              onPress={() => {
                if (busy) return;
                if (translation) {
                  setShowTranslated((v) => !v);
                  return;
                }
                setBusy(true);
                setFailed(false);
                void translateComment(c.id)
                  .then((r) => {
                    setTranslation(r);
                    setShowTranslated(!r.same);
                  })
                  .catch(() => setFailed(true))
                  .finally(() => setBusy(false));
              }}>
              <Text style={[styles.translate, failed && styles.translateFailed]}>
                {busy
                  ? t('community.comments.translating')
                  : failed
                    ? t('community.comments.translateFailed')
                    : translation
                      ? showTranslated
                        ? t('community.comments.showOriginal')
                        : t('community.comments.translate')
                      : t('community.comments.translate')}
              </Text>
            </Pressable>
          )}
          {/* THE PICTURE — this phone's copy, or the server's.
              A picture-ONLY comment (TV Time allowed a photo with no caption)
              arrived here as an empty card with nothing in it at all. The
              user's own file is on the device, downloaded at import;
              `localPictureIndex` joins the two on the timestamp and body BOTH
              sides derive from the same local row.

              Somebody else's used to be invisible, because the server stored
              images and served none of them. It serves cleared ones now — a
              person looks at each in the review queue first — so a rescued
              photograph is finally visible to somebody other than the phone
              that saved it. Posting a NEW image is still not possible
              anywhere in the app. */}
          {(() => {
            const local = picture?.(c);
            /**
             * THIS PHONE'S COPY FIRST, THE SERVER'S SECOND.
             *
             * The local file is free, offline, and already the right picture;
             * the remote one is a request. So a user's own imported photographs
             * still come off disk exactly as before, and the fetch happens only
             * for somebody else's — which is the case that used to render
             * nothing at all.
             *
             * `c.image` is present only for an image a person has cleared for
             * showing, so this cannot request one that is waiting or refused.
             * The ratio comes from the server's stored dimensions when there is
             * no local row to ask.
             */
            const remote = c.image ? commentImageUri(c.id) : null;
            const uri = documentFileUri(local?.image) ?? local?.imageUrl ?? remote;
            if (uri) {
              const serverRatio =
                c.image?.width && c.image?.height ? c.image.width / c.image.height : null;
              return (
                <Image
                  source={{ uri }}
                  style={[styles.picture, { aspectRatio: local?.ratio || serverRatio || 4 / 3 }]}
                  contentFit="cover"
                  cachePolicy="disk"
                />
              );
            }
            /*
             * YOUR OWN PICTURE, STILL BEING LOOKED AT.
             *
             * Only its author is told (the server sends `image_pending` to
             * nobody else), and no picture comes with it -- so this is a shape
             * standing in for one, not a blurred copy of the real thing. Drawn
             * because the alternative is a comment that looks like the upload
             * failed, which is what the author had just been fighting.
             */
            if (c.image_pending) {
              return (
                <View style={[styles.picture, styles.pictureWaiting, { aspectRatio: 4 / 3 }]}>
                  <Ionicons name="time-outline" size={22} color={colors.dim} />
                  <Text style={styles.pictureWaitingText}>{t('community.comments.pictureWaiting')}</Text>
                </View>
              );
            }
            return c.body.length === 0 ? (
              <Text style={styles.picturePlaceholder}>{t('community.profile.photoComment')}</Text>
            ) : null;
          })()}
        </>
      )}

      <View style={styles.actions}>
        <Pressable
          hitSlop={8}
          style={styles.action}
          onPress={onLike}
          accessibilityRole="checkbox"
          accessibilityLabel={t('a11y.like')}
          accessibilityState={{ checked: c.liked_by_me }}
          accessibilityValue={{ text: String(c.like_count) }}>
          <Ionicons
            name={c.liked_by_me ? 'heart' : 'heart-outline'}
            size={20}
            color={c.liked_by_me ? colors.danger : colors.dim}
          />
          {c.like_count > 0 && <Text style={styles.actionCount}>{c.like_count}</Text>}
        </Pressable>

        {/* Only a top-level comment can be replied to. One level, and the
            server refuses a deeper one — so the button is not offered. */}
        {canReplyTo(c) && (
          <Pressable accessibilityRole="button" hitSlop={8} style={styles.action} onPress={onReply}>
            <Ionicons name="chatbubble-outline" size={18} color="#C9C9CF" />
            <Text style={styles.actionCount}>{t('community.comments.reply')}</Text>
          </Pressable>
        )}

        {c.reply_count > 0 && onToggleReplies != null && (
          <Pressable hitSlop={8} style={styles.action} onPress={onToggleReplies} accessibilityRole="button" accessibilityState={{ expanded }}>
            <Text style={styles.repliesLink}>
              {expanded
                ? t('community.comments.hideReplies')
                : t('community.comments.replies', { count: c.reply_count })}
            </Text>
          </Pressable>
        )}

        {mine && <View style={styles.mineDot} />}
      </View>
    </Pressable>
  );
}

// ── the thread ───────────────────────────────────────────────────────────────

/**
 * HALF-WRITTEN COMMENTS OUTLIVE THE THREAD THAT HELD THEM. Folding an iPhone
 * Duo closed below 600pt unmounts the side thread on a show or episode page
 * and the comments open as their own screen instead; the words typed into the
 * first were lost on the way to the second. Kept in memory, keyed by what the
 * comment is about, until it is sent or emptied. ponytail: memory only, so a
 * force-quit still loses a draft; persist to meta if anybody asks.
 */
const drafts = new Map<string, string>();

export function CommentThread({ target, board = null }: { target: ThreadTarget; board?: BoardTarget | null }) {
  // Built once for the whole thread rather than per card: a busy thread would
  // otherwise scan the local comments table for every row rendered. See
  // `localPictureIndex` for why the join exists at all.
  const pictures = useMemo(() => localPictureIndex(getComments()), []);
  const joined = useJoined();
  const myId = getProfileId();
  // ONLY THIS PHONE'S OWNER GETS A PICTURE FROM THIS PHONE. The join is on
  // timestamp-and-body, which identifies a comment only among one person's —
  // run against every author, two comments that coincided would put one
  // reader's photo on another reader's card. A comment belongs to one person
  // and so does its picture; everybody else's arrives from the server, or not
  // at all until image serving is live.
  const lookupPicture = useCallback(
    (c: Comment) => (myId !== null && c.author.id === myId ? pictures.get(pictureKeyOf(c)) : undefined),
    [pictures, myId],
  );

  const [items, setItems] = useState<Comment[]>([]);
  // Which tab the thread shows; null until somebody picks (see `tab` below).
  const [pickedTab, setPickedTab] = useState<'opentv' | 'commsuni' | null>(null);
  const [replies, setReplies] = useState<Record<string, Comment[]>>({});
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());

  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const draftKey = `${target.source}:${target.key}:${target.season ?? ''}:${target.episode ?? ''}`;
  const [text, setText] = useState(() => drafts.get(draftKey) ?? '');
  useEffect(() => {
    if (text) drafts.set(draftKey, text);
    else drafts.delete(draftKey);
  }, [text, draftKey]);
  const [spoiler, setSpoiler] = useState(false);
  const [sending, setSending] = useState(false);
  const attach = useCommentAttachment();
  const paywall = usePaywallOverModal();
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  // THE PENCIL, as TV Time had it: the thread is the screen, and the box opens
  // when somebody means to write. It stays open while there is anything in it.
  const [writing, setWriting] = useState(false);
  // EDITING one of your own: the same box, holding its words. The draft that
  // was there is put aside and comes back when the edit ends.
  const [editing, setEditing] = useState<Comment | null>(null);
  const [heldDraft, setHeldDraft] = useState('');
  // The one-time CommsUni question, before the first comment on a shared board.
  const [asking, setAsking] = useState(false);
  const insets = useSafeAreaInsets();
  const keyboardUp = useAndroidKeyboardUp();

  const [menuFor, setMenuFor] = useState<Comment | null>(null);
  const [reportFor, setReportFor] = useState<Comment | null>(null);

  /**
   * The clock every "3 hours ago" is measured against, stamped when a page
   * lands rather than read during render.
   *
   * `Date.now()` in a render body is impure — two renders of the same state
   * would produce two different screens, which is the rule `react-hooks/purity`
   * enforces. Re-stamping on each load also means the ages refresh on a
   * pull-to-refresh, which is exactly when a reader expects them to.
   */
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(
    async (mode: 'first' | 'refresh') => {
      if (mode === 'refresh') setRefreshing(true);
      const page = await fetchThread(target);
      setItems(page.items);
      setCursor(page.next_cursor);
      setNow(Date.now());
      // A refresh drops every expansion: after a block, the replies held in
      // state may be from somebody who is no longer allowed to appear.
      setReplies({});
      setExpanded(new Set());
      setLoading(false);
      setRefreshing(false);
    },
    // The target is a plain object rebuilt by the parent on each render, so
    // its fields — not its identity — are the dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [target.source, target.key, target.season, target.episode],
  );

  // The first page is fetched INSIDE the effect and applied in the `then`,
  // rather than by calling `load` — a setState in an effect body is a cascading
  // render, and a promise callback is the shape the rule asks for. `cancelled`
  // covers a modal dismissed while the request is still in the air.
  useEffect(() => {
    // Comments are for members (6 Oct): nothing is fetched for anyone else.
    if (!joined) return;
    let cancelled = false;
    void fetchThread(target).then((page) => {
      if (cancelled) return;
      setItems(page.items);
      setCursor(page.next_cursor);
      setNow(Date.now());
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.source, target.key, target.season, target.episode]);

  const loadMore = async () => {
    if (loadingMore || !cursor) return;
    setLoadingMore(true);
    const page = await fetchThread({ ...target, cursor });
    // Filtered against what is already shown: a comment posted between two
    // page fetches shifts the window, and the cursor is (created_at, id) so a
    // duplicate is possible even though it is rare.
    setItems((prev) => {
      const seen = new Set(prev.map((c) => c.id));
      return [...prev, ...page.items.filter((c) => !seen.has(c.id))];
    });
    setCursor(page.next_cursor);
    setLoadingMore(false);
  };

  const toggleReplies = async (parent: Comment) => {
    tapSelection();
    if (expanded.has(parent.id)) {
      setExpanded((prev) => {
        const next = new Set(prev);
        next.delete(parent.id);
        return next;
      });
      return;
    }
    setExpanded((prev) => new Set(prev).add(parent.id));
    if (replies[parent.id]) return; // already fetched once this session
    const page = await fetchReplies(parent.id);
    setReplies((prev) => ({ ...prev, [parent.id]: page.items }));
  };

  /** Applies a change to a comment wherever it lives — top level or reply. */
  const patch = (id: string, change: (c: Comment) => Comment) => {
    setItems((prev) => prev.map((c) => (c.id === id ? change(c) : c)));
    setReplies((prev) => {
      const next: Record<string, Comment[]> = {};
      for (const [parentId, list] of Object.entries(prev)) {
        next[parentId] = list.map((c) => (c.id === id ? change(c) : c));
      }
      return next;
    });
  };

  const toggleLike = async (c: Comment) => {
    if (!joined || isTemp(c)) return;
    tapLight();
    const liking = !c.liked_by_me;
    // Optimistic: the heart fills under the finger. The server answers with
    // the authoritative count, which then replaces this guess.
    patch(c.id, (x) => ({
      ...x,
      liked_by_me: liking,
      like_count: Math.max(0, x.like_count + (liking ? 1 : -1)),
    }));
    try {
      const res = liking ? await likeComment(c.id) : await unlikeComment(c.id);
      patch(c.id, (x) => ({ ...x, liked_by_me: res.liked, like_count: res.like_count }));
    } catch (e) {
      // Roll back to exactly what was on screen before the tap.
      patch(c.id, (x) => ({ ...x, liked_by_me: c.liked_by_me, like_count: c.like_count }));
      Alert.alert(t('community.comments.failedTitle'), errorMessage(e));
    }
  };

  const send = async () => {
    /*
     * A PICTURE IS ENOUGH ON ITS OWN. TV Time let people post a photograph
     * with no caption and this archive is full of them, so refusing one here
     * meant the app could not do what its own import proves people did. An
     * empty body is only allowed when there is actually a picture to carry it.
     */
    const failure = commentBodyError(text);
    if (failure === 'too_long' || sending || !joined) return;
    if (failure !== null && attach.attachment == null) return;

    const body = text.trim();
    const parent = replyTo;
    // What you just wrote is an OpenTV comment: show it where it lands.
    setPickedTab('opentv');
    const tempId = `${TEMP_PREFIX}${++tempSeq}`;
    const optimistic: Comment = {
      id: tempId,
      author: {
        id: myId ?? '',
        handle: getHandle() ?? '',
        display_name: null,
        avatar_key: null,
      },
      target_source: target.source,
      target_key: target.key,
      season: target.season ?? null,
      episode: target.episode ?? null,
      body,
      is_spoiler: spoiler ? 1 : 0,
      lang: null,
      parent_id: parent?.id ?? null,
      imported_at: null,
      like_count: 0,
      liked_by_me: false,
      reply_count: 0,
      created_at: new Date().toISOString(),
      edited_at: null,
    };

    tapLight();
    setSending(true);
    setText('');
    if (parent) {
      setReplies((prev) => ({ ...prev, [parent.id]: [optimistic, ...(prev[parent.id] ?? [])] }));
      setExpanded((prev) => new Set(prev).add(parent.id));
    } else {
      setItems((prev) => [optimistic, ...prev]);
    }

    try {
      const saved = await postComment({
        target,
        body,
        isSpoiler: spoiler,
        parentId: parent?.id ?? null,
        hasImage: attach.attachment != null,
      });
      /*
       * The picture goes up against the id the server just made. If it fails,
       * `upload` takes the comment back down -- a comment meant to have a
       * picture is wrong without one -- so this screen has to lose the row it
       * optimistically added, and give the words back to the box.
       */
      const hadPicture = attach.attachment != null;
      const { sent, image: keptImage } = await attach.upload(saved.id);
      /*
       * THE ROW PREDATES THE PICTURE, so it has to be told about it.
       *
       * `POST /v1/comments` answers before a single byte of image is sent --
       * that is the whole point of the two steps -- so the comment it returns
       * says `image_pending: false`, truthfully, and nothing asks again. The
       * author was left looking at their own comment with no picture and no
       * explanation, which is the exact thing `image_pending` exists to
       * prevent.
       */
      const posted = sent ? { ...saved, image_pending: true } : saved;
      if (hadPicture && !sent) {
        if (parent) {
          setReplies((prev) => ({ ...prev, [parent.id]: (prev[parent.id] ?? []).filter((c) => c.id !== tempId) }));
        } else {
          setItems((prev) => prev.filter((c) => c.id !== tempId));
        }
        setText(body);
        return;
      }
      // The phone keeps its own copy — see `addOwnComment`. `title` is what the
      // screen is already showing as the subject, which is exactly what the
      // archive stores as `entity`.
      addOwnComment({
        entity: targetLabel(saved),
        text: body,
        date: saved.created_at,
        // The archive keeps the picture too — see `useCommentAttachment`.
        image: keptImage,
        // And the server's own id, so deleting this from the profile can reach
        // the copy other people see. A content hash cannot: the server minted
        // this id rather than deriving it.
        serverId: saved.id,
        type: parent ? 'reply' : 'comment',
      });
      // The server shapes POST and GET identically, so the optimistic row is
      // simply replaced rather than reconciled field by field.
      if (parent) {
        setReplies((prev) => ({
          ...prev,
          [parent.id]: (prev[parent.id] ?? []).map((c) => (c.id === tempId ? posted : c)),
        }));
        patch(parent.id, (x) => ({ ...x, reply_count: x.reply_count + 1 }));
      } else {
        setItems((prev) => prev.map((c) => (c.id === tempId ? posted : c)));
        // On to CommsUni as well, when this reader said yes. Words only, by id;
        // a failure leaves it an OpenTV-only comment, which is what it already is.
        if (board && sharingOn() && body) {
          void shareToCommsuni(saved.id, board.type === 'movie' ? board.id : null).then((ok) => {
            if (ok) {
              markCommsuniNoticeSeen();
              setItems((prev) => prev.map((c) => (c.id === saved.id ? { ...c, shared: true } : c)));
            }
          });
        }
      }
      setSpoiler(false);
      setReplyTo(null);
    } catch (e) {
      // ROLLBACK, and the text comes back into the box. Losing what somebody
      // just wrote because a request failed is unforgivable in a way a failed
      // like is not.
      if (parent) {
        setReplies((prev) => ({
          ...prev,
          [parent.id]: (prev[parent.id] ?? []).filter((c) => c.id !== tempId),
        }));
      } else {
        setItems((prev) => prev.filter((c) => c.id !== tempId));
      }
      setText(body);
      Alert.alert(t('community.comments.failedTitle'), errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const startEdit = (c: Comment) => {
    setHeldDraft(text);
    setText(c.body);
    setSpoiler(c.is_spoiler === 1);
    setEditing(c);
  };

  const endEdit = () => {
    setEditing(null);
    setText(heldDraft);
    setSpoiler(false);
  };

  const saveEdit = async () => {
    const c = editing;
    if (!c || sending) return;
    const body = text.trim();
    setSending(true);
    try {
      const saved = await editComment(c.id, body, spoiler);
      // The archive follows, so its content key (and a later delete) matches.
      editOwnCommentText(c.id, { text: c.body, date: c.created_at }, saved.body);
      // Replaced in place, keeping what this screen knows that PATCH does not
      // recount for it (a pending picture, a share mark).
      forgetTranslations(c.id);
      patch(c.id, (x) => ({ ...x, ...saved, image_pending: x.image_pending, shared: x.shared }));
      endEdit();
    } catch (e) {
      // Shared meanwhile (another phone): it can never be saved, so the card
      // learns it and the box closes. Anything else keeps the words in the box,
      // as with a failed send.
      if (e instanceof ApiError && e.code === 'shared') {
        patch(c.id, (x) => ({ ...x, shared: true }));
        endEdit();
      }
      Alert.alert(t('community.comments.editFailedTitle'), errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const confirmDelete = (c: Comment) => {
    // A shared comment says what deleting cannot undo, at the point of deleting (§B6.3).
    Alert.alert(t('community.comments.deleteTitle'), t(c.shared ? 'commsuni.deleteBody' : 'community.comments.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('community.comments.delete'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteComment(c.id);
              /*
               * AND FROM THE ARCHIVE. Deleting here used to remove the
               * server's copy and leave this phone's, so a comment somebody
               * had just deleted was still sitting on their own profile --
               * while deleting from the profile removed both. The key is the
               * same one `addOwnComment` wrote the row under.
               */
              tombstoneArchivedComment(
                archivedCommentKey({ entity: targetLabel(c), date: c.created_at, text: c.body }),
              );
              setItems((prev) => prev.filter((x) => x.id !== c.id));
              setReplies((prev) => {
                const next: Record<string, Comment[]> = {};
                for (const [parentId, list] of Object.entries(prev)) {
                  next[parentId] = list.filter((x) => x.id !== c.id);
                }
                return next;
              });
              if (c.parent_id) patch(c.parent_id, (x) => ({ ...x, reply_count: Math.max(0, x.reply_count - 1) }));
            } catch (e) {
              Alert.alert(t('community.comments.deleteFailedTitle'), errorMessage(e));
            }
          })();
        },
      },
    ]);
  };

  const sendReport = (c: Comment, reason: ReportReason) => {
    void (async () => {
      try {
        await reportComment(c.id, reason);
        // 202 — FILED, not judged. The confirmation says so on purpose: the
        // queue is a person, and promising an outcome would be a lie.
        Alert.alert(t('community.report.sentTitle'), t('community.report.sentBody'));
      } catch (e) {
        Alert.alert(t('community.report.failedTitle'), errorMessage(e));
      }
    })();
  };

  const confirmBlock = (c: Comment) => {
    // Confirmed first, because it is not reversible from here and it drops any
    // follow between the two accounts in both directions.
    Alert.alert(
      t('community.block.title', { handle: c.author.handle }),
      t('community.block.body'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('community.block.confirm'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await blockProfile(c.author.id);
                // Refresh rather than filter locally: the server's filter runs
                // both ways and covers replies and reply counts too, which a
                // local filter would quietly get wrong.
                await load('refresh');
                Alert.alert(
                  t('community.block.doneTitle'),
                  t('community.block.doneBody', { handle: c.author.handle }),
                );
              } catch (e) {
                Alert.alert(t('community.block.failedTitle'), errorMessage(e));
              }
            })();
          },
        },
      ],
    );
  };

  /**
   * The `⋯` menu. Two taps from a comment to Report or Block, which is the
   * bar App Store guideline 1.2 sets for user-generated content.
   *
   * Your own comment offers Delete and nothing else — reporting or blocking
   * yourself is not a feature, and the server would refuse the block anyway.
   */
  const menuActions = (c: Comment): SheetAction[] => {
    const mine = myId !== null && c.author.id === myId;
    if (mine) {
      return [
        // Edit, or why not (shared to CommsUni) -- see `editActions`.
        ...editActions(c, startEdit),
        {
          text: t('community.comments.delete'),
          icon: 'trash-outline',
          destructive: true,
          onPress: () => confirmDelete(c),
        },
      ];
    }
    return [
      { text: t('community.comments.report'), icon: 'flag-outline', onPress: () => setReportFor(c) },
      {
        text: t('community.comments.block'),
        icon: 'ban-outline',
        destructive: true,
        onPress: () => confirmBlock(c),
      },
    ];
  };

  const reportActions = (c: Comment): SheetAction[] =>
    REPORT_REASONS.map((reason) => ({
      text: t(reportReasonKey(reason)),
      icon: 'alert-circle-outline' as const,
      onPress: () => sendReport(c, reason),
    }));

  /** Top-level comments with their expanded replies folded in, in order. */
  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    for (const c of items) {
      out.push({ comment: c, depth: 0 });
      if (expanded.has(c.id)) {
        for (const r of replies[c.id] ?? []) out.push({ comment: r, depth: 1 });
      }
    }
    return out;
  }, [items, replies, expanded]);

  const bodyFailure = commentBodyError(text);
  const overLength = bodyFailure === 'too_long';
  // Send is live for words, or for a picture with none.
  const canSend = overLength
    ? false
    : bodyFailure === null || attach.attachment != null ||
      // An edit may empty the words only where a picture stands in for them.
      (editing != null && (editing.image != null || editing.image_pending === true));


  const shared = useBoard(board);
  const report = useReport(shared.hide);
  /*
   * TWO TABS (4 Oct), as Movie Paradise has them: OpenTV first, CommsUni
   * second (the owner's order). Opens on OpenTV when it has comments here, else
   * on CommsUni. The CommsUni tab is the full board, unfiltered, as the partner
   * guide (§9) asks. Members only.
   *
   * SHOWN WHILE THE BOARD IS STILL LOADING. The tabs used to wait for CommsUni's
   * first page, so the screen said "no comments" and then jumped when the board
   * landed. Now they are there from the start, and the list spins until it
   * knows which tab to open; they go only if the board answers with nothing.
   */
  const ownCount = rows.filter((r) => r.depth === 0).length;
  const showTabs = shared.enabled && (shared.pending || shared.active || shared.failed);
  const auto: 'opentv' | 'commsuni' | null =
    ownCount > 0 ? 'opentv' : loading || shared.pending ? null : shared.active || shared.failed ? 'commsuni' : 'opentv';
  const deciding = showTabs && pickedTab == null && auto == null;
  const tab: 'opentv' | 'commsuni' = !showTabs ? 'opentv' : pickedTab ?? auto ?? 'opentv';
  const listItems: Item[] = deciding
    ? []
    : tab === 'commsuni'
      ? shared.comments.map((c) => ({ kind: 'shared' as const, c }))
      : rows.map((row) => ({ kind: 'own' as const, row }));
  const tabs = showTabs ? (
    <View>
      <View style={[styles.tabs, tab === 'opentv' && styles.tabsGap]}>
        {(['opentv', 'commsuni'] as const).map((k) => (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === k }}
            style={[styles.tab, tab === k && styles.tabOn]}
            onPress={() => {
              tapSelection();
              setPickedTab(k);
            }}>
            <Text style={[styles.tabText, tab === k && styles.tabTextOn]}>
              {k === 'opentv'
                ? ownCount > 0
                  ? `OpenTV (${formatPagedCount(ownCount, cursor != null, currentLocale())})`
                  : 'OpenTV'
                : // facc's suggestion: the board's count, free from the first page's language counts.
                  shared.total
                  ? `CommsUni (${formatCount(shared.total, currentLocale())})`
                  : 'CommsUni'}
            </Text>
          </Pressable>
        ))}
      </View>
      {tab === 'commsuni' && !deciding && <BoardBanner board={shared} part="both" />}
    </View>
  ) : undefined;

  const renderOwn = (row: Row) => (
          <CommentRow
      row={row}
      onBoard={shared.active}
      // Your own new top-level comment is on its way to the board while sharing
      // is on — the server shares it after posting — so it is not "OpenTV only"
      // just because this copy was loaded before the share landed.
      localOnly={
        shared.active &&
        !row.comment.shared &&
        !(myId !== null && row.comment.author.id === myId && sharingOn() && !row.comment.parent_id && !row.comment.imported_at)
      }
      picture={lookupPicture}
      now={now}
      mine={myId !== null && row.comment.author.id === myId}
      revealed={revealed.has(row.comment.id)}
      expanded={expanded.has(row.comment.id)}
      onReveal={() => {
        tapSelection();
        setRevealed((prev) => new Set(prev).add(row.comment.id));
      }}
      onLike={() => void toggleLike(row.comment)}
      onReply={() => {
        tapSelection();
        setReplyTo(row.comment);
      }}
      onToggleReplies={() => void toggleReplies(row.comment)}
      onPress={() => router.push(`/comment/${encodeURIComponent(row.comment.id)}`)}
      onMenu={() => {
        tapSelection();
        setMenuFor(row.comment);
      }}
      onPressAuthor={() => router.push(`/profile/${encodeURIComponent(row.comment.author.handle)}`)}
    />
  );
  /*
   * COMMENTS ARE FOR THE COMMUNITY (the owner, 6 Oct). Somebody who has not
   * joined — no account, or an account for backup only — reads none: no
   * OpenTV comments, no CommsUni board. One card says why and how to join.
   */
  if (!joined) {
    return (
      <View style={[styles.fill, styles.gate]}>
        <Ionicons name="chatbubbles-outline" size={40} color={colors.yellow} />
        <Text style={styles.gateTitle}>{t('community.comments.gateTitle')}</Text>
        <Text style={styles.gateBody}>{t('community.comments.gateBody')}</Text>
        <Pressable accessibilityRole="button" style={styles.gateCta} onPress={() => router.push('/join')}>
          <Text style={styles.gateCtaText}>{t('community.comments.gateCta')}</Text>
        </Pressable>
      </View>
    );
  }

  /* POST BESIDE THE iPHONE DUO'S STRIP GOES TO THE BOTTOM. The writing page is
     a full-screen Modal, outside the navigation bars iOS moves into the strip,
     so a POST in the top-right corner sat under the camera. Beside the strip it
     joins the tools above the keyboard; everywhere else it stays top-right.
     The strip is inferred from an inset on the right only. */
  const besideStrip = Platform.OS === 'ios' && insets.right > insets.left;
  // ✕ on the writing screen. For an edit it is Cancel: the comment keeps its
  // old words and the draft that was put aside comes back.
  const closeWriting = () => {
    if (editing) return endEdit();
    setWriting(false);
    setReplyTo(null);
  };

  const postButton = (
    <Pressable accessibilityRole="button"
      disabled={!canSend || sending}
      style={[styles.post, (!canSend || sending) && styles.sendOff]}
      onPress={() => {
        // An edit stays open until it is saved, so a failure keeps the box.
        if (editing) return void saveEdit();
        void send();
        setWriting(false);
        setReplyTo(null);
      }}>
      {sending ? (
        <ActivityIndicator size="small" color={colors.onYellow} />
      ) : (
        <Text style={styles.postText}>{t(editing ? 'community.comments.save' : 'createTopic.post')}</Text>
      )}
    </Pressable>
  );

  return (
    <View style={styles.fill}>
      <FlatList<Item>
        // NO CLIPPING ON ANDROID (21 Oct). FlatList clips off-screen children by
        // default on Android only, and under Fabric a card that changes shape
        // while it is detached (a comment's GIF arriving, a picture approved)
        // crashes the app: "Unable to remove a view from a view that is not a
        // ViewGroup" / ReactClippingViewManager IndexOutOfBounds (Crashlytics,
        // 1.7.2, a member with 296 GIFs). iOS keeps its own default.
        {...(Platform.OS === 'android' ? { removeClippedSubviews: false } : {})}
        style={styles.capped}
        data={listItems}
        keyExtractor={(it) => (it.kind === 'own' ? it.row.comment.id : `cu:${it.c.id}`)}
        // No sort buttons (3 Oct): the thread is most liked first, OpenTV's
        // comments then CommsUni's, with the CommsUni bar between them.
        contentContainerStyle={styles.listContent}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshing={refreshing}
        onRefresh={() => void load('refresh')}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (tab === 'opentv') void loadMore();
        }}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        ListHeaderComponent={tabs}
        ListEmptyComponent={
          deciding || (tab === 'opentv' ? loading : shared.pending) ? (
            <ActivityIndicator style={styles.spinner} color={colors.dim} />
          ) : tab === 'commsuni' && shared.failed ? (
            <Pressable accessibilityRole="button" style={styles.empty} onPress={shared.retry}>
              <Text style={styles.emptyText}>{t('commsuni.loadFailed')}</Text>
              <Text style={[styles.emptyText, { color: colors.yellow }]}>{t('commsuni.retry')}</Text>
            </Pressable>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>💬</Text>
              <Text style={styles.emptyText}>{t('community.comments.empty')}</Text>
            </View>
          )
        }
        ListFooterComponent={
          <>
            {tab === 'opentv' && loadingMore ? <ActivityIndicator style={styles.spinner} color={colors.dim} /> : null}
            {tab === 'commsuni' && <BoardMore board={shared} />}
          </>
        }
        renderItem={({ item }) =>
          item.kind === 'shared' ? <SharedRow c={item.c} onMenu={() => report.open(item.c)} /> : renderOwn(item.row)
        }
      />

      {/* Non-members never reach here — the gate above returns first (1.6.7). */}
      <Pressable accessibilityRole="button"
        style={[styles.pencil, { bottom: space.xl + (process.env.EXPO_OS === 'android' ? insets.bottom : 0) }]}
        accessibilityLabel={t('community.comments.placeholder')}
        onPress={() => {
          tapSelection();
          if (shared.active && commsuniDecision() === null) setAsking(true);
          else setWriting(true);
        }}>
        <Ionicons name="pencil" size={24} color={colors.onYellow} />
      </Pressable>

      {/*
        THE WRITING SCREEN, as TV Time had it ("a pop up will appear that will
        allow you to enter text and add images… click post"): full screen,
        ✕ on the left, POST on the right, the words, and the tools above the
        keyboard. Closing keeps what was typed for next time.
      */}
      <Modal
        visible={joined && (writing || replyTo != null || editing != null) && !paywall.away}
        animationType="slide"
        presentationStyle="fullScreen"
        onDismiss={paywall.onDismiss}
        onRequestClose={closeWriting}>
        <StripClose enabled={besideStrip} onClose={closeWriting}>
        <KeyboardAvoidingView style={[styles.writeScreen, { paddingTop: insets.top + 8, paddingLeft: insets.left, paddingRight: insets.right }]} behavior="padding">
          {/* beside the strip the ✕ is a native one, in the strip (StripClose) */}
          {!besideStrip && (
            <View style={styles.writeHead}>
              <Pressable accessibilityRole="button"
                hitSlop={12}
                accessibilityLabel={t(editing ? 'community.comments.cancelEdit' : 'community.comments.closeWriting')}
                onPress={closeWriting}>
                <Ionicons name="close" size={26} color={colors.text} />
              </Pressable>
              {postButton}
            </View>
          )}
          {editing && (
            <Text style={styles.writeReplying} numberOfLines={1}>
              {t('community.comments.editing')}
            </Text>
          )}
          {replyTo && (
            <Text style={styles.writeReplying} numberOfLines={1}>
              {t('community.comments.replyingTo', { handle: replyTo.author.handle })}
            </Text>
          )}
            <TextInput
              style={[styles.writeInput, overLength && styles.inputBad]}
              value={text}
              onChangeText={setText}
              placeholder={t('community.comments.placeholder')}
              accessibilityLabel={t('community.comments.placeholder')}
              placeholderTextColor={colors.faint}
              multiline
              // A hard cap of the limit itself would let a paste be silently
              // truncated mid-sentence; a little headroom lets the counter and
              // the disabled Send button explain what happened instead.
              maxLength={COMMENT_BODY_MAX + 200}
              editable={!sending}
              autoFocus
            />
          {overLength && <Text style={styles.overLength}>{t('community.comments.errTooLong')}</Text>}
          {/* Only a top-level comment goes to CommsUni; a reply here stays on OpenTV. */}
          {board && sharingOn() && !replyTo && !editing && <CommsuniNotice />}
          {attach.attachment != null && (
            <View style={styles.attachRow}>
              <Image source={{ uri: attach.attachment.uri }} style={styles.attachThumb} contentFit="cover" />
              <Text style={styles.attachNote} numberOfLines={2}>
                {t('community.comments.willReview')}
              </Text>
              <Pressable hitSlop={10} onPress={attach.clear} accessibilityRole="button" accessibilityLabel={t('common.remove')}>
                <Ionicons name="close-circle" size={22} color={colors.dim} />
              </Pressable>
            </View>
          )}
          <View style={[styles.writeTools, { paddingBottom: keyboardUp ? 10 : Math.max(insets.bottom, 10) }]}>
            {attach.canAttach && !editing && (
              <Pressable hitSlop={8} style={styles.attachBtn} onPress={() => (isPlus() ? attach.open() : paywall.open('comment_image'))} disabled={sending} accessibilityRole="button" accessibilityLabel={t('a11y.attachImage')}>
                <Ionicons
                  name={attach.attachment ? 'image' : 'image-outline'}
                  size={19}
                  color={attach.attachment ? colors.yellow : colors.dim}
                />
              </Pressable>
            )}
            <Pressable
              hitSlop={8}
              style={[styles.spoilerToggle, spoiler && styles.spoilerToggleOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: spoiler }}
              onPress={() => {
                tapSelection();
                setSpoiler((v) => !v);
              }}>
              <Ionicons
                name={spoiler ? 'eye-off' : 'eye-off-outline'}
                size={16}
                color={spoiler ? colors.onYellow : colors.dim}
              />
              <Text style={[styles.spoilerToggleText, spoiler && { color: colors.onYellow }]}>
                {t('community.comments.spoilerToggle')}
              </Text>
            </Pressable>
            {besideStrip && <View style={{ flex: 1 }} />}
            {besideStrip && postButton}
          </View>
        </KeyboardAvoidingView>
        </StripClose>
        {attach.ui}
      </Modal>

      {!(writing || replyTo != null || editing != null) && attach.ui}
      {report.sheet}
      <ConsentSheet
        visible={asking}
        onDone={() => {
          setAsking(false);
          // Closing without choosing records nothing; only an answer opens the box.
          if (commsuniDecision() !== null) setWriting(true);
        }}
      />
      <ActionSheet
        visible={menuFor !== null}
        title={menuFor ? `@${menuFor.author.handle}` : undefined}
        actions={menuFor ? menuActions(menuFor) : []}
        onClose={() => setMenuFor(null)}
      />
      <ActionSheet
        visible={reportFor !== null}
        title={t('community.report.title')}
        actions={reportFor ? reportActions(reportFor) : []}
        onClose={() => setReportFor(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  writeScreen: { flex: 1, backgroundColor: colors.bg },
  editedLink: { textDecorationLine: 'underline' },
  version: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: 6 },
  versionLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  versionMeta: { color: colors.dim, fontSize: 12.5 },
  writeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.md },
  post: { backgroundColor: colors.yellow, borderRadius: radius.pill, paddingHorizontal: 18, height: 36, minWidth: 74, alignItems: 'center', justifyContent: 'center' },
  postText: { color: colors.onYellow, fontSize: 14, fontWeight: '900', letterSpacing: ls(1), textTransform: 'uppercase' },
  writeReplying: { color: colors.dim, fontSize: 13, paddingHorizontal: space.lg, paddingBottom: space.sm },
  writeInput: { flex: 1, color: colors.text, fontSize: 18, lineHeight: 25, paddingHorizontal: space.lg, paddingTop: space.sm, textAlignVertical: 'top' },
  writeTools: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space.lg, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  sourcePill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.pillGrey,
    borderRadius: radius.pill,
    paddingVertical: 3,
    paddingHorizontal: 11,
    marginTop: 10,
  },
  sourcePillText: { color: colors.text, fontSize: 10.5, fontWeight: '700', letterSpacing: ls(0.7) },
  /* A frosted panel the size a picture would be, so the card does not jump
     when the real one arrives. */
  pictureWaiting: {
    backgroundColor: colors.lift,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pictureWaitingText: { color: colors.dim, fontSize: 12.5, fontWeight: '600' },
  attachBtn: { width: 38, height: 38, borderRadius: radius.pill, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
  // Above the join line, which sits where the pencil normally does.
  pencil: {
    position: 'absolute',
    end: space.lg,
    bottom: space.xl,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  attachRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8, paddingHorizontal: 12 },
  attachThumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: colors.card },
  attachNote: { flex: 1, color: colors.faint, fontSize: 12, lineHeight: 16 },
  fill: { flex: 1 },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: space.lg,
    marginTop: space.md,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  // The CommsUni banner brings its own top padding; OpenTV's first card had none.
  tabsGap: { marginBottom: space.md },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  tabOn: { backgroundColor: colors.text },
  tabText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  tabTextOn: { color: colors.bg },
  capped: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  listContent: { paddingBottom: 96 },
  spinner: { marginVertical: 24 },

  card: {
    backgroundColor: colors.panel,
    borderRadius: radius.card,
    marginHorizontal: space.md,
    marginBottom: 10,
    padding: 15,
  },
  // marginStart, not marginLeft: the indent has to move to the right-hand side
  // in Arabic or a reply reads as a top-level comment.
  cardReply: { marginStart: space.xxl + space.md, backgroundColor: colors.card },

  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // The tappable pair inside the head. `flex: 1` so it takes the row's width
  // and leaves the ⋯ its own corner rather than overlapping it.
  headTap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  headText: { flex: 1 },
  handle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  meta: { color: colors.faint, fontSize: 12.5 },
  menuBtn: { paddingHorizontal: 4 },

  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.raise },
  avatarLetter: { alignItems: 'center', justifyContent: 'center' },
  avatarLetterText: { color: colors.yellow, fontWeight: '800', fontSize: 15 },

  translate: { color: colors.blue, fontSize: 13, fontWeight: '700', marginTop: 8 },
  // The failure is not red: a translation that did not arrive costs the reader
  // nothing they had, and shouting about it beside somebody's words is louder
  // than the thing that failed.
  translateFailed: { color: colors.dim, fontWeight: '600' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21, marginTop: 10, textAlign: 'left' },
  picture: { width: '100%', borderRadius: radius.card, marginTop: 10, backgroundColor: colors.panel },
  orphanReply: { color: colors.faint, fontSize: 12.5, marginTop: 8, fontStyle: 'italic', textAlign: 'left' },
  picturePlaceholder: { color: colors.dim, fontSize: 15, fontStyle: 'italic', marginTop: 10 },

  spoiler: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: radius.card,
    backgroundColor: colors.raise,
  },
  spoilerText: { color: colors.dim, fontSize: 13.5, flex: 1 },

  actions: { flexDirection: 'row', alignItems: 'center', gap: 24, marginTop: 14 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionCount: { color: colors.dim, fontSize: 14 },
  repliesLink: { color: colors.blue, fontSize: 13, fontWeight: '600' },
  mineDot: { marginStart: 'auto', width: 6, height: 6, borderRadius: 3, backgroundColor: colors.yellow },

  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingHorizontal: space.md,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
  },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    maxHeight: 240,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    textAlign: 'left',
  },
  inputBad: { borderWidth: 1, borderColor: colors.danger },
  overLength: { color: colors.danger, fontSize: 12.5 },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.4 },

  spoilerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  spoilerToggleOn: { backgroundColor: colors.yellow },
  spoilerToggleText: { color: colors.dim, fontSize: 12, fontWeight: '700' },

  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  replyBarText: { color: colors.dim, fontSize: 12.5, flex: 1 },

  gate: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl, gap: space.md },
  gateTitle: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  gateBody: { color: colors.dim, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  gateCta: { marginTop: space.sm, backgroundColor: colors.yellow, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 28 },
  gateCtaText: { color: colors.onYellow, fontSize: 16, fontWeight: '800' },

  empty: { alignItems: 'center', gap: 12, marginTop: 70, paddingHorizontal: 40 },
  emptyEmoji: { fontSize: 40 },
  emptyText: { color: colors.dim, fontSize: 15, textAlign: 'center' },
});
