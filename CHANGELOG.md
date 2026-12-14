# OpenTV — Changelog

A TV Time replacement: imports your TV Time GDPR export into on-device SQLite.
No account, no server, no ads.

Version history below is reconstructed from git; early releases predate detailed
commit history, so 1.0.0–1.1.1 are summarised from the initial commit and the
Play Console record rather than per-change.

| Version | Android versionCode | iOS build | Status |
|---|---|---|---|
| 2.5.8 | 185+ | 150 | **built 14 Dec 2026** — hotfix: a user still owed the notification ask (anyone forced up from below 2.0.0 who never answered it) opened on About with no way out; the root layout now sends them to the ask. The forced minimum went back to 1.1.9 the same day. From an email |
| 2.5.7 | 184+ | 149 | **built 13 Dec 2026** — movie stats: the 7-day card counts hours for every film (it summed the raw runtime, so films marked in the app read 0h), and a film's real runtime is fetched the moment it is marked watched, including films added from TheTVDB that the TMDB backfill never reached (they read ~1h40). From a Play review |
| 2.5.6 | — | 148 | **built 11 Dec 2026** — iOS only: `opentv://` links tapped while the app is running (widgets, shared links) open their screen again. Under the scene lifecycle React Native ignores the app-delegate URL path; SceneDelegate now hands links to RCTLinkingManager too |
| 2.5.5 | — | 147 | **11 Dec 2026** — iOS only, no app changes: carries new App Store subtitles and keywords (pt-BR, fr-FR, tr, id, plus the 17 locales staged 1 Dec), which Apple only accepts with a new version |
| 2.5.2 | (next) | 141 | **built 4 Dec 2026** — the year Wrapped as a story (30 languages), Save All in the background, a deleted film returns on a hand import, comments up to 10,000 characters, edit your own comments with the history visible, rewatches counted like Letterboxd with a dated log and their own Wrapped card, new share Post/Story, a chart that no longer flips, specials no longer keep a show watching, the film page banner collapses on scroll like a show's (137–140 uploaded; 139 submitted, to be replaced; 141 stops the banner shaking on films with a short About) |
| 2.2.3 | (next) | — | **3 Nov 2026** — Android only: a library with many pictures no longer freezes the app; backup pictures travel beside the ZIP |
| 2.2.2 | 140 | 111 | **2 Nov 2026** — the puzzle streak survives a wiped or new phone (server + backups); iOS 111 replaces 2.2.0 (110) in review |
| 2.2.1 | 135 | — | **2 Nov 2026** — Android only: the "imperative router is unavailable" crash (expo-router patch). iOS stays on 2.2.0 (110) |
| 2.2.0 | 134 | 110 | **1 Nov 2026** — Wrapped Save all, the puzzle's past months, iPhone Duo two panes (reviewed by Mahmood on the simulator), real film runtimes, puzzle results to the dashboard (106/130, 107/131, 108/132 and 109/133 were never released; 109/133 add the CommsUni partner terms, 110/134 the star fix) |
| 2.1.1 | 129 | 105 | **submitted 31 Oct 2026, both stores** (iOS 105 replaces 2.1.0 in review, Android on top of 2.1.0) — upright Emotion calendar, film and rewatch fixes for merged imports, Henrike's other fixes |
| 2.1.0 | 127 | 103 | **built 31 Oct 2026** — cover choosing fixed (live bug), TV Time badges, instant imports, Upcoming widget, the bell, free month dated for 1 December. |
| 2.0.2 | 116 | 97 | **built 25 Oct 2026** — Simkl import that works on a real backup (shows, anime, films, anime films as films, memos as notes, dropped archived), a clear message for Simkl's CSV |
| 2.0.1 | 113 | 96 | **built 25 Oct 2026** — iPhone Duo support (controls in the side strip, nothing under it or on the fold), Expo SDK 58, a wider profile on big screens, the ✎ writing page for private comments, and a Classic tab bar setting |
| 1.7.1 | 98 | 77 | **built 14 Oct 2026** — a fix release: IMDb import brings series and rated episodes (resolved by tt id on TheTVDB), not only films; email sign-up finishes joining (11 users were left without a handle since 4 Oct), no false "Backup hasn't worked" after iOS cuts an upload short, sync polls every 20 s, lists no longer show a series as its TheTVDB number, privacy copy that admits Backup/Sync store the history, developer messages no longer open the chat, Test Lab robots not counted |
| 1.7.0 | 96 | 74 | **built 12 Oct 2026** (AAB in ~/Downloads, iOS archive in Organizer) — the finished half of the 2.0.0 plan: stats names, iPad card grids, self-hosted sync without Plus, one phone publishes the profile, the Wrapped overlap, Moving from another phone?, server-managed templates, Your devices (cap of five), the GitHub APK, a yearly goal, Serializd import, and the empty-owner library fix. The daily puzzle and the social features stay in 2.0.0 |
| 1.6.8 | 95 | 73 | **released 12 Oct 2026, both stores** — Add your shows in three steps, Message the developer, the inbox back, OpenTV Backup that catches up on open and only starts sync once a copy has landed, Google Drive on the Android welcome |
| 1.6.7 | 84 | 68 | **submitted 7 Oct 2026, both stores** — creator codes only: "Have a code?" on the Plus screen (Apple's redeem sheet on iPhone; a half-price Play offer on Android, codes listed in RevenueCat) |
| 1.6.6 | 83 | 67 | **built 4 Oct 2026** — what's new dialog, translate on CommsUni comments, TV Time's comments are back (CommsUni: read, reply, share), banners you can move, resize and fade with your own GIF, the theme from your banner, username changes, Stremio sync, and Plus that always reaches the server |
| 1.6.5 | 63 | 48 | **built 1 Oct 2026** — Wrapped, rebuilt: fourteen cards that each appear only when the month can fill them, every title on a contact sheet, film types for a month of films |
| 1.6.4 | 62 | 47 | **built 29 Sep 2026** — it opens on iOS 27 again; an account that is not a profile, so a subscriber can back up without joining anything; IMDb and Letterboxd-format imports; share cards shaped for where they go; and a paying subscriber's backup path tested end to end |
| 1.6.3 | 60 | 45 | **released 21 Sep 2026** — staged rollout on Play, submitted to Apple. The three things the first stranger to review us found, then Siri, alternate film titles, episode ratings as a chart and a grid you can post, per-episode favourites the server had been throwing away, cloud backup to us or to your own server, your shows in a calendar of their own, Trakt and Simkl imports, and crash reports at last |
| 1.6.2 | 50 | 41 | **building 6 Sep 2026** — Wrapped redesigned, Jellyfin, "All aired", the feelings calendar as a profile block, self-hosting you can actually point the app at, Plus that ends when it ends, and the community asked for where the reason already is |
| 1.6.1 | 49 | 39 | **released 2 Sep 2026, both stores** — the films TV Time left out of your lists, the backups that were deleting them, and the games |
| 1.6.0 | 48 | 38 | **released — Play 31 Aug, App Store 1 Sep 2026** — the light theme, Memories, Plex, the handle guard |
| 1.5.1 | — | — | never shipped — the handle guard went into 1.6.0, the popcorn game into 1.6.1 |
| 1.5.0 | 46 | 37 | **released 30 Aug 2026, both stores** — shared lists, Plus, profile widgets, links, translation |
| 1.4.2 | — | 36 | **hotfix, 18 Aug 2026** — opening anybody's profile crashed |
| 1.4.1 | 44 | 35 | **released 18 Aug 2026** — Google Drive backup, and profile widgets shipped dark |
| 1.4.0 | 43 | 34 | **submitted 14 Aug 2026, both stores** — Wrapped, filters, private accounts |
| 1.3.2 | — | — | folded into 1.4.0 |
| 1.3.1 | 40 | 33 | **released 13 Aug 2026, both stores** — the community fixes below |
| 1.3.0 | 37 | 30 | **released 11 Aug 2026, both stores** — the community layer |
| 1.2.1 | — | — | **released 7 Aug 2026, both stores** — languages + the fixes below |
| 1.2.0 | 26 | 22 | **released 30 Jul 2026, both stores** — fixes + lists + sharing + iPad + TheTVDB as the metadata source |
| 1.1.9 | 21 | 21 | released 24 Jul 2026 (emergency photo rescue) |
| 1.1.8 | 20 | 20 | in review (20 Jul 2026) |
| 1.1.7 | 16 | 16 | released 18 Jul 2026 |
| 1.1.6 | 13, 14 | 14 | released 17 Jul 2026 |
| 1.1.5 | 11 | — | released 17 Jul 2026 |
| 1.1.0 | 3 | — | released 13 Jul 2026 |

---


## 2.5.4 — built 6 Dec 2026

- Profile shelves publish as diffs: the server (backend 1025583, deployed 6 Dec)
  writes only the rows that changed instead of deleting and re-inserting the
  whole shelf. The shelf rank is `recencyRank` (when, not position), so one
  watched episode changes one row; it was ~535K of ~640K rows written a day.
  `PUBLISH_REVISION` 10: every phone republishes once in the new shape.
- No in-app What's New (nothing visible changed); the store notes say only
  that the profile updates faster.
- A title held twice in the library (a rewatch kept as a second row) is
  published once, at its newest watch. Found by a local end-to-end run: on a
  Plus shelf past one 250-title chunk the two copies rewrote that row on every
  publish. Builds iOS 146 / Android 183 replace 145 / 182 (pulled from review).

## 2.5.3 — built 5 Dec 2026

- **A rewatch wears its mark on "Everything you watched".** The year Wrapped's
  poster heap now puts the yellow ↻ seal on every title rewatched that year, so a
  rewatched film (it counts in the year since 2.5.2) no longer reads as a first
  viewing. Same glyph as the rewatch card, tilted with its poster; in the saved
  image too. Mahmood spotted it on his own Wrapped (5 Dec). Then everywhere a
  film's poster appears: Top 5 films, Film of the year and the final card to post
  (one `RewatchMark`, from the titles rewatched that year).
- What's New repeats 2.5.2's story row, since most people come from 2.5.0.

## 2.5.2 — built 3 Dec 2026 (iOS 135)

- **Rewatches count, the Letterboxd way.** A film rewatched in a period is one of
  its films: its runtime in the hours, its day on the calendar, its place in the top
  lists. A Wrapped card of its own ("You couldn't stay away") with a seal on each
  poster counting that period's rewatches.
- **Every rewatch keeps its date.** New `movie_rewatches` log: written by every
  "+1 Rewatched", by a synced rewatch at the other device's time (episodes too), by
  the TV Time import from its per-event `rewatch` rows, once from the preserved
  export for existing libraries, and carried in backups. The film page lists the
  dates on a tap of the date or the ×N.
- **New share Post and Story** (Claude Design, "Floor"): the poster stays the hero,
  a black floor carries status, title, year, rating and a yellow rewatch seal.
  Watching is yellow, Watched and Tracked green.
- **Community ratings chart no longer flips** between two sources on open, and
  thin vote data is not drawn as a trend.
- **Specials never keep a show watching**: one rule (`show-status.ts`) everywhere;
  `PUBLISH_REVISION` 9.
- **The Wrapped opens on the year** while it is out, and the intro card arrives
  without an empty first frame.

- **The year Wrapped plays as a story.** Fourteen new full-screen cards from the
  Claude Design prototype (`components/wrapped/year-deck.tsx`), drawn on the
  design's own 430×932 frame and scaled to the phone: reels for the hours, a heap
  of every poster with the last thing watched on top, top fives, film of the year
  behind a drumroll, a heatmap of the year with the longest run lit, the watching
  type, and a poster to share. It advances by itself with music; a tap steps.
  Months get the same story bar and auto-advance around their existing cards.
- **In all 30 languages.** The sentences live in `wrappedYear.deck`; a line is split
  at its number so the count-up sits where that language puts it, and scripts that
  cannot take tight tracking (Arabic, Hebrew, Hindi, Thai, Japanese, Korean, Chinese)
  are set loose. Arabic and Hebrew mirror the whole card, right to left; only
  the digit tiles and Latin titles keep their own direction.
- **Save All works in the background.** A second, finished copy of each card is
  drawn off-screen and photographed there, so the story keeps playing and the
  button counts "3 / 14" instead of a sheet covering the screen.
- **Telling people.** A What's New row that opens the Wrapped, and the Profile
  banner comes back once for everybody (new key `wrappedSeenYear2`), in 30 languages.
- **A film deleted in the app comes back when its file is imported by hand**
  (Salman: 92 watched films in his Letterboxd file, 90 in the library, and a line
  blaming shared titles that was wrong). The deleted list still stops a silent
  repair; it no longer refuses the owner's own import.
- **Comments up to 10,000 characters** (2,000 before), and the writing box grows
  to twice the height. The server limit moved with it and must be deployed first.
- Tried and removed: guessing the hours and the #1 show (the chips took no
  touches on a phone, cause not found), and exporting the deck as a video.

## 2.4.9 — unreleased (code 29 Nov 2026, not built)

- **Follow a director, writer or producer.** A film's About tab now lists its
  Director, Writer and Producer, each tappable, and opens a page of that person's
  films in that role with a "you've watched X of Y" bar. It runs on TMDB, where
  the film detail already carries the crew — TheTVDB's crew is empty for most
  films outside the English-language mainstream, so an Arab or Gulf director's
  page would have been blank. Films only for now; TV crew is a later pass.


## 2.4.8 — unreleased (code 29 Nov 2026, not built)

A Kuwaiti film critic re-imported his Letterboxd file on 2.4.6 and "The Sniper"
(2009) was still the Hong Kong film, "Banana" (2009) still the 2010 one.

- **A Letterboxd film is the film its Letterboxd page names.** The page's TMDB id was
  asked only when the search found two films of one title and year; the Kuwaiti
  "The Sniper" is not on the search's first page, so the Hong Kong one was the only
  candidate and was taken as certain. Every Letterboxd film with a link now asks its
  page first (8 s timeout, 10 at a time, answer kept per link so a re-import asks
  nothing). A series page (a themoviedb.org/tv link) is no film id. No answer: the
  title search, as before.
- **The title search always adds the dated search** when the file gives a year, not
  only when the first page has no film of that year. Two same-title, same-year films
  and no page answer: the most-voted is a guess that fills an empty row and never
  replaces a film already linked.
- **Two films with one name in one file are two films.** Both "Banana"s (2009, 2010),
  or both 2009 "The Sniper"s, were one row (`movies.name` is the key) with one link
  and the later watch's year, which steered the search to the other film: the
  summary's "share a title with another film and were merged". A name with more than
  one year or more than one film link has its links resolved first, and the second
  film becomes "Banana (2010)", as TV Time's own twins do. Offline it still splits by
  year; two same-year films stay one row.
- **Re-importing repairs the rows already wrong** (the 2.4.6 relink, now also fixing the
  year from the file). Fix match and films added in the app are still never changed.
- **The TheTVDB fallback no longer loses non-Latin titles.** `pickMovieMatch` normalised
  with `[^a-z0-9]`, which deletes every Arabic (or CJK) letter, so an Arabic-only title
  collapsed to `""` and matched any other non-Latin film; it now folds the same way the
  TMDB matcher does. This is the path a film with no Letterboxd link falls to.
- **The single-file Letterboxd CSV gets the same treatment as the ZIP.** A one-file
  import (Title, Year, Letterboxd URI…) already matched by the link, but two films of one
  title still merged into one row; it now resolves twin links and splits them ("Banana
  (2010)") through the same `letterboxdNamer` the ZIP uses.

## 2.4.7 — planned (27 Nov 2026, plan only; build on Mahmood's "start")

**About 20 more languages.** The app has ten (en, ar, fr, it, es, pt-BR, pt-PT, de, tr, pl).
**Dutch first**: appletips.nl's article (27 Nov) and beeldnet.nl both list OpenTV, and
appletips named "not in Dutch" as the gap; Wesley was told it is "on the list for a coming
update", so tell him when it ships; he said he will "take a closer look" then.
**All twenty in one release (Mahmood, 28 Nov: "we will do it in the end, so why two
updates"):** nl, ja, ko, zh-Hant, ru, uk, sv, da, nb, fi, cs, hu, ro, el, he, id, vi, th,
hi, ca. Thirty languages after it.
- **Store pages for every new language, without App Store Connect or Play Console**:
  fastlane is set up (28 Nov; files in `our_tv_time/store/`, outside every repo). Write
  name, subtitle, description, keywords and What's New per locale there, then
  `fastlane deliver` (Apple) and `fastlane supply` (Play). What's New comes from the same
  `whatsNew.v247.*` strings the app shows. Nothing is submitted without Mahmood's word.
- `zh-Hans` waits for the China storefront decision (ChatGPT must be hidden there first;
  see the 21 Nov rejection), so it is not in this set.
- `he` is the second RTL locale after Arabic: check the mirrored layout, not just the strings.
- Each one is written as that language, not a word swap: plural categories from CLDR
  (ru/uk/cs/pl-style few/many; ja/ko/zh/th/vi/id have only `other`), Info.plist
  `CFBundleLocalizations`, the What's New entry, TheTVDB language codes in `tvdbLangOf`,
  `npm run i18n:types` after every file, and the store listings in both stores.

**Accessibility fixes from Sophie (Numérique Autrement, VoiceOver, 27 Nov).** She was told
these are noted for the next version, so tell her when it ships:
- **Reminder-time button**: VoiceOver gives no idea what it does or how to change it. Make it
  a list of choices (or at least an accessibilityHint explaining it) instead of a bare value.
- **Create / Save hidden by the keyboard** when making a list: the button sits under the
  keyboard, so it cannot be found. Keep it above the keyboard (or in the header).
- **Remove button inside a list** is read before the show and without its name. Label it
  "Remove <show title>" and put it after the title in the reading order.

## 2.4.6 — built 27 Nov 2026 (iOS 128), branch `2.4.6` (branch `2.4.6`)

- **European Portuguese (pt-PT), the tenth language** — asked by NETthings.pt, whose review of the app listed "Brazilian Portuguese only" as its one weakness. Written as Portugal's Portuguese (tu, ecrã, telemóvel, ficheiro, Definições), not a word swap of pt-BR. A phone set to pt-PT, or any non-Brazilian Portuguese region (pt-AO, pt-MZ…), now gets it instead of English; pt-BR is unchanged and bare `pt` still reads English. Synopses, names and biographies ask TheTVDB for `por` (Portugal) first and `pt` (Brazil) before English; dates and numbers use pt-PT.
- **VoiceOver users were locked out by the What's New sheet** (Sophie, Numérique Autrement, 26 Nov, on 2.4.4). The backdrop and the card were Pressables nested inside each other, and an accessible Pressable is one leaf to VoiceOver: ✕, the rows and "Got it" could not be reached, so a blind user could not get past the sheet into the app. The backdrop is now a hidden sibling, the card a plain View marked modal, every control a labelled button, and the two-finger Z closes it. The other modals already used that pattern; this one did not.
- **Back and close, checked screen by screen for VoiceOver** (same tester, "the button that goes back is not clearly announced"). Every drawn back/✕ was already a labelled button and every native back reads "Back"; two real gaps were left. Review movies opened as a native sheet with no close at all, so a screen reader had no way out: it now has the same labelled Close as every other sheet. The Tonight row's ✕ sat inside the row's own button, where VoiceOver cannot reach it: the row now names itself and offers Close as an action, like the profile banners.

Three things Salman (Arabic, Letterboxd import from before 2.4.5) reported.

- **Changing a film's watch date did nothing.** The film page sent Mark as… the
  title it shows ("الشريط"), and every Mark as… write looks the film up by its stored
  name. It now sends the stored name, and so does the local Comments archive. The
  film writes (watched, date, rewatch, stars, where watched) now change exactly one
  row: a name that is also another film's original title no longer moves both.
- **Films an older import matched wrongly stayed wrong.** "The Sniper" (2009) had the
  Hong Kong film, "Banana" (2009) the 2010 one: their poster, cast and names, so
  searching "موز" found the real film as not in the library. Importing the SAME
  Letterboxd file again now corrects them, when the new answer is certain (the
  Letterboxd page names the film, or exactly one film has that title and year).
  Watches, stars and notes stay; nothing is added twice; a film picked by hand in the
  app or with Fix match is never changed. Fix match itself now forgets the old film's
  TheTVDB id, names, runtime and release date, which it used to keep.
- **Some cast members on a film page could not be tapped.** Only performers TheTVDB
  listed for the film opened a page. Every named tile now opens one: a tap asks
  TheTVDB for exactly that name, opens the person when there is one, and says politely
  when there is not (all nine languages). Answers are kept for the session.

## 2.4.5 — submitted 25 Nov 2026 (iOS 127), branch `2.4.5`

- **Arabic films that share a title with a better-known film got the wrong film.**
  Reported by a podcaster from Oman, 24 Nov, after a Letterboxd import. Three causes:
  - "The Sniper" (2009): TMDB has a Hong Kong film and the Arabic one, both 2009, and
    the import always took the one with more votes. Now, when two films share the title
    and the year, the import reads the film's Letterboxd page (it names the TMDB id) and
    takes that one. With no Letterboxd link (or no answer), the most-voted film is
    taken only when it clearly dominates (20+ votes and ten times the next one);
    otherwise the film is imported unmatched for Fix match instead of guessed.
  - "Banana" (2009): a 2010 "Banana" was accepted as "a year either side" before the
    search for 2009 itself was ever made. An exact year now always beats a year off.
  - Search: "الشريط" showed the Kuwaiti "Negative" (2017) but opened the American one,
    because the library's "Negative" (2017) was found by name and year although its
    TMDB id was different. A different TMDB id is now a different film. Search also
    keeps two same-titled films apart when their ids differ.
- **"You've watched 2 of 4" on an actor's page.** A small card with a thin bar counts the
  films you've watched and the shows you've started among their credits. Hidden when it
  would say 0.
- **Google Play warning fixed.** The app no longer claims to need a portrait screen
  (`android.hardware.screen.portrait` is now optional), so no devices are filtered out.
- **Your Plex / Jellyfin library on show pages.** A show you hold on a connected server
  says "In your library · 8 of 10 episodes · Plex" under Where to watch; tap to open it there.
- **A small server icon in search** next to films and shows your server holds. Matched by
  TMDB / TheTVDB id, never by title; nothing happens if you never connected a server.
- **A film's cast now opens the actor's page.** Tapping someone in a film's Cast did nothing;
  only show pages linked to people. Tiles are matched to TheTVDB's performer by name and
  open the same page (with "You've watched X of Y"); someone TheTVDB doesn't list stays a
  plain tile. Asked by the same podcaster (Letterboxd's actor pages).
- **Every credit on an actor's page opens.** Films were listed but could not be tapped
  (only shows could); a film now opens its page by its TheTVDB id, as search does.
- **Refresh show info** in a show's ⋯ menu: re-downloads just that show's episodes and art,
  instead of Settings → Refresh all metadata. Keeps what you have if the fetch fails.

## 2.4.4 — the next update (planned 22 Nov 2026; code done 23 Nov, branch `2.4.4`)

- **ChatGPT hidden in China, then China back on the App Store.** On 21 Nov Apple rejected
  2.4.3 (125) under Guideline 5. The store description names ChatGPT, which China bans.
  China mainland was removed from Availability and the same build was resubmitted.
  To return:
  - The app reads the storefront country (StoreKit `Storefront.countryCode`, or
    RevenueCat's). When it is `CHN`, it hides the "Claude & ChatGPT" setting and every
    ChatGPT string.
  - Store metadata is per language, not per country. The China storefront falls back
    to English, which names ChatGPT, so it also needs a zh-Hans listing without
    ChatGPT.
  - The Review Notes say the feature is off in China.
  - Then tick China mainland again.
- **DONE (23 Nov, code): the Settings row is hidden on the China storefront.** RevenueCat's
  `getStorefront()` is stored in meta `storefront` at launch; `assistantsBlocked()` (pure.ts)
  hides "Claude & ChatGPT" for `CHN`/`CN`. Unknown storefront → shown. STILL TO DO in App
  Store Connect: zh-Hans listing without ChatGPT, Review Notes, re-tick China mainland.
- **DONE (23 Nov): `airedSinceFetch()` (pure.ts) in `showMetaIsStale`** — stale when an
  episode aired after `fetchedAt`, or the newest season is a lone untitled placeholder
  more than 2 days old. The Shows tab's stale pass picks it up. Tests: `release-244.test.ts`.
- **New episodes that drop all at once show up sooner.** Reported on Discord on 21 Nov:
  Campus Diaries S2 showed 1 of 10 episodes.
  - TheTVDB and TMDB both had all 10, aired 18 Nov. The phone had cached the show while
    S2 was a single nameless placeholder.
  - Running shows only refetch after 7 days (`STALE_RUNNING_MS`).
  - Fix: a show is also stale when an episode's air date has passed since `fetchedAt`,
    or when the newest season looks like a placeholder (one untitled episode).
  - Maybe: a per-show refresh. Today the only manual path is Settings → Advanced →
    Refresh all metadata, which refetches everything.

- **DONE (23 Nov, code): "In your library · Plex ›" on film and episode pages.** Asked by
  @josephprather58 (Plus, 23 Nov, support chat). `my-library.ts` reads every film (TMDB
  id), show (TheTVDB id) and episode from the connected Plex servers and Jellyfin, once a
  day after the launch sync (forced by the Sync button), into `library_items` (no _dirty
  trigger: a cache, not user data). A source is only replaced when its read finished.
  Disconnect clears it. Tap opens app.plex.tv or the Jellyfin web client. NOT YET: search
  badge, show-page count. Device test with a real Plex + Jellyfin pending — unverified:
  `includeGuids=1` on `/library/all`.
- **DONE (24 Nov): the Plus screen names Claude & ChatGPT** ("Ask Claude or ChatGPT about what
  you watched", nine languages, `plus.benefit.assistants`). The Settings row shipped in 2.3.0 but
  the paywall never listed it. Hidden on the China storefront with the row (`assistantsBlocked`).
- **Device-tested 24 Nov on Mahmood's iPhone (dev build + Metro):** list from somebody's Lists opens
  on top ✅; Campus Diaries S2 shows 10/10 ✅; Claude & ChatGPT row still shown outside China ✅.
- **DONE (23 Nov): a list opened from somebody's Lists now opens on top.** `user-lists`
  was a modal and `list/[id]` a card (since 2.0.1), so on iOS the list opened UNDER the
  Lists sheet. `user-lists` is now a card like its siblings. Device test pending.

## 2.4.3 — shared lists gain tracking ("Watching together" folded in), branch `shared-tracking` (16 Nov 2026)

2.4.3 never shipped, so this rides in it (no version bump). Spec:
`docs/superpowers/specs/2026-11-16-shared-lists-tracking-design.md`; plan beside it.
Needs the backend `2.4.4` branch deployed with migration 0076 **before** this app ships
(it also works against the old server: no `refs` → the 2.4.2 together-only path).

- **One feature.** Every shared list holds films and shows. Films: ticks and "N of M".
  Shows, for members who turn on **"Show which episode I'm on"** (off by default, asked
  once per list, the answer kept on the server): each one's furthest episode, who's
  ahead, and "Mark it for both of us" among the opted-in. Nothing is sent for a list
  you have not opted in to; turning it off deletes your positions there.
- **Add to shared list** from a show's or film's ⋯ (`/add-to-list?shared=1`): one or
  more of your shared lists, or New shared list with the title in it. "Watch together"
  is gone from the ⋯ and from Lists.
- **In your shared lists**: a band on the show and film About tabs, in the franchise
  card (`components/poster-band.tsx`, which the franchise band now uses too).
- Show-page strip: one row per shared list where you and somebody else share your
  episode, named after the list. Profile block "Watching with friends", same rule.
- Lists is the only home: every shared list under Shared with friends; `/together`
  redirects to Lists (`?join=1` → the join box); Profile ⋯ "Join a shared list".
- The shared list screen: one layout; the one-time opt-in card and the switch; the
  owner can rename (a former together arrives named after its show, " +N" for more).
- One limit (server): your first shared list is free across both old kinds, up to 5
  people (20 with Plus); no per-show limit.
- What's New: a 2.4.3 row after Black Friday. Copy in all nine languages.

## Later — studio and director pages (idea, 25 Nov 2026, not scheduled)

- **A studio page, like the actor page.** Found by accident on 25 Nov: after
  Wolfwalkers, the only way to learn that Song of the Sea is the same studio was to
  ask. A film page shows its studio ("Cartoon Saloon"); tapping it opens every film
  from that studio, with "You've watched 1 of 6" like the actor card. Same idea for
  the director (Tomm Moore). Check what TheTVDB's movie record carries for
  companies and directors before choosing a source (the person page already uses
  TheTVDB people ids). Not before Mahmood says when.
- **Director, writer and producer on a film's and a show's About** (asked by Salman,
  25 Nov: "the actor idea works for the whole crew, I follow directors and
  producers"). A line under Cast: "Director: Tomm Moore · Writer: … · Producer: …",
  each name opening the same person page with "You've watched X of Y". Small: TheTVDB
  already sends the crew with each film and show (every person carries a type), the
  person page already works for anyone, so it is a filter, one row on two pages and
  the role names in nine languages. To decide: what the person page shows next to a
  credit for someone who both acts and directs (e.g. Clint Eastwood), "Director" or
  the character. Planned for the next update; build only on Mahmood's "start".

## Later — close the backend, publish `opentv-core` (decided 6 Nov 2026, not started)

Mahmood: the full server should not stay public ("anyone can take it and make his own
app"). The app and the website stay open source; the server becomes closed; a new public
repo `opentv-core` (AGPL) holds what self-hosting needs. Do it later, on his go.
- **In the core:** email sign-in (auto-confirmed without mail), optional Google/Apple,
  sessions + renewal + revoke, `/v1/me` (everyone Plus), backup + backup pictures, Sync +
  devices, account deletion, puzzle streak (`/v1/puzzle/played`), `/v1/links` health
  check, and a new `GET /v1/info` saying the server is core-only.
- **One implementation:** the closed server imports `opentv-core` as a package and adds
  community, CommsUni, MCP, moderation and admin on top. Never two copies of sync/auth.
- **App:** on a core-only server, hide community, comments, profiles, lists, rooms,
  Watch together and MCP instead of erroring.
- **Self-hosters:** the core opens their existing database as is (extra tables ignored);
  rewrite `SELF-HOSTING.md` (no community on a self-hosted server). The 2.5.0 website
  runs against the core too.
- **Order:** core public and working → app update shipped → site/`llms.txt`/sponsor/
  "open source" article/AlternativeTo wording updated → only then `OpenTv-backend` private.
- **Know going in:** 303 clones in 14 days (6 Nov), so old AGPL copies stay out there;
  the table's 🏠 column may drop from Full to Partial (−0.5). Ask facc whether the
  CommsUni integration code may be public meanwhile. Git history scanned 6 Nov with
  gitleaks: no secrets (only the public Firebase and Nuvio publishable keys).
- Size: 4–6 days.

## 2.4.1 — BUILT 12 Nov on branch `2.4.1` (both repos); server DEPLOYED 12 Nov (Worker 37232f8d, migration 0074; D1 bookmark before it: `000036a3-00000012-00005121-24f35ad4ae0e24b431aa2878da5ef3fe`)

All items below are built and committed unless marked. Website (privacy line + `/@*` redirect) edited, NOT deployed. Rating prompt: once per 120 days (522ac3e9).

- **A private profile hides its comments too** (Mahmood, 12 Nov). Today `is_private`
  hides only the profile (library, stats, lists: `maySeeDetail` in
  `backend/src/routes/profiles.ts`); `routes/comments.ts` has no privacy check, so a
  private member's comments still show under every episode and show, with their name.
  A member asked about it on 12 Nov. Wanted: when private, their comments are gone from
  show and episode threads for everyone except themselves and accepted followers.
  Open before building:
  - replies to a hidden comment: hide the whole branch, or keep the replies under a
    "comment from a private account" placeholder;
  - the comment counts and likes on a thread: count hidden comments or not;
  - the friends feed already respects follows, so it needs no change;
  - the toggle's subtitle in Settings must say comments are included (all locales);
  - privacy page (`docs/privacy.html`) wording.
- **PULLED FROM 2.4.1 (13 Nov, Mahmood on TestFlight 119):** the rail looked out of place in the Feed (not TV Time) and TMDB `similar` gave poor picks (Avatar: Seven Havens → KO One, a Thai drama, a Chinese anime). Next time: a "FOR YOU" section in Discover in the app's section style, from TMDB `recommendations`, not `similar`. The pure module (`library-suggestions.ts`) and `suggestionSeedFacts` stay for that. Also 13 Nov: the Feed appears all at once (no progressive cards; puzzle card read on first render).
- **Suggestions from your library, worked out on the phone** (Mahmood, 12 Nov; try it and
  judge on a device before keeping it). A member asked whether "recommended for you"
  uses tracking data; today nothing is personal. Never server-side (no collaborative
  filtering: it would need everyone's history on the server).
  - Seeds: 5–10 library shows (recently watched, rated 4–5, finished), rotated daily,
    stable within a day. Candidates: each seed's TMDB `meta.similar` (already cached,
    no new requests), ranked by how many seeds name them, minus anything in the library.
    Show the top ~10. Shows only at first (`similar` exists only for shows).
  - Where: one horizontal rail in Explore → Feed, under the Guess-the-show card, above
    the trending cards. Works offline. Title "Because you watched X" when one seed
    dominates, otherwise "Suggested from your library". Hidden when there are too few
    seeds/candidates (never an empty rail).
  - Computed once and cached, not on every render (the CommentsList lesson).
  - Settings switch "Suggestions from my library", ON by default, subtitle "Picked on your
    phone from the shows you've watched. Nothing is sent anywhere." All locales.
  - No "Not interested" per title in v1; add only if asked.
- **Discover's "match scores" wording is wrong.** `explore.discoverCaption` says "with
  match scores", but the yellow % on each card is TMDB's public rating
  (`discover-more.tsx`), the same for everyone. It reads as personal and may be why the
  member asked. Reword to e.g. "Browse this week's trending shows and movies, with their
  TMDB rating." in all locales. Maybe give the near-empty Discover tab some content too.
- **BUG: a big blank band under the header on iOS before 26, still in 2.4.0** (u/AnonP_Alt,
  iPhone X, 12 Nov, screenshots: Lists, Shows → all shows grid, "and on other screens").
  2.4.0 only painted the bar (`NavHeader` headerStyle for iOS < 26); the gap is a second
  thing. Lead: `Screen` (`ui.tsx`) pads `headerHeight` on every iOS because iOS 26 draws
  glass OVER the content, but on 16–18 the bar is opaque and the page already starts below
  it (the same reason Android got 0 on 31 Oct). So iOS < 26 likely gets the header height
  twice; the Lists screenshot shows content clipped at the band's bottom edge, which fits.
  Fix: treat iOS < 26 like Android there. VERIFY FIRST: no iOS < 26 simulator runtime is
  installed (only 26.5, 27.0, 27.1); download iOS 18 in Xcode → Settings → Components.
- **The floating FILTERS button disappears on dark posters** (u/AnonP_Alt, 12 Nov: "it must
  be clear and separate from the background whatever the picture"). A dark pill over the
  poster grid (`shows.tsx`, `all-shows.tsx`, `everything.tsx`). Give it an outline/shadow
  that holds on any poster, in both themes.
- **Empty Watch List: the margin around the grey card** (u/AnonP_Alt, 12 Nov, Movies → Watch
  List: "the margin around the middle area is still the same"). The 9 Nov fix put the empty
  state on the page background, but `EmptyState`'s 12 pt margin still frames a grey card
  inside the page. Decide with Mahmood: drop the card (illustration on the page itself) or
  run it edge to edge. Check Shows → Watch List empty too (he asked).

- **BUILT (12 Nov): a Watching together holds several shows** (u/Possibility-Wooden on
  r/iPhoneduoapp: "we have a number of shows we watch together"; Mahmood). One invite and
  one "Mark it for both of us" for all of them, instead of one together per show.
  - "Add a show" inside a together (shows from your library only). Each show is a row with
    everybody's episode and the ahead/behind line; long-press to remove (never the last).
  - Free: as many shows as people in it, up to 5 (the old "one free each", under one
    invite). Past that the OWNER's Plus; a member is told whose. Nothing locks on a lapse.
  - The owner leaving a list or together others are in hands it to the longest-standing
    member instead of deleting it for everyone ("Leave", saying who keeps it).
  - Server (backend `2.4.1`, NOT DEPLOYED): POST/DELETE items on a together, hand-over on
    DELETE, migration 0074 `created_by` (the free cap counts the starter, so a hand-over
    neither refunds them nor spends the heir's). Phone: `community-together.ts` keeps one
    entry per show, catch-up and publishing per show. 9 locales.
  - Old phones keep working: they file a several-show together under its first show.
  - Tested: 29-case end-to-end run against a local Worker (all pass; one bug found and fixed:
    a show already in it at the cap answered `plus_required`). NOT yet seen on a device.
- **Ranked share pictures** (Mahmood, 12 Nov; seen in Movie Paradise's "Best Egyptian
  Miniseries" image: a 5×5 poster grid, a number badge under each, the link at the foot).
  - A **"Numbers" switch** on the "Share shows and films" picture: 1, 2, 3… on each poster,
    in the order picked.
  - **"Share as picture" on any list.** It takes the list's title and its own order as is
    (the order the owner dragged IS the ranking); nothing to pick again.
  - The foot of every share picture carries the OT logo and **theopentv.com/@username**
    (only when "show my username" is on). That page ALREADY EXISTS: the Worker serves it
    (`backend/src/routes/web.ts`, route `theopentv.com/@*`), private profiles show only
    their name.

## 2.5.0 — the website (planned 6 Nov 2026, not started; build on Mahmood's go)

OpenTV in the browser for Plus members at `app.theopentv.com`: the app's own code built
for web, one more Sync device, no watch tables on the server.
- Design (43 screens): `design/web-2.5.0/screens/`, canvas `design/web-2.5.0/opentv-web-design-v2.html`.
- Spec: `docs/superpowers/specs/2026-11-06-web-2.5.0-design.md`.
- Plan 1 (spikes + foundation, 10 tasks): `docs/superpowers/plans/2026-11-06-web-2.5.0-plan-1-foundation.md`.
  Plan 2 (the screens) is written after the spikes report.
- Execution: subagent per task + reviewer (recommended), branch `2.5.0-web` in both repos.
- Open source like the app and the backend: the website is the same public code.
- **Public profile page `theopentv.com/@username`** — ALREADY LIVE (found 12 Nov: the Worker
  serves it from `routes/web.ts`; favourites, lists, Simple view, private = name only).
  What is left of this item is checking it against the points below. (Mahmood, 12 Nov). Not part of the
  Plus app: free and open to anyone, no account and no app needed, so a person who sees
  a share picture on Reddit/Instagram can open the link. Read only, the same as opening
  that profile in the app (shelves, favourites, lists, stats), drawn from what the member
  already publishes, through the same profile template so the two cannot drift. A private
  profile has no page. A "Get OpenTV" button. Ticking, adding and editing stay in the
  Plus website (your own library, through Sync). Viewing is free, editing is Plus.

## 2.4.0 — the next update (planned 6 Nov 2026, not started; the website moves to after it)

- **Where each member's library came from, in the dashboard** (Mahmood, 8 Nov). The phone
  records the import source when it imports: `tvtime`, `simkl`, `trakt`, `letterboxd`,
  `imdb`, `serializd`, `extension_csv` (the browser-extension CSVs) or `fresh`, and sends that
  one word with a call it already makes (members only; no new request). A library imported
  before the update reports on its first open after it (`importedTvTimeExport` from 2.3.2
  answers TV Time; the rest from what the importer can still tell). Backend: one column on
  `profiles`, shown next to each name in the dashboard with a count per source. Where you came
  from, never what you watch, so it fits "shape, never content"; one sentence in privacy.html.
  Why: knowing TV Time vs other sources for marketing, and catching bugs that hit one source
  (the 2.3.2 banner hit everyone who was not a TV Time import).

- **BUG: a slow scroll on Explore opens a title** (reported by u/AnonP_Alt, 9 Nov, with a
  screen recording: scrolling the Feed slowly, finger ending on the Nocturne card, opened it).
  Since 2.2.2 (`ba953610`, 31 Oct; same change in `c37eb84c` for the profile, and on
  `show/[id].tsx`) the page ScrollViews carry `disableScrollViewPanResponder`, so a starting
  scroll no longer takes the JS responder from the Pressable under the finger, and a short,
  slow drag ends inside its press rect and fires `onPress`. Keep the prop (it fixes "a gliding
  rail freezes the next one"); instead ignore a press when the page was dragging: track
  `onScrollBeginDrag` / momentum end in one shared place in `ui.tsx` and check it in the card
  and poster presses. Test on a phone: slow short scroll starting on a card must not open it;
  a plain tap must; rails must still not freeze. Check Explore, profile and show pages.

- **BUG: Shows Watch List empty state has no visible card** (u/AnonP_Alt, 9 Nov). All four
  empty states use `EmptyState` (`ui.tsx`: panel-grey card, 12 pt margin, 24 pt padding), but
  the Watch List FlatList sets `backgroundColor: colors.panel` (TV Time: black cards on a grey
  page), so the grey card sits on a grey page and its edges vanish. Fix: when `rows.length ===
  0`, use the black page background so it matches Shows Upcoming and both Movies tabs.

- **BUG: the keyboard covers the name field at setup** (u/AnonP_Alt, iPhone X, 10 Nov).
  `setup-profile.tsx` is a fixed column (title, sub, avatar, `autoFocus` TextInput, Start
  tracking button) with no keyboard handling, so on an 812 pt phone the keyboard covers the
  field and hides the button entirely: a new user's first step. Fix: handle the keyboard the way
  `email-sign-in.tsx` / `set-password.tsx` already do (scroll with
  `automaticallyAdjustKeyboardInsets`, or KeyboardAvoidingView) so field and button sit above it.

- **BUG: a show opened from search Recent never loads** (u/AnonP_Alt, 10 Nov, screen
  recording: Better Call Saul from Recent → "Couldn't load this show — check your connection";
  the same show from the results opens). `search.tsx` `open()` calls `rememberSearch` BEFORE
  resolving a TMDB-only result's TheTVDB id, with `value: String(item.tvdbId ?? item.name)`, so
  a TMDB-fallback show is saved under its NAME, and Recent pushes `/show/<name>`. Fix: remember
  after `tvdbIdFor` with the resolved id; and in the Recent tap, a non-numeric show value with a
  `tmdbId` resolves through `tvdbIdFor` first (heals rows already saved).

- **Search: sort by popularity, not exact name** (u/AnonP_Alt, 10 Nov: "Better" puts the 2023
  show "Better" above Better Call Saul; TV Time sorted by popularity). TheTVDB `/search` returns
  no popularity field and its own order is poor (Better Call Saul is not in its top 8 for
  "Better"); our `rankByQuery` (`pure.ts`) then lifts exact > starts-with. TMDB's results carry
  `popularity` (Better Call Saul 95.4, Better 2.8) and `searchCatalog` already fetches both in
  parallel. Fix: give each TheTVDB row the popularity of the TMDB row with the same
  kind+title+year, sort by it, exact name only as a tie-break; rows TMDB does not know keep
  their order at the end. No extra request.

- **BUG: the Add Show bar covers the end of a show page** (u/AnonP_Alt, 10 Nov: S01E08 hidden
  under it). `show/[id].tsx`: the yellow bar is absolute (~80 pt with the inset) but the About
  and Episodes ScrollViews keep `paddingBottom: 24`. The movie page already adds `+ 80` when not
  in the library (`movie/[name].tsx` ~1083). Fix: the same `+ (dbShow ? 0 : 80)` on both tabs.

- **BUG (lead, test first): white header band and a big top gap on iOS before 26**
  (u/AnonP_Alt, iPhone X on iOS 16: Settings, About, actor pages; the actor page's name is cut
  off under it). `NavHeader` (`ui.tsx`) sets `headerStyle.backgroundColor` on Android only
  ("iOS keeps its glass header and draws no background"), which is true from iOS 26 (Liquid
  Glass) but not on 16–18, where the native bar is solid and painted by iOS. Fix: give iOS < 26
  the same `headerStyle: { backgroundColor: colors.bg }` as Android. Verify on an iOS 16 or 18
  simulator before shipping; iOS 26 must keep its glass.

- **BUG: About flashes on the first launch** (u/AnonP_Alt, 10 Nov, screen recording: About
  "Version 2.3.2 / Your privacy" for ~0.5 s, then Welcome). With `(tabs)` behind the onboarded
  guard, expo-router falls back to the first route by file name, `about.tsx`; the 2.0.1 fix in
  `_layout.tsx` redirects with `router.replace('/welcome')` in an effect, which runs after paint.
  Fix: keep the splash up (or render nothing) until the first segment is a pre-onboarding route,
  so About is never drawn.

- **BUG: the Cards layout drawing overflows on 375 pt phones** (u/AnonP_Alt, iPhone X).
  `layout-picker.tsx` `artTile` is `width: '47%'` with `gap: 5`; two fit only when 6% of the
  inner width ≥ 5 pt (≈ 83 pt). At 375 pt the inner width is ≈ 81 pt, so the four tiles stack
  into one column twice the 56 pt box and stick out over "PROFILE LAYOUT". Fix: `flexGrow: 1,
  flexBasis: '40%'` so there are always two per row.

- **BUG: film rows on the actor page misalign the years** (u/AnonP_Alt, 10 Nov). In
  `person/[id].tsx` `CreditRow`, films are not openable so they get no chevron (on purpose), but
  nothing keeps its 16 pt, so a film's year sits further right than a series'. Fix: an empty
  16 pt view where the chevron would be. (Open question for Mahmood: should films open the movie
  page by name and get the chevron too?)

- **BUG: white corners during every swipe back on iOS** (Mahmood, 11 Nov, screen recording:
  Lists, Favourite shows, Shows, all of them; his phone is in DARK mode). iOS 26 rounds and
  shrinks the page being swiped away and moves the one behind it, and the stack's own
  container shows at the corners and edges. No `ThemeProvider` was ever given, so React
  Navigation painted that container in its LIGHT default, `rgb(242,242,242)`, whatever the
  app theme. (A first try with `expo-system-ui` did nothing: that is a different layer.)
  Fix (on branch 2.4.0): the root Stack in `_layout.tsx` is wrapped in a `ThemeProvider`
  whose `background`/`card` are `colors.bg`, Dark or Default base by `appliedLight()`, so it
  follows the theme (a theme change restarts the app). Keep the swipe itself: Mahmood likes
  it. Test on the phone with a dev build.

- **Thanks:** credit AnonP-Alt (github.com/AnonP-Alt) for the ten reports above in this
  release's App Store and Play notes (one short line, Play has 500 characters per language) and
  in a Thanks section of the GitHub README. Not his email.

- **Share shows and movies together, from the profile's ⋯ menu** (Mahmood, 8 Nov). Today
  `share-favorites.tsx` makes one picture from ONE type's favourites (top N preselected, tap
  to change, only counts that tile). The ask: one picture that mixes shows and movies, picked
  from the whole library, not only favourites. Reuse that screen (same tiling counts, posters
  without titles, same share sheet): add a Shows / Movies switch in its picker so a pick from
  each lands on the same card, and start it from the profile ⋯ menu's Share. No new card
  layout and nothing sent to the server: the picture is built on the phone.

- **The first Watching together is free** (Mahmood, 11 Nov). Today starting one is Plus every
  time (D11). New rule, the same as shared lists: each person starts ONE free, counted on its
  own (a free together does not use up the free shared list, or the other way round); joining
  stays free. Shows only: a film has no episodes, and a shared list already ticks films. Why:
  u/Possibility-Wooden (r/iPhoneduoapp, 11 Nov) asked exactly this for him and his wife, and
  every together brings a second person into the app; the paywall then comes at the second
  show, after they've used it. Order matters:
  1. **Server first** (`backend/src/routes/shared-lists.ts` ~206): count the person's
     non-deleted `kind = 'together'` lists; ≥ 1 and not Plus → `plus_required`, like the
     `FREE_OWNED_LISTS` block below it. Safe for old apps, which still gate on their side.
     Update `test/together.test.ts` ("always Plus") → first succeeds, second is
     `plus_required`, a Plus user can start several.
  2. **App**: drop the local `requirePlus('together')` in `community-together.ts:248` and
     `together/index.tsx:74`; let the server decide and open the paywall on
     `plus_required`, as `shared/create.tsx` does. The "· Plus" labels (`startPlus`,
     `pickStartPlus`) show only when the person already has a together and no Plus.
  3. **Words**: the Plus description on the site (`landing-build/src/*.html`, "Adds Watch
     together…") → "unlimited Watch together", and the same in the paywall and store
     text if they list it. All six app languages / nine site languages.
  **Deleting does NOT give the free one back** (Mahmood, 11 Nov: otherwise delete, start the
  next show, repeat, and it's free for ever). Lists are soft-deleted (`deleted_at`, the row
  stays), so the count includes deleted togethers. The only ones that don't count: a
  together nobody else ever joined, so picking the wrong show by mistake doesn't cost the
  free one, and the trick would need a friend to re-join every time. A new account gets a new
  free one; accepted.
  **The same rule for ordinary shared lists** (Mahmood, 11 Nov): today their count
  (`shared-lists.ts` ~220) has `deleted_at IS NULL`, so delete-and-restart is free there too.
  Both counts become "lists this person started that somebody else joined, deleted or not".
  "Somebody joined" can't be read from `shared_list_members`, because a member who LEAVES is
  hard-deleted from it (~716), so join, leave, delete would slip through. Add one column,
  `shared_lists.was_shared INTEGER NOT NULL DEFAULT 0`, set to 1 on the first non-owner join
  (~304) and never cleared, and count on it. Backfill at migration: 1 where a non-owner
  member row exists today. Existing users keep what they have; the rule only bites the next
  create.

- **Watching together: "Mark it for both of us"** (Mahmood, 11 Nov; same Reddit couple: "only
  one of us has our phone… if we do it independently it would lead to chaos"). Today each
  member's position is their own. New opt-in per together: when EVERY member has it on, a
  phone that opens the together (or the app) and finds a member further ahead marks the
  episodes up to that position in its OWN library, dated by that member's `updated_at`.
  No new table and no history on the server: it reuses the existing per-member cursor in
  `shared_list_positions`. Rules: forward only (an un-mark never un-marks the other phone);
  needs every member's yes, because it writes into somebody else's library; no push, it
  applies on open (D12). For a couple who want ONE library for everything, Google Drive
  sync already does that (free, since 2.0.1); this is for people who keep their own
  libraries but watch one show together.

Bringing back TV Time behaviour, one item at a time as Mahmood names them.

- **Continue tracking moves on by itself.** On a show's Episodes tab, ticking the
  ✓ on the card should slide the rail to the next episode, as TV Time did. Today
  the card just turns watched and stays put; the rail only jumps when you press ↻
  (`show/[id].tsx` ~1711, `scrollToIndex` to `carouselStart`). Fix: after a
  mark from the rail, scroll to the new first unwatched card. Do NOT move it when
  un-marking, or when the tick was on a card ahead of the next one (peeking).

### TV Time behaviour research (6 Nov) — candidates, Mahmood picks

Sources, all in `design/referance/tvtime-behaviour/`: `official.md` (133 facts,
TV Time's own help centre/blog/release notes via Wayback), `users.md` (~110 facts
from ~1,000 r/TVTime posts 2019–2026 + YouTube), `local-vs-opentv.md` (52
screenshots vs our code: 137 same, 50 different, 25 missing).

Already the same as TV Time (checked in code, don't redo): "Mark previous
episodes?" with "Never for this show"; pick a watch date (`mark-as.tsx`); spoiler
gate on film comments; badges imported and drawn.

**Most loved, and we lack it**
1. Swipe RIGHT on a Watch List row = mark watched, next episode slides in
   (official since 7.0). Swipe LEFT = Watch Later / Stop watching. No swipe rows
   exist anywhere in the app today.
2. Continue tracking rail advances after ✓ (above).
3. Long-press on a row for a context menu (9.8).
4. Upcoming scrolls back into past releases, a season drop collapsed to one
   entry with an arrow. Verify ours.
5. Watch Next capped at 10 shows (`shows.tsx:202`): TV Time had no cap.
6. PREMIERE tag on Watch Next / Upcoming cards.

**Visible gaps from the screenshots**
7. Comment counts on the COMMENTS pills (episode, film, show).
8. Sort on a title's comments (TV Time: "Most relevant"; users hated newest-first).
9. Where to watch pills that open the service.
10. Dead "SORT BY" labels on lists, favourites, my comments.
11. Movies Upcoming grouped by release date, plus a grid/list toggle.
12. Show page air time ("Sat | 12:30 AM"), not just the weekday.
13. Settings → Upcoming (filter networks, hide watched).
14. Following: search box + "FOLLOWS YOU".
15. Help center row goes nowhere; lists have no Share.

**Don't copy (users hated it)**: the favourite-character pop-up after every
check; rewatches that never come back to Watch Next (verify ours does);
newest-first comments.

---


## 2.3.2 — the banner that never went away (8 Nov)

Fixes only, from main. Nothing from the `2.5.0-web` branch.

- **"Finish upgrading your library" only for people who imported a TV Time export** (Rutger by
  email, @bari in-app, 7–8 Nov). Every import marks the library `imported`, but only a TV Time
  export is kept as the original, so after Letterboxd, Trakt, Simkl, IMDb or the
  browser-extension CSVs the banner asked for ever for a file that person never had. The
  importer now records `importedTvTimeExport`; older libraries are recognised by TV Time's own
  user id (`tvtimeUserId`, never the '0' an OpenTV backup writes). `needsTvTimeOriginal` in
  pure.ts, tested.
- **Puzzle archive: today's row fades in too** (b33d48a) — 2.3.1 faded past days only.
- **Filters show every chip** (Mahmood, 8 Nov). Genres and the other long groups stopped at 12
  behind "Show more"; in a filter sheet that is one more tap to find what you came for.
- **Shows: the sort and grid buttons stay on screen after switching to the grid** (Mahmood, 8 Nov).
  The list sits scrolled past the watched history and the grid kept that offset, so the row with
  both buttons went above the screen. A switch now goes back to the top and re-anchors.
- Version 2.3.2, iOS 117, Android 151 (150 built from the same code, resubmitted as 151). iOS 116 was uploaded before the grid fix and
  is unused. No What's New row (fixes only).


## 2.3.1 — two fixes on top of 2.3.0 (7 Nov)

Branch `2.3.1`, cut from main (= the 2.3.0 that shipped). Nothing else in it.

- **Profile: the bell and ⋯ can't vanish any more** (L8X, Android, 7 Nov). Arranging the
  profile let you remove the invisible `extra` block, which is what sets the Profile tab's
  header — so the bell and the ⋯ (the only way into Settings) went with it, for good. It can't
  be removed now, and a layout that lost it gets it back on the next read, so L8X is fixed by
  updating. L8X was the only one of 10 published layouts without it.
- **VoiceOver says Back** (Sophie, 2 Nov). iOS names a native back button after the screen
  behind, and ours are untitled or "(tabs)". Every native back now carries "Back" (hidden by
  `minimal`, still spoken). The Duo pane's back was labelled Close.
- **Back is an arrow on every screen.** A back title on a screen without `minimal` would have
  drawn the word beside the arrow; `minimal` is now the default everywhere.
- **Puzzle archive: a past day fades in** instead of sliding a second puzzle page in from the
  right over the archive (Mahmood, 7 Nov) — the same fix search got in 2.3.0. Today's puzzle
  from the banner is still a normal push.
- Version 2.3.1, iOS 115, Android 148 (2.4.1 was built as iOS 113 / Android 146 and 2.3.1 first
  as iOS 114 / Android 147; all unused). No What's New row (fixes only).


## 2.2.3 — Android: the backup that froze the app (3 Nov)

Android only, this fix and nothing else (Mahmood, 3 Nov). iOS stays on 2.2.2 and gets it with
the next iOS build (the iCloud half needs the native module change, already in this branch).

- **Backup pictures beside the ZIP, not inside it** — the first item of the 2.3.0 plan below,
  built. `backup-images.ts`; `buildTvTimeZip({ images: false })` for every automatic backup;
  Drive (`OpenTV Images` folder), OpenTV (`/v1/backup/images/:name`, backend 2.2.3) and WebDAV
  send each picture once; every restore fetches them before the import. The share-sheet export
  still bundles. Tests: `backup-images.test.ts`, backend `backup.test.ts`.
- **Backend 2.2.3 must be deployed before the app reaches anybody**, or the OpenTV-backup
  pictures get 404s (the ZIP itself still lands; the pictures are retried on the next backup).


## 2.3.0 — built 3–4 Nov on branch `2.3.0` (not released yet)

- **OpenTV in Claude and ChatGPT (MCP), Plus.** Connector `https://theopentv.com/mcp`, free on both
  (Claude: Add custom connector; ChatGPT web: Plugins → Add custom MCP server). Sign-in with a
  6-digit code from Settings → Library → Claude & ChatGPT (works once, 5 min, in D1) or an
  email account. 13 tools: search, history, show progress, episode details (feelings, favourite
  character, comments), stats, ratings, lists; mark/unmark episode, mark film, rate, watchlist,
  feeling — writes go through Sync, Claude asks before each. Usage counted by shape only
  (dashboard card). Backend deployed (latest a046bdad); guide theopentv.com/claude; blog post in 9
  languages scheduled 25 Nov. Directory submissions dropped.
- **Un-marking an episode** asks first, offers Undo (5 s, countdown on the button; above the tab bar on tab screens) and takes the
  rating, feelings, favourite character and community vote with it; comments stay. Same from
  Claude/other devices, without the question.
- **Rating prompt** after a 7-day puzzle streak, only on a win, 1.5 s after the result.
- **Edit Profile and the avatar decoration page** as native sheets (no empty band; Done closes one).
- **Profile tab:** no white "index" bar (also in Android 2.2.4).
- **iOS:** backup pictures beside the ZIP (Android had it in 2.2.3).
- **Server:** deleting an account deletes its backups and pictures.
- **Search: the yellow tick takes it back out** (Raul, 4 Nov). It was a plain icon. Nothing
  watched → one tap; any history → asks first (same rule as the Explore tick). And adding one
  series no longer ticks another series with the same title (each library row ticks one result).
  Tapping the search field fades the page in instead of sliding one in from the right.
- Version 2.3.0, iOS 112; What's New rows; store notes in store-notes-2.3.0.md.

Not in 2.3.0 (moved on): the website, the TV Time parity list, the in-app AI chat, invite a friend.


## 2.3.0 — the plan (3 Nov 2026)

Plan only (Mahmood, 3 Nov). Build each item only on his go.

- ~~**Backup pictures beside the ZIP, not inside it.**~~ **Built in 2.2.3 (Android).** The freeze that has kept
  pratik_waghmare's app stuck since 21 Oct (OnePlus 10R, 296 TV Time GIFs). Every backup bundles
  every picture into one ZIP built in memory on the JS thread: 300 GIFs = a 540 MB ZIP.
  Reproduced 3 Nov on the Android 14 emulator with 2.2.2: native memory at launch 83 MB without
  the GIF files, 616 MB with them (rows unchanged). Runs on open when OpenTV Backup is on
  (Plus), and on every background when any backup is on. The server would refuse it anyway
  (`MAX_BACKUP_BYTES` 25 MB).
  - Fix: the ZIP lists `imageFiles` in its sidecar and carries no pictures; each picture is
    sent once, one at a time with a yield between, into `OpenTV Images/` beside the ZIP in
    the same place (iCloud, Drive folder, our R2 under `backup-images/<profile>/`, WebDAV
    folder). "Sent" is a set of names per destination in `meta`. Restore fetches the
    pictures BEFORE the import, because the importer links a picture only if the file is
    already on disk. Old ZIPs with `_opentv_images/` keep working. The share-sheet export
    keeps bundling (one file somebody carries away, only on a tap).
  - Started 3 Nov and set aside: `git stash list` in mobile and backend, "backup-images WIP".
    Mobile: `backup-images.ts`, `exporter.ts` (`images` flag), wiring in `backup.ts`,
    `gdrive-backup.ts`, `cloud-backup.ts`, and the iCloud module writing into a subfolder
    (native, needs an iOS build). Backend: `PUT/GET /v1/backup/images/:name` (Plus to
    write, 15 MB each), `DELETE /v1/backup` also removes them. Tests not written yet.
  - pratik: his 296 GIFs set back to `pending` on 3 Nov (does not help: the files are on
    his phone). Waiting on his phone model and app version. Re-approve once this ships.
  - Test data to clean up: 300 `GIFTEST` comments + `comment-img-giftest-*.gif` on the
    'iPhone Duo' simulator (DB backup in the 3 Nov scratchpad `gifbak/`), and the
    `opentv-test` emulator.
- **Deleting an account leaves its backups in R2.** `routes/auth.ts` scrubs the profile and
  deletes the avatar, but `backups/<profile>/` stays. Delete the ZIPs (and the pictures,
  above) with the account.
- **MCP and the website, both Plus.** As written under 2.0.4 below: one per-user database
  built from the backup with consent, MCP tools for Claude and ChatGPT, the website on the
  same sign-in. Depends on the backup ZIP being small, so the picture fix comes first.
- **Invite a friend (later, plan only; 4 Nov):** of 175 members who joined in 14 days, only 7 followed
  anyone, but those few look like friends bringing friends (rcovisa joined 3 Nov, alexluvies 4 Nov,
  mutual follows within a minute). Nothing records who invited whom. Idea: an "Invite a friend" link
  to your profile; joining through it follows both ways and the dashboard counts invites per member.
- **Asking for a rating at a good moment** (after a Wrapped, a 7-day puzzle streak, a
  finished season). Ratings move search rank, and the store page is where the growth goal
  is lost today (3 Nov: impressions +608%, conversion down 76%).

**CONFIRMED 3 Nov (Mahmood): 2.3.0 is ALL of it** — the iOS half of the picture fix, Black
Friday offers, the 1 Dec free month, a whole-year Wrapped, the rating prompt, account deletion
removing backups, the TV Time parity list, AND MCP + the website. **MCP is built first.** The
in-app AI chat (OpenRouter, a paid no-training model, Free 10 messages a week / Plus 30 a day,
the phone sends only the slice a question needs) is decided AFTER MCP. Black Friday (27 Nov)
and 1 Dec still bind: whatever is not ready by ~20 Nov ships after, the dates do not move.


## 2.1.1 — Henrike's fixes (31 Oct)

iOS skipped 2.1.0: it went into review, was pulled, and 2.1.1 build 105 carries everything from it, What's New rows and store text included. Android 2.1.0 (127) was already live, so its build 129 and notes are 2.1.1 only; 128 was burned by a failed build.

- **Emotion calendar is upright:** month under month with large squares, weekday letters, the legend on top, and the day's titles open under their own month.
- **No blank band under the header on Android.** `Screen` padded for a header that is opaque there. In every version since 2.0.1.
- **One film under two languages is one row:** `dedupeDuplicateMovies` also folds on a shared TMDB id.
- **The confirmation code says to check spam.**
- **A film without a TMDB id finds it through TMDB's titles in every language** (`linkBareFilms`), so "Dune: Part One" folds into "Dune". Existing libraries get this once on launch (`filmsFolded211`), without a `REPAIR_REV` bump. Not caught: titles TMDB has in no language (क्‍वीन, २ स्टेट्स, కల్కి 2898-AD).
- **Two films of one name stay two films:** Cinderella (1950) no longer lands on Cinderella (2015) on a merge, and two different TMDB ids never fold.
- **A merge keeps repeat viewings.** It treated every second viewing as "already here". A library merged before this needs one re-import to get them back, and the same-name films too.
- **`user-lists` and `user-comments` declare their header**, like the other modals. Not opened in the test pass.
- **The import counter shows watched films throughout**, instead of dropping from 826 to 452 at the end.
- **The closing card on a show's episode line is centred**, and the Snake popcorn sits inside its cell.

Known: merging TV Time onto Simkl ends 143 rows short of the other order (15,786 against 15,929), cause not found. Upload warned of a missing `hermesvm` dSYM.

## 2.2.2 — the puzzle streak comes back (2 Nov)

Both stores. Needs the backend's `GET /v1/puzzle/played` (backend cc38396) deployed first.

- **A reinstall no longer costs the streak.** The streak is counted from `puzzle.history` on the phone; L8X cleared data and reinstalled to escape the 2.2.1 crash and lost his. Since 2.2.0 every finished day is reported (`reportPlayed`, kept 90 days); on launch `restorePuzzleDays` asks for them and `withServerDays` fills only the gaps (a day the phone has always wins). A restored day carries `RESTORED_ID` (0) as its answer: it counts for the streak and the squares, is never pinned, and `pastGame` shows nothing for it. L8X's own days predate 2.2.0 and were never reported: insert them by hand into `puzzle_days` from what he says.
- **The streak is in the backup too.** `_opentv_extras.json` now carries `puzzle.history` and `puzzle.archive` (with their real answers); `importZipBytes` folds them back with `withBackupDays` (the phone's own day wins), so iCloud, Google Drive and manual restores all keep it.
- **A kept day is drawn apart, like Duolingo's frozen day.** A day with no saved result (tries 0, `KEPT_LEVEL` -2: L8X's hand-restored days) holds the streak but is a green outline in the month grid and the archive, reads "Kept · result not saved", cannot be opened, and stays out of played / win % / average. Days restored from the server or a backup keep their real result and colour.
- **Streak freeze and repair, after Duolingo's.** A missed day is covered by a freeze by itself (1 a month, 3 with Plus) and drawn ice blue (`FROZEN_LEVEL` -3, tries -1); a break the freezes could not cover can be repaired by Plus once a month within two missed days (archive: freezes left line + Repair button; free taps go to the paywall). Freezes run after the server's days come back, so none is spent on a day it returns.
- **One series a fortnight.** Harry Potter 2 and 3 could be answers days apart; a title whose series (TMDB collection when cached, else the name's opening words, `seriesKey`) was an answer in the last 14 days waits, unless nothing else is left.
- **The answer bar is docked.** Typing scrolled the still and clues away; the box and Skip are now a bar the keyboard carries up, suggestions a row of posters above it, and the page never moves.
- **Seasonal look: Follow the season.** Plus members who picked Halloween stayed in it in November; a first chip follows whatever season is running.
- **Backups notice a new puzzle day** (`librarySignature` counts `puzzle.history`), so the streak in a backup is never stale.
- **iOS ships it as well:** 2.2.2 build 111 replaces 2.2.0 (110) in review; MARKETING_VERSION 2.2.2 in the pbxproj.

## 2.2.1 — Android: taps that crashed the app (2 Nov)

Android only; iOS stays on 2.2.0 (110). `app.json` says 2.2.1 for EAS; the iOS pbxproj keeps MARKETING_VERSION 2.2.0.

- **"The imperative router is unavailable before the first render has finished."** 183 crashes on 15 installs in a week (Crashlytics issue 88c4e136), mostly Samsung on Android 17 plus L8X's Redmi 10C: once it happened, every tap that opened a page crashed, and on 2.1.0 the launch itself crashed in `RootLayout`. expo-router 58 binds the module-level `router` in a layout effect inside the navigation container and unbinds it in that effect's cleanup, which also runs when the container's Suspense boundary hides it or a second root overlaps, while the routing queue above the container is still alive. `patches/expo-router+58.0.26.patch` (patch-package, `postinstall`) hands the router to a bridge still mounted, or keeps queueing into the live provider; the drainer replays the intents when the container is back. Not reproduced: the Android 14 emulator navigates fine and the Android 17 image crashes the emulator on this Mac. If it was something else, `crash.ts` logs the unmount stack to Crashlytics (`router unbound: ...`), so the next event says what did it.
- **Symbolicating Android crashes:** `expo export:embed --dev false --minify false` + `hermesc -O -output-source-map` at the release commit reproduces the shipped bytecode byte for byte (only the source hash differs); compose with `react-native/scripts/compose-source-maps.js`. That is how `onPress@1:3887565` became the Profile ⋯ button.

## 2.2.0 — Save all, puzzle months, Duo two panes, film runtimes (1 Nov)

Built on `2.2.0` (1 Nov): **Save all** on Wrapped hands every card of the period to the system share sheet together (`react-native-share`, no new permissions on Android; iOS needs `NSPhotoLibraryAddUsageDescription`), and the puzzle archive pages back through past months with the same squares as the profile block.

- **Film runtimes from TMDB.** A watched film whose export row had no length and the bundled metadata did not know counted as 100 minutes, so Hidden Figures and The Station Agent both read "1h 40m" in Wrapped (`fillMovieRuntimes`, on launch, once per film; 0 = TMDB has none).
- **Daily puzzle results reach the server** (day, won, tries, streak; never the title) for the dashboard's players-per-day count. Privacy policy updated 1 Nov.
- **A slide that lifts off the stars rates nothing.** `ratingAt` clamps, so a sideways swipe that began on the stars and ended past the left edge saved half a star: The Help, a 5 on Mahmood's phone, became 0.5 on 1 Nov with nobody choosing it (`insideStars`, 24 pt of slack).
- **What's New** rows for 2.2.0 in nine languages.
- **CommsUni partner terms (§A10.3, §A11.4, §B6.3, §B9)**, before the agreement is signed: Block author on every shared comment (kept on our server, `commsuni_blocks`, migration 0069, so it follows the member to every device; reviewed and undone in Settings → Blocked CommsUni authors; never a report, never sent to CommsUni); the composer says what posting does before the first post and in short after, with links to §B3 and the connected apps; deleting a shared comment states §B6.3's limits; turning sharing on asks "16 or older?"; the settings line and the consent card no longer claim the public archive shows new comments. No edit exists, so §A10.8 holds. Website privacy policy and terms carry the CommsUni sections (not yet deployed).

**Duo two panes are IN 2.2.0**, reworked with Mahmood on the simulator the evening of 1 Nov after watching the reference reel in full: the empty right half is the theme background; half open splits at the fold, flat gives the left 40% (`modules/fold-state`, UIHingeInteraction, needs a native build); everything the left opens (shows, films, episodes, puzzle, Stats) opens on the right, stays mounted, slides up, and back or a pull down steps back within the half; the side bar's inset belongs to neither half; upright, the episode's dots ride in the bar row. Not yet in the pane: Settings, Wrapped, lists. The 31 Oct version it grew from: `FoldSplit` for Shows, Movies, All shows, All movies and Profile, the real page in the right half, the setting for full width. Must be built with Xcode 27.1. Moved here by Mahmood. Never merge main into that branch, it reverts the Duo work: cherry-pick 4acfcac, 33f93ed, 8433620, cd4e26d.
- **Duo design pass: two panes when open** (Mahmood, 28 Oct; reference reel instagram.com/reel/DelUks9x5j1, a planner app in the Duo simulator: closed = one screen; open = month grid on the left half, the chosen day's notes, events and actions on the right, nothing on the fold). Today OpenTV only widens its pages when open. Do the same list-detail split: Watch List / Upcoming on the left and the tapped show or day on the right; a show's seasons left, the episode right; Profile shelves left, the opened shelf right. Closed stays as it is. Use the Duo skills (dual-pane patterns, fold avoidance, side bar) and NavigationSplitView-style behaviour; state must survive folding. Half open (book) and flat open differ in the reel: half open keeps every control off the curve and adds a quick-action grid; flat is simpler and wider. Decided 29 Oct: the right half starts empty, as in the reel, and fills when a show, film or day is tapped; the background runs across both halves so the empty half is not black. **The video and frames are saved in `design/referance/duo-two-pane/` (NOTES.md there): watch it again before building.**

## 2.1.0 — the plan

**One release, everything below (Mahmood, 31 Oct; was 2.0.5).** Target: submit around 10 Nov (Mahmood, 31 Oct). Black Friday starts 27 Nov and Christmas Plus 1 Dec, so 20 Nov is the latest that leaves Apple review any margin. The paywall already shows intro and win-back prices (`planOffer`, checked 31 Oct), so Black Friday needs the offers set up in App Store Connect and Play, not code. Year-end Wrapped must be out before 1 Dec. If a big item is not done by then, it moves to the next release rather than the campaign moving.

**Order:** (1) small fixes, done; (2) done, the backend deploy waits for Mahmood; (3) Upcoming widget and the bell done, then the TV Time parity list; (4) Duo two panes moved to 2.1.1; (5) the import carrying on with the app closed; ideas board only if agreed. Then: full import test uninterrupted, iPhone and Android, translations, RELEASE-TESTS, store notes.


**Built 30 Oct, from a real 1,370-show TV Time export on a fresh simulator (branch `2.1.0`, not released):**
- **An import no longer waits for episode data.** The library is saved before that step, which was most of a seven-minute import, so the summary opens straight away and the fetch runs behind the app with a small bar above the tabs (`MetaFillBar`, 20+ shows only, never on other screens). A 1,367-show fill took about three minutes. An interrupted fill resumes in full at the next launch: the 200-a-launch cap is gone. Until a show's data lands its poster bar is empty instead of a guess. Not built: carrying on with the app closed (`BGContinuedProcessingTask`, Android foreground service).
- **The rating prompt waits for LET'S GO** instead of covering the import summary.
- **The free month has a date.** Before 1 December the card says so, the button is "Count me in", and everybody who has not had it sees it, signed in or not, Plus included ("on top of your Plus"). Saying yes saves the claim (`freeMonthStillWaiting`, a week past the date) and it is made at the first launch after the dashboard's switch opens; "You're in" closes with its ✕ and the claim stays. It used to invite a sign-in and then vanish while the switch was off. From 1 December a payer signed in sees "A free month on top of your Plus"; the claim moves their store renewal a month through RevenueCat (`rcExtend`, the dashboard's Give path), and if the store refuses (Apple's two extensions a year) the claim is handed back and Give can try. The month is once per campaign (`free_month_campaign`, migration 0066, `FREE_MONTH_CAMPAIGN = christmas-2026`), so a month from an earlier window does not count. Backend branch `2.1.0` deployed 31 Oct (migration 0066, version f368692e).
- **Profile notices have an order:** the dark cards, then what is broken or at risk, today's glances, invitations. The nameless-films bar can be closed; more holes bring it back.
- **A rail still gliding no longer freezes the next one.** Its scroll events bubbled to the page, which took the JS responder, and a ScrollView under a responding ancestor will not start a drag (`_shouldDisableScrollInteraction`). Fixed with `disableScrollViewPanResponder` on the profile, Explore and the show page's About tab.
- **Comments no longer jump while scrolling.** The list leapt several screens up and back on iOS; `removeClippedSubviews` is off on both platforms. Confirmed by eye on a 159-comment archive; check memory on an account with thousands.
- **"Finished" only for a show that is over.** The card closing a show's episode line said Finished, "That's all, folks!" for every show, including one still airing; it now says Up to date. `showIsOver` is the one rule behind that, the bar colour and the filter. The 30 Oct report's screenshot was not kept, so this is the likely spot, not a proven match.
- **Choosing a banner no longer restarts the app under the adjuster.** Found on Mahmood's iPhone in build 102: with Plus, a banner's colours changed the theme, and the restart a second later froze the adjuster (`saveThemeAccentHex`: the app's accent follows at the next launch).
- **The emotion calendar explains its yellow:** "Watched, no feeling" joins the legend.
- **Badges are real** (Mahmood, 31 Oct: the top gap in `design/referance/tvtimeVsopentv/GAPS.md`). `user_badge.csv` was never read, so earned badges were lost and every real library saw four emoji tiers and three literal zeros. Now an import keeps them (only ever adding), a library imported earlier recovers them once from its preserved export, and our export writes them back. Stats shows all fourteen app badges (unearned dimmed), watch and ratings badges with the show's poster, and each opens its detail page with Share. Art is ours, TV Time's medals are its own. Marathons counted on the phone only appear with no TV Time badges: bulk-marked imports turned a real 99 into 1,385. The Comment and Follow cards are gone: no export has any. Not built: the unlock moment, and new badges for someone already on TV Time's list.
- **The bell, redone** (no spec was written; built from TV Time's screen, `design/referance/21-notifications.png`). Today / This week / Earlier headings, the person in bold, an icon on each avatar for what happened, unread rows tinted, and likes, replies and comments on one thing fold into one line per week ("Sara and 3 others liked your comment"), follows per day (`groupInbox`). Follow requests and messages never fold. Tap-through is unchanged. Still no badge, on purpose. Needs a member account to see the grouping; the archive half is plain.
- **"Upcoming" home-screen widget, iOS and Android** (from a Bingers bug post, 29 Oct). The next episodes to air with a countdown, from the same cached air dates as the Upcoming tab (`upcomingEpisodes`, now one function for both, no fetch). The app writes the air date, not "3 days", so the count stays right: iOS has an entry per midnight for a week, Android re-renders on its 30-minute period. A row opens the episode; anything else opens the Upcoming tab (`opentv://shows?tab=upcoming`). Each widget has its own kind, so it cannot turn into another. Builds on iOS; not yet placed on a home screen on either platform. Android needs a new build for the app.json entry.

- **Ideas board, our own** (Mahmood, 29 Oct, inspired by feedback.loomkeep.app / Quackback). PROPOSED, not agreed: build it on the existing Worker + D1 rather than host Quackback ($29–59/mo, no Italian/Turkish, needs Postgres) or Fider (a new VPS to run). Posts with Bug / Idea boards, one vote per account, statuses (Planned, In progress, Done), a page on theopentv.com and the same list in the app, sign-in with the app's own account, nine languages, moderation from the dashboard. Interim: a Discord forum channel. Research in `outreach/feedback-board-research-2026-10-29.md`.
- **TV Time parity pass** (Mahmood, 28 Oct: "we are missing so much from TV Time"). First a written gap list, screen by screen, of what TV Time had that OpenTV does not (or does worse), ranked by how often refugees hit it; then fixes. Not started: the list comes first. (The 2.0.0 sizing pass in `design/referance/tvtimeVsopentv/PLAN.md` covers sizes only, not missing features.)

## 2.0.4 — released with Simple view (28 Oct 2026); the rest below is still the plan

**BUILT 28 Oct 2026 (branch `2.0.4`):**
- **Simple view** (Mahmood, 28 Oct, from Arthas in TV Time Refugees: "just the number of movies / shows / episodes… or at least let me opt out"; TV Time had the stats with no way to hide them). Settings → App → Simple view: free, on this phone, no account. The Profile's Stats become three counts (shows, episodes, films) with no way into the deep stats page; the heatmap, yearly goal, Wrapped banners and "X years ago" memory card are hidden, and Wrapped and memory notifications stop. Dates are still recorded (imports, backups and sync need them); only what is shown changes.
  - **On the public profile too** (Mahmood, 28 Oct: "a lock is better than hiding it"). The publish carries `stats.simple_view`; the server (backend `2.0.4`, migration 0065) then sends everybody else `stats: null, simple_view: true`, and the app draws a 🔒 "Simple view" card where Stats were; a tap says "{name} uses Simple view, so their stats aren’t shown." The web profile shows no stats. Free, like hiding everything is. **Backend 0065 must be deployed before the app ships**, or the flag is ignored and the numbers stay public.

- **CommsUni notifications** (CommsUni API update 27 Oct; docs in `commsuni/partner-feeds-guide-261027.md` and `partner-api-integration-261027.md` §3). One server-side poller (cron, every 1–5 min, never per user/device) on `GET /v1/feed/notifications`: replies, mentions and likes on our users' shared comments FROM ANY APP, plus moderation (`visibility`: hide/unhide/delete/quarantine/restore/redact). Map `recipientAuthorId` to our profiles → push + inbox row ("X replied to your comment on Show S2E5"); drop events whose actor is our own user (we already notify those); apply `visibility` to our cached copies. Traversal rules: store `since` per feed, follow `nextCursor` until `complete`, then save `nextSince`; de-dupe on event id; `503 feed_unavailable` = not live, retry hours later; `429 poll_too_frequent` if <30 s apart; `invalid_cursor` → restart from `since`; `invalid_parameter` on an old `since` → walk from null. Check whether the shipped inbox/push renders a new kind without an app update. `GET /v1/feed/recent` only if we build an activity/digest surface. We never polled author/reply pages (forbidden), so nothing to remove.

- **PLUS: a website (Mahmood, 27 Oct: ships WITH the MCP in 2.0.4).** A web version of OpenTV for Plus
  members only: open your library, rate, mark watched, add to the watchlist, much as
  in the app. It needs the user's history on the server, so it shares the **per-user
  database planned for MCP in 2.0.4** (a Durable Object built from the user's backup,
  only with consent, deleted when turned off) and writes back as `sync_ops` from a
  "web" device so the phones apply them (the snapshot + ops design in
  SYNC-RESEARCH.md; never per-record watch tables). Free users' history never leaves
  the phone. Same web sign-in (OAuth) as MCP, so build them together.
  - **Subscribe and renew on the website** to keep more than the store fee (15% under
    Apple's/Google's small-business programs, 30% otherwise). RevenueCat Web Billing
    (Stripe or Paddle) so web and store subscriptions are one entitlement. A merchant
    of record (Paddle, Lemon Squeezy) handles VAT worldwide; plain Stripe means doing
    VAT ourselves. Check that Insightfy LLC's country can use the chosen provider.
  - **Store rules:** iOS may link to web checkout only on the US storefront (and the
    EU under DMA terms); elsewhere the app must not mention the web price, but a
    subscription bought on the web still unlocks Plus in the app. Google Play allows
    external offers / alternative billing only in some regions, with a reduced fee.
  - **Size:** SYNC-RESEARCH.md put a website at ~5 weeks; moved out of 2.0.3 so 2.0.3 still ships before 1 Dec.
  - **Open question: how to take web payments from Iraq** (Stripe/Paddle/Lemon Squeezy do not serve Iraq). Depends on where Insightfy LLC is registered and banks.

- **PLUS: OpenTV inside Claude and ChatGPT (an MCP server), built on a per-user
  database** (Mahmood, 26 Oct: "do B directly"). Bingers already sells this on its
  top plan ($4.99/mo, "Icon"). Replaces the 20 Oct sketch in "2.0.1 — the plan".
  It must answer real questions about a person's own history, not a summary: "did I
  watch X?", "when?", "what did I rate it / write about it?", "what did I watch last
  winter?", "compare my ratings of A and B".
  - **Data:** when a new backup lands in R2 (`backup.ts`), the Worker unpacks it once
    into a **Durable Object with SQLite, one per user** (shows, episodes watched with
    dates, films, ratings, emotions, favourite characters, lists, the user's own
    comments and private notes). MCP tools query that. Rebuilt on every newer backup;
    **deleted when the user turns MCP off, deletes the backup, or deletes the account.**
    Backups today: 19 users, ~1.15 MB average, 8.85 MB max, so this is small.
    Verify first that comments and private notes are inside `libraryZip`.
  - **Who:** Plus members with cloud backup on, who switch MCP on themselves. Off by
    default. Free users' history never leaves the phone.
  - **All of Plus, monthly and yearly** (Mahmood, 26 Oct), not a yearly-only or higher
    tier: one Plus, no confusion. Push yearly with the price ("$19.99/yr = $1.67/mo"),
    not by withholding features. "MCP for less than Bingers' $4.99 tier" is the line.
  - **Consent creates the database, nothing before it** (Mahmood, 26 Oct). Setting up
    MCP shows what will happen in plain words (your backup is turned into a private
    database only you can query; Claude/ChatGPT see what you ask about; turning it off
    deletes it). Only after the user accepts does the Worker build their Durable Object.
    No consent = no database, for anyone, ever.
  - **Read tools:** search a title (watched? dates, rating, feeling, notes, comments),
    history by date range, what's next / watchlist, stats, lists.
  - **Write tools:** mark watched (date, rating, feeling), add to watchlist, rate — sent
    as `sync_ops` from an "assistant" device, so the phones apply them. Freshness =
    the last backup; say so in the consent copy.
  - **Needs:** OAuth 2.1 (PKCE + dynamic client registration) with a web sign-in page,
    a remote MCP endpoint on the Worker, consent copy saying the history goes to
    Anthropic/OpenAI when asked, `docs/privacy.html` sentence, D1/DO cost check.
  - The server rule ("no watch-history table") still holds in spirit: this is the
    user's own opt-in backup made queryable, isolated per user, and removable.


## 2.0.3 — the plan

**BUILT 27 Oct 2026 (merged into `2.0.3`; backend `2.0.3` holds migration 0063, NOT deployed):**
- **Everything I watch** (reworked 27 Oct after Mahmood's device test). An opt-in SHELF on the Profile, under Lists and above Shows, the same look as Shows and Films (no counts): every show, anime and film actually watched, newest first; title › opens the full page. Off by default; a free switch in Edit profile ("Your own profile only, never published"). The full page uses the library pages' own FILTERS pill and sheet, with a free Type section (Shows / Anime / Movies) and its own saved filters; only watched films (no watchlist). The counted widget and the ⋯ menu row were removed.
- **Film names you can read.** Films stored under an original title (e.g. おおかみこどもの雨と雪) show the app-language title, then English, then the stored name, on the film page, Movies, Everything, search and profile shelves; the stored name never changes. Fixed the cause: TheTVDB-matched films (tmdbId 0) asked TMDB for /movie/0 every launch; they now ask TheTVDB.
- **Widget gallery like iOS's.** Five headings, every widget drawn as its real preview; empty ones drawn with sample values so no tile is a grey box.
- **Sofa Time and Bingers imports**, through the same door as Simkl: ids only, never titles; Bingers plays become rewatches, for_later the watchlist, ratings, emotions, favourites and lists come across. Sofa Time numbers episodes the TMDB way, so anime with absolute numbering may misalign.
- **"Where are you?" no longer freezes**: `markWatchedMany` marks hundreds of episodes in one transaction with the same sync ops; Mark all, season ticks and "mark the earlier ones" use it. Long seasons mount 30 rows a frame, rows are memoised, and coming back from an episode no longer blanks the page.
- **Puzzle reminders**: "today's puzzle is ready" at the chosen hour (default now 09:00) and a 22:00 last call if unplayed, booked seven days ahead and re-planned every launch.
- **Try Plus free for a month (opt-in, account required)** (Mahmood, 27 Oct). "Try Plus free for a month: no card, nothing renews" on the Profile and after an import, for everyone who never had it and isn't Plus now, signed in or not (an ended gifted Plus counts as not Plus). Accepting while signed in claims at once; signed out, it opens sign-in and claims after. Signing in alone claims nothing; nothing is ever given silently (the dashboard's bulk gift was built and removed the same day). The server grants 30 days into `plus_until`, once per person (keyed hash of each sign-in, kept after deletion), never for a payer. Reminders on day 25 ("5 days left") and the last day ("ends today"), both cancelled by a purchase. After it ends, one "Your free month has ended" screen: the Plus features actually used, "nothing was deleted", annual then monthly then No thanks; never for buyers. Optional "Where did you hear about OpenTV?" after claiming. Dashboard: ON/OFF switch (OFF on a fresh deploy) and stats (claimed, then paid, last 7 days, heard from). A never-joined phone cannot hear the switch, so its card still shows while OFF. Migrations 0063 (claims) and 0064 (unused column, kept).
- **Wrapped 2026 opens on 1 December, free for everyone**: the picker offers the current year in December, a Profile card and a noon notification on 1 Dec. theopentv.com is drawn inside every share image.
- **Wrapped 2026 is "so far" in December and complete on 1 January** (research 27 Oct: Spotify ~2 Dec, Trakt 18 Dec, Letterboxd ~2 Jan; Christmas viewing matters). Computed live to 31 Dec; header, picker and every year card read "2026 so far" in December; a "Your 2026 is complete" card and noon notification on 1 Jan, even for people who opened December's. Both nudges need 10 episodes or 3 films in the year.
- **Bingers ratings** are read on one scale per file: halves kept, and out of ten when any score passes five.
- **Small fixes**: a rating ask at the 10th episode ticked by hand; the Shows tab's sort and grid buttons belong to the WATCH NEXT row; missing posters fill four at a time with a TMDB fallback; Stats shows "Including rewatches"; the app opens on the tab chosen in Settings again (broken since native tabs in 2.0.1).
- **Device-test fixes, 27 Oct:** arranging's + and ✓ sat under the native tab bar (since 2.0.1), now above it; arranging ends when you leave the Profile tab; the − and pencil badges take the theme colour; the share-profile card shows the real @handle (it showed the display name lower-cased); "Try it free" opens a sign-in page that says it is for the free month; the season-icon offer waits until the tabs are on screen (it covered "Your free month has ended"). Android had the opening-tab bug too (native tabs), fixed by the same change.
- **What's New** for 2.0.3 in nine languages (2.0.0 to 2.0.2 had none).
- **Import fixes from Henrike's test (28 Oct):** a TV Time import no longer marks almost every show "not found" (1,367 of 1,370 on her phone): TV Time's dead image CDN opened the shared network breaker before the show lookup, which was then refused without one request; each lookup pass now starts with the breaker closed. Importing a file with no lists (Simkl) on top of TV Time keeps the lists you had. One show under two languages (TV Time's German title, Simkl's original) is folded into one row when both resolve to the same TMDB id. The needs-attention list hides rows that were already fixed when the summary opened. The import screen scrolls when it must and the game arena never shrinks below a playable board. A Simkl backup's Plan to Watch and On Hold shows arrive as two lists of those names (custom Simkl lists are PRO-only and not in the backup; her file: 739 and 63 shows).



- **"Everything I watch" in one page, as a profile widget** (Mahmood, 26 Oct, from
  the Arabic channel admin's question: "is there no way to see all the films, series
  and anime I follow?"). Today it is two pages: the Shows shelf title → `all-shows`,
  the Films shelf title → `all-movies`. Add one page that lists shows, anime and films
  together (filter chips: All / Shows / Films, sort, search), reached from a new
  profile widget that shows the totals and a few posters. Anime is a show; split it
  out only if a reliable genre/flag exists, never by guessing.
- **Widget picker, organised like Apple's widget gallery** (Mahmood, 26 Oct).
  `add-widget.tsx` lists widgets as icon + name rows, and only shows a picture after a
  tap. Make it look like the iOS "Add Widget" gallery: the list itself shows each
  widget as its real preview (the same `renderWidget` / `previewSlot` drawing the
  pager uses), grouped under a few headings (e.g. Stats, Shelves, Photos & text,
  Activity), tap → the existing size pager → Add. The page's own sections that today
  get an outline card (heatmap, Lists, Stats, shelves) need sample previews so no
  tile in the gallery is a grey box.

- **Ask for a rating at a second good moment, not only after an import** (Mahmood,
  25 Oct). Play has 18 ratings; the target is 100 by January. Today `rate-us.ts` asks
  only when an import finishes with 50+ episodes, so everyone who started fresh, or
  imported before that code shipped, is never asked. Add: after the **10th episode
  marked watched in the app** (counted from that moment, not the imported history).
  Same rules as now: native sheet first, once per version at most, never on a
  failure or mid-task.
- **Bug: the sort and grid buttons sit on top of a list row on the Shows tab**
  (seen 25 Oct on the iPhone Duo simulator, inner display upright, light theme).
  When the Watch List opens scrolled so the recently watched rows show above
  WATCH NEXT, the ⇅ and grid buttons beside the WATCH NEXT header draw over the
  row underneath, on top of its green check. They should belong to the header,
  not float over the list.

**DONE in 2.0.2 build 98 (26 Oct): iOS "Have a code?" now opens Apple's redeem page (`APPLE_REDEEM_URL`, no code in the URL), no field in the app; `presentCodeRedemptionSheet` was NOT used because it showed nothing on a real iPhone (8 Oct). Original note:** **REQUIRED by App Review: no code field on iOS** (2.0.2/97 rejected 25 Oct under
3.1.1, "the app uses codes"; Mahmood replied asking for approval as a bug-fix and
promised this in the next update). On iOS, `paywall.tsx` (~250, `applyCode`) shows
"Have a code?" + a text field + Apply, which only opens Apple's offer-code redeem URL,
but the reviewer read it as a custom unlock. Replace it on iOS with one button that
calls RevenueCat `Purchases.presentCodeRedemptionSheet()` (Apple's native sheet); no
text entry in the app. Android keeps the Play creator-offer field (Play allows it).

**From u/azz922 on r/Saudi_Series_TVshows (26 Oct, a new user):**
- Bug: on the Profile, some show posters don't load and show the title's initials
  instead (the name card), only sometimes. Find which shelf and why the poster URL is
  missing. **Az's detail (26 Oct):** Profile → Series shelf; e.g. House showed "H"
  with no poster right after import, then fixed itself later (he's on 2.0.0). Likely the
  poster arrives only after the show's metadata is fetched; 2.0.2 already adds
  `fillShowPosterIfMissing` after each metadata save. Verify on 2.0.2 with a fresh
  import before doing more.
  **Then his screenshot (26 Oct 11:03): many shows still letters (3R, F, J, TB, MIT, TP,
  I2), so it is not only timing.** Root causes in `fillMissingShowPosters`
  (`show-meta-fetch.ts` ~567): (1) strictly sequential, two TheTVDB requests per show,
  so a 200-show library fills over many launches; (2) when TheTVDB answers with no
  image it sets `tvdbShowPosterMiss:<id>` forever and never tries **TMDB** (we have it);
  (3) one throw ends the whole loop until next launch. Fix: a small pool (4–6), TMDB
  poster fallback before giving up, try/catch per show.
- Request: import from **Sofa Time**. **Real file received 26 Oct** from the same user
  (Telegram "Az", Saudi): `~/Downloads/sofa_time_export_2026_10_26_10_54_59.zip`
  (a user's personal data: test with it, never commit, delete after). A ZIP of six JSON
  arrays: `watchedShow_*.json`, `stopWatchingShow_*.json`, `watchlistShow_*.json`,
  `watchedMovie_*.json`, `watchlistMovie_*.json`, `stopWatchingMovie_*.json` (the
  movie files are empty in this sample, so their shape is unconfirmed; assume the same
  fields minus `seasons`). Each show: `title`, `tmdb` (always present), `imdb`, `type`
  ("tv"), `addedDate`, `release_date`, `runtime`, `genres`, `seasons[{number,
  episodes[{number, addedDate, rating?}]}]` (season 0 = specials; `addedDate` = when it
  was marked watched; `rating` is rare, out of 10). `stopWatchingShow` items carry
  `archive_type`: "dropped" / "hold" → archived. `watchlistShow` = watchlist.
  This sample: 205 watched shows (10,532 episodes), 46 stopped (1,619 episodes), 9
  watchlist, 0 films. Match by TMDB id. **When it ships: tell Az (@azoz); he already has 3 months of Plus (given 26 Oct).**
- Request: count **rewatched episodes** in the episodes-watched total. Today rewatches
  are recorded (`watches.rewatch`) and shown in Wrapped ("new vs. again"), but the main
  totals count each episode once. Consider a "including rewatches" figure.

**Bug: "Where are you?" (onboarding, `pick-shows.tsx` ~287 `apply`) freezes on Done**
(reported 26 Oct by an Arabic Telegram channel admin on Android, with a screenshot:
"adding takes time after pressing Done"). Picking "I'm at S17 E06" on a long show calls
`markWatched` once per episode (~370 for Grey's Anatomy), and each call does
`ensureShowTracked` + INSERT + `clearUnmarkTombstone` + `recountShow` + `queueOp`, each
its own commit. Fix: a `markWatchedMany(showId, episodes, watchedAt)` in `db.ts` that
runs in one `withTransactionSync`, updates tombstones once and recounts once; use it here
and for the show page's "Mark all" / season ticks (`show/[id].tsx` ~746, ~1858, ~2033).

**Bug: long single seasons (anime) are heavy to scroll and to open episodes**
(same Arabic channel admin, 26 Oct, Android, Boruto: one season of 293 episodes).
`show/[id].tsx` ~2079 renders an open season with `.map` up to `limitFor()` = 120 rows,
each inside reanimated FadeIn/FadeOut and each calling `episodeMeta()` (a sync DB read)
during render. `episode/[id].tsx` ~1344 pages a FlatList over all 293. Fix: virtualise
the season's rows (or page by ~30), read the season's episode meta once and memoise it,
and give the episode pager `getItemLayout` + a small `windowSize` / `initialNumToRender`.
Also: **coming back from an episode to the show page leaves it blank for a few seconds** (same user, screenshot), because the focus re-read re-renders the whole open season. On focus, refresh only what changed (watched marks), not the full list. Test on the Android emulator with a 300-episode anime.

**Daily puzzle: two reminders, and they keep working when the app isn't opened**
(Mahmood, 26 Oct). Today there is one reminder a day at the chosen hour (default 20:00,
`DEFAULT_REMINDER_HOUR`), only if today's puzzle isn't played (`puzzleReminderAt` in
`puzzle-data.ts`, `nextPuzzleReminder` in `puzzle.ts`, scheduled in `notifications.ts`
~428). Nothing says a new puzzle is out, nothing warns before midnight, and only ONE
future reminder is ever scheduled, so after two days without opening the app it goes
silent.
- **"Today's puzzle is ready"** in the morning (the user's chosen hour; not midnight,
  which would wake people and get notifications switched off).
- **"Last chance: today's puzzle ends at midnight"** around 22:00–23:00, only if today's
  puzzle is still unplayed.
- **Schedule several days ahead** (e.g. 7), cancelling and re-planning on every launch
  and when the puzzle is finished, so reminders don't stop when the app isn't opened.
  Stay under iOS's 64 pending-notification limit together with episode reminders.
- New strings in all 9 locales; run `npm run i18n:types`.

**Import from Bingers** (Mahmood, 26 Oct; asked for on r/TVTime the same day by
u/the100broken; Bingers is the biggest TV Time successor). A real export is in
`~/Downloads/bingers-export-2026-10-26.zip` (Mahmood's own library, so test with it
and never commit it). It is a ZIP of four UTF-8-with-BOM CSVs, and every row carries
a TVDB and/or TMDB id, so nothing has to be matched by title:
- `library.csv`: type (show/movie), title, original_title, year, tvdb_id, tmdb_id,
  favorite (yes/no), list_status (`watching` / `following` / `for_later`), added_at,
  for_later_at, stopped_watching_at, hidden_at. `for_later` = watchlist;
  `stopped_watching_at` = archived.
- `watches.csv`: type (episode/movie), ids, season_number, episode_number,
  first_watched_at, last_watched_at, plays (>1 = rewatches).
- `ratings.csv`: episode or movie rating 1–5, favorite_character (`|`-separated),
  emotions (`|`-separated: touched, shocked, thrilled, amused, scared, confused, tense).
- `lists.csv`: list_name, list_description, title, type, tvdb_id, tmdb_id.
Map onto the same foreign-import path as Simkl (`foreign-import.ts`), merge-safe,
with an error code if the ZIP isn't a Bingers export. Mahmood's file: 415 titles,
1,251 watches, 231 ratings, 1 list.

**A free month of Plus for signing in** (Mahmood, 25–26 Oct; evidence in
`outreach/research-growth-2026-10-25.md`: 30-day trials convert far better than
short ones, and Instapaper gave every Pocket importer a free Premium trial):
- Every account gets 30 days of Plus once, granted by the server (`plus_until`, the
  same mechanism as gifting). No payment, no store trial, nothing renews; say so on
  the card.
- The invitation: a card after an import finishes ("Sign in and get a month of Plus
  free"), and a one-time card for existing users who have no account. A clear
  "No thanks" that never comes back. Accounts stay optional: "No account needed" is
  a promise in the store listing.
- A reminder on day 25 ("Your free month ends in 5 days") with the annual offer.
- One question at sign-up: "Where did you hear about OpenTV?" (Reddit / App Store or
  Play search / a friend / a creator / other). Today nothing tells us which channel
  brought a sign-up.
- Watch D1 usage the first week; Workers Paid ($5/mo) should cover it.

**Year-end Wrapped, must ship before 1 Dec 2026** (Mahmood, 25 Oct; the biggest
lever in `outreach/plan-10k-2026-10-25.md`, because everyone shares Spotify Wrapped
in early December):
- **Wrapped 2026 can be made from 1 Dec, free for everyone.** Today `periodOptions`
  (`pure.ts` ~5574) lists only years strictly before the current year, so 2026 is not
  offered until 2027 (`/wrapped?year=2026` works only if typed by hand). From 1 Dec,
  offer the current year too.
- **A year nudge on 1 Dec: "Your 2026 is ready".** A Profile banner and a local
  notification for every user, not only Plus. Today both nudges are month-only
  (`wrappedToOffer` in `pure.ts` ~6001; the `'wrapped'` notification in
  `notification-plan.ts` ~530 is Plus-only).
- **theopentv.com drawn inside every shared image.** The share sheet carries only
  the image (`expo-sharing` takes a file, no text; `withLink()` runs only on the
  `Share.share` fallback), so a link that isn't in the picture never reaches the
  person who sees it. Today only the month closing card has the domain
  (`month-cards.tsx` ~864). Add it to the year cards (hero `cards.tsx` ~638 and the
  year closing card), and add the OpenTV name + domain to the ratings grid share
  (`ratings/[id].tsx`, which has neither), Deep Stats, puzzle and the other share cards.


## 2.0.2 — built 25 Oct 2026 (Android 116, iOS 97)

**Simkl import, fixed against two real backups** (one a full 2,200-title
library from a German blog's tester): the backup nests title and ids under
`show` / `movie`, which the parser never read, so every Simkl import came out
empty and fell through to an English "no CSV" error naming TV Time.
- Shows, anime and films, every episode with its date.
- Anime films (Spirited Away, Totoro) are films, matched by their TMDB id.
- Memos become private notes; dropped shows arrive archived; plan-to-watch
  shows are followed; watchlist films keep the date they were added.
- Simkl's CSV (last episode only) is refused with a sentence in nine languages
  pointing at the ZIP from simkl.com/apps/backup, before Replace can wipe.
- The empty-file error is translated and names no app.
- A resumed import of a bare JSON/CSV can be read, and no longer overwrites the
  preserved TV Time original.
- Re-importing the same file adds nothing twice (checked three times over).

**Android, from 2.0.1:** native headers (Import, Settings, lists, ~40 screens)
were drawn white with an invisible back arrow; they take the app's background
now. The rating prompt and the forced-update screen say Google Play on
Android (they said App Store and iCloud). iOS is unaffected, so iOS 97 stands.

---

## 2.0.1 — built 25 Oct 2026 (Android 113, iOS 96)

**iPhone Duo.** Apple's first foldable iPhone moves every bar to a strip down
the right edge when it is closed or open on its side. OpenTV now uses native
bars everywhere, so its tabs, back, close and ⋯ buttons, the profile's bell and
the comment writing page's ✕ all land in that strip; no screen draws under it,
and the paywall and welcome keep price and button out of the fold (one pane on
its side). A comment half-written beside a show survives folding the phone.
List screens keep the same strip buttons while editing.

**Expo SDK 58** (React Native 0.88, React 19.3) under it all.

**Bigger screens.** The profile fills the open Duo and an iPad mini (cap 900pt,
was 700); its avatar grows to 112pt on a wide page; Watching Together fills its
box instead of one small row; the cover's name centres on the content. On the
closed Duo the collapsed profile bar is 80pt with the name centred.

**Everywhere.**
- Comments without the community: the ✎ and a full writing page (✕, POST,
  picture), like a member's thread, instead of a bar at the bottom.
- The profile's bell is back on the left, as in 2.0.0.
- The avatar's initial fills its circle in the cards and poster layouts.
- Settings → General → Classic tab bar: 2.0.0's flat bar instead of iOS 26's
  floating one (iOS, not on the Duo; from the next launch).
- A link that opens a show while the app is closed no longer lands on a blank
  screen.

**Tried and dropped:** list | detail side by side on wide screens. Every page
stays full width (see design/iphone-duo/PLAN.md).

---

## 1.7.0 — built 12 Oct 2026 (Android 96, iOS 74)

**2.0.0 was split in two on 12 Oct.** Everything already finished and merged
ships now as 1.7.0; the daily puzzle ("Guess the show"), the friends feed,
Watching together, the Live room and the VoiceOver/TalkBack pass stay in
2.0.0. The branch `1.7.0` is `2.0.0` with the puzzle merge reverted;
`2.0.0` is rebuilt on top of 1.7.0, so fixes on 1.7.0 merge forward.

In 1.7.0 (each is described under 2.0.0 below, marked BUILT):
- Stats name a show from its library row (voted ratings)
- Card grids grow with the width on iPad
- A server you run yourself needs no Plus for backup and sync
- One phone publishes the profile (backend migration 0052)
- The Wrapped summary card no longer overlaps itself
- Moving from another phone?
- Profile templates the dashboard manages (backend migration 0053)
- Your devices, and a cap of five (backend migration 0054)
- A signed APK on every GitHub release (Komi Store)
- A yearly goal, free and local
- Import from Serializd

Fixed on 12 Oct:
- **A library with no owner key was treated as the demo.** `libraryOwner()`
  read a missing meta key as 'seed', but public builds ship the seed empty, so
  a real member (l8x, `publish_state = seed`) never published, never got OpenTV
  Backup, and every import, restore or Plus-sync seed REPLACED their library
  instead of merging into it. Missing key + empty seed now reads as 'fresh'.
- **What's new no longer bounces.** The logo zoom and the staggered rows are
  gone; the modal only fades.
- **Hide watched episodes works.** The Settings switch was never saved or
  read (since 1.1.2): it flipped back the moment you left. It is saved now,
  and the show page leaves watched episodes out of each season (mike, 12 Oct).
- **A free user can close Tonight.** The row at the top of Watch List opens
  the paywall for free users and could not be put away, so it read as an ad.
  It has an ✕ now; Plus keeps the row with its arrow (mike, 12 Oct).
- **The yearly goal is offered on the profile.** It lived only in Settings
  and in the block picker (arranging blocks is Plus), so a free member never
  met it. A "Set your {year} goal" banner sits with the other profile notices;
  ✕ closes it for good, and it goes by itself once this year has a goal.
- **The yearly goal works like Goodreads' Reading Challenge.** With "Show
  on my profile" on, the goal appears on the profile by itself, for free and
  Plus alike, wide and right after the counts — free members cannot arrange
  blocks, so the switch used to do nothing for them. For Plus it is also in
  what visitors receive. The profile shows next year's goal when only next
  year has one. The goal screen now lists what counted — the year's films and
  the shows behind the episode count, as posters — and a "Past years" list
  with each year's result.
- **Plus sync carries the profile's design.** Sync carried the library only,
  so two devices on one account kept two different profiles for ever: a device
  that already had a design never took the newer one. A `design` op now
  carries the theme colours and name, the layout style, the block arrangement,
  an artwork banner (downloaded from its address) and its framing, the
  banner-theme switch and the yearly goal. It is a snapshot, queued 0.8 s after
  the last change; the newest wins, and a device whose own design is newer
  keeps it. A banner from the camera roll and the avatar are files and do not
  travel. Older builds ignore the op. The arrangement is dropped from a
  snapshot that would pass the server's 4096-byte limit.
- **Your devices explains a nameless device**: one on a build before 1.7.0
  sends no name or platform, and now says so.
- **What's new for 1.7.0**: yearly goal, Moving from another phone?, iPad
  width, Your devices, the fixes. Serializd is NOT in it: Serializd has no
  export and the importer has never seen a real file (every guess is marked
  `ASSUMPTION` in `foreign-import.ts`), so it stays in the import list with its
  honest note and is not announced until a real file has been through it.

**Before release:** deploy backend migrations 0052–0054, and merge backend
`main` into the backend release branch first, or the deploy drops the
dashboard Trends and the automatic seasonal calendar (main `3c8adb0`).

## 2.0.0 — the plan

**The rule for everything new: it looks and feels like TV Time.** The same
design system (yellow acts, green confirms, black), posters up front, one tap
per action, and every local feature works with no account and no network. A
screen that needs explaining gets redone.

**New features (decided 9 Oct, after researching what OpenTV already has and
what Bingers, Suite TV, Episodely, Serializd, Trakt, Sofa Time, Belfry,
FlickPicker, BetaSeries and Kadr do). Not copies of anyone:**

1. **BUILT (14 Oct): a friends feed that never spoils — FREE.** Fills the empty Explore
   "Activity" tab. You see reactions from people you follow only on episodes
   you have already watched; later ones stay locked ("Sara commented on S2E5 —
   watch it to see"). The check runs on the phone against your own progress, so
   the server never learns how far you are. Bingers' new stories feed does not
   check progress at all.
2. **BUILT (14 Oct): watching together — PLUS.** Two people share one show and see each other's
   position ("Ali is on S2E4, you're on S2E3") while each keeps their own
   history. Builds on shared lists (1.5.0). No app does this yet.
3. **BUILT (14 Oct): the live room — PLUS.** (Named "Live room" in the app, D13.) On an episode's air night, a live room: who is
   watching now and reactions as they come; only people who have marked it
   watched can enter, so no spoilers. The thing TV Time users say they miss most.
   BUILD IT ON A DURABLE OBJECT WITH WEBSOCKETS, one object per episode-night,
   never on D1 polling: every "who is here?" refresh would be a D1 read, and
   the Worker is on the free tier with the downgrade due before 27 Oct. Plus
   only, so load grows with paying users; the paid Cloudflare plan is a switch
   in the dashboard when that day comes.

4. **BUILT (10 Oct): Get it on GitHub.** Every `v*` tag gets
   `OpenTV-<version>.apk` attached to its GitHub Release by a workflow
   (`.github/workflows/github-apk.yml`), which is what Komi Store and
   Obtainium install from. Gradle after prebuild on the runner rather than
   `eas build --local`: five secrets (four for the keystore, one tarball of
   the gitignored config files) and no `EXPO_TOKEN` — a token that can run
   `eas credentials` can download the Play upload keystore. The version code
   comes from the tag (2.0.0 → 20000). The APK is signed with a key of our
   own, never Play's, so the two channels cannot update each other; README and
   `docs/GITHUB-APK.md` say so, and the doc has the keytool, fingerprint and
   secrets steps. The key's SHA-1 must be added to the Firebase Android app
   (and the resulting Android OAuth client id to the Worker's
   `GOOGLE_CLIENT_IDS`) or Google sign-in and Drive backup answer
   `DEVELOPER_ERROR` on that build. Inside the app the build knows which store
   it came from (`EXPO_PUBLIC_DISTRIBUTION=github`, `src/sideload.ts`):
   RevenueCat is never configured, the paywall says "OpenTV Plus is available
   in the Google Play version" with the export-first route, the update gate
   sends to GitHub Releases, the rating ask stays quiet. Six languages,
   namespace `sideload`. Nothing has run on a runner yet; the doc lists what
   only a real run confirms. Known: a phone without Google Play services has
   no working sign-in at all while `RESEND_API_KEY` is unset.
5. **VoiceOver and TalkBack — IMPORTANT (10 Oct).** Sophie Houdart
   (Numérique Autrement, numeriqueautrement@gmail.com) is blind, tests with
   both, and offered to test OpenTV once it works. Today it doesn't: 23
   `accessibilityLabel` across ~469 Pressables, so most icon buttons read as
   "button". Label and role every control (icon buttons first: mark watched,
   back, close, share, rate), group poster + title into one element, announce
   state ("watched", "selected"), and check every screen with VoiceOver and
   TalkBack before release. Free — both are built into the OS. **Email her when
   it's done** (she gets Plus; she keeps full editorial independence).

6. **BUILT (10 Oct): Moving from another phone?** One blue line under the
   welcome sheet's pills, and a row next to Import in Settings → Library. It
   asks which phone you had and says only what applies: on the same kind of
   phone, the platform's own copy first (iCloud is looked up and reported as
   found or not; Drive signs in and looks); the export file always — Backup →
   Export my data on the old phone, send it to yourself, Import here — free
   and placed before the Plus answer; OpenTV Backup named as "if you had
   OpenTV Plus"; and Start fresh, only before onboarding. Across platforms it
   says why the old iCloud or Drive copy can't land here. The old phone's rows
   are named with the very strings those rows render, so a retranslation can't
   leave it pointing at a row by the wrong name. The import chooser gained an
   "OpenTV" row for that file, so Settings → Import finds it too. Every button
   `replace`s into the screen that already does the thing (`/import?from=opentv`,
   `/restore`, `/setup-profile`), so the signpost never sits under the tabs for
   the Android back button to find. `movingPaths` in moving.ts, tested. Left
   for after the a11y merge: `restoreDrive` is duplicated between moving.tsx
   and welcome.tsx on purpose; fold into one helper.
7. **BUILT (10 Oct): two phones, one account — the profile is published from
   ONE phone.** A free account on two phones holds two libraries (sync is
   Plus), and publishing replaces, so the public profile used to flip to
   whichever phone published last. Now every publish carries the phone's own
   random device id (the one sync already uses — nothing about the hardware)
   and the server keeps a free profile to one publisher
   (`profile_stats.publisher_device`, migration 0052): the first phone to say
   which it is, or the last one the person chose. The other phone is answered
   `409 not_publisher`, writes nothing, and keeps tracking, commenting, rating
   and following exactly as before. Nothing is blocked — a replacement phone
   and a second phone look the same from the server. The refused phone
   remembers why (`communityPublishHold` carries a reason, `smaller` or
   `other_device`) and asks the server nothing more; the Profile tab says,
   once per launch: "Your profile updates from your other phone. Both phones
   keep their own library. Turn on sync with OpenTV Plus to have the same
   library on both, or make this phone your main one." — See OpenTV Plus /
   Make this phone main / Not now. "Make this phone main", "Use this phone's
   library", a restore (iCloud, Drive or OpenTV Backup) and a non-empty import
   all set a one-shot claim: the next publish carries `claim: true`, the
   server hands it the profile, and the old publisher gets the message the
   next time it has something to publish. Plus lifts it (also self-hosted):
   the server stops enforcing and a held phone clears its own hold the moment
   Plus is on. Older builds send no device and keep publishing as they always
   did. Researched: Day One free = 1 device, Bear free = no sync, Trakt free =
   1 connected app; we block nothing. Not on a device yet.
8. **FIXED (10 Oct): sync on a self-hosted server opened the paywall.** The
   server allowed it all along (`hasPlus` answers yes under `SELF_HOSTED`;
   SELF-HOSTING.md promises "Plus gates uploading and nothing else"), but
   `pickOpenTv` asked the store before any server was considered and sent a
   phone pointed at its owner's own box to buy storage we were never going to
   provide. One rule now — `cloudStorageAllowed()` in plus.ts: Plus pays for
   OUR storage; a server you run yourself is yours to fill. Every gate on the
   backup/sync path asks it (the paywall, `backupShouldTurnOn` in the launch
   sync, the lapsed and paused rows), and the backup screen names a custom
   server "Your community server — free" with its address, instead of
   "OpenTV's server — needs Plus". Nothing else widens: `setServerPlus` still
   refuses a Plus grant from a custom server, so themes, Deep Stats and
   templates stay store-gated wherever the phone points. Restore needed no
   change — `GET /v1/backup` and `/backup/info` take only a session, on every
   server. Tested in `plus-server-guard.test.ts`. Not on a device yet.
   Known gap: a fresh install cannot reach a custom server before onboarding
   (the server setting lives behind it); start fresh → Settings → Community
   server → Backup → restore works, a link on the restore screen would be
   kinder.
9. **"Run it yourself, or let us run it" — the open-core message (10 Oct).**
   Only after item 8 works, or we'd be promising something false. Self-hosting
   costs ~$5/month (VPS) plus upkeep and is its own island (comments only from
   that instance, no translation); Plus is $19.99/year (~$1.67/month), nothing
   to maintain, the whole community. Where:
   - SELF-HOSTING.md, at the very top, before the commands: the comparison.
   - The sync screen: one small footer line, "Prefer to run your own server?
     OpenTV is open source", linking to SELF-HOSTING. No prices there.
   - The website FAQ: "Can I sync my phones for free?" — yes, self-host; most
     choose Plus.
   - r/selfhosted replies: lead with self-hosting; Plus only if asked.
   NEVER on the paywall or the second-phone message: "you can do it free" sinks
   a purchase, and most people don't know what Docker is.

Rejected: a season "emotional arc" chart (not worth it).
Marketing, nothing to build: the only app with both a real community AND your
history safe on your own phone if a company shuts down — the July 2026 problem.

Found on 9 Oct while rebuilding the App Store screenshots with an invented
library (the 1.6.8 rejection, 4.1(a) / 5.2.1):

- **FIXED (10 Oct): the Wrapped summary card no longer overlaps itself.**
  Every block was placed at a fraction of the card's height and the posters
  sized by width alone, so a films section over a shows section was never
  checked against the room it had: one film over four shows spilled "2026"
  onto TOP FILMS and the fourth poster onto the totals (9 Oct, iPhone 18
  Pro). The card is now a column in flow — header, masthead, posters,
  numbers, brand line — and the poster room is MEASURED (`onLayout`), never
  assumed. `wrappedSummaryLayout` (pure.ts) keeps the sizes the card always
  used when they fit, scales both sections by one factor when they do not
  (posters shrink, numbers never), and decides the lines itself instead of
  flex-wrap, so four posters at the room's full width stay four on a line.
  Tested for 0–8 films × 0–8 shows on four card sizes, SE to iPad. The first
  frame draws posters too: `wrappedSummaryRoomGuess` stands in for the one
  frame before the measurement lands, worked out from the width with every
  piece of chrome counted at the most it could be, so it is never larger than
  the real room. On the 18 Pro, 4×4 and one-kind months are pixel-identical;
  mixed months with a ≤3 section (which never fitted) now draw at 76–88pt.
- **FIXED (10 Oct): "Most voted rating per show" printed `9900004` instead of
  a title** (Stats → Shows, iPad, 9 Oct). The cards resolved names from the
  bundled metadata and the demo seed and fell through to the TheTVDB id — never
  asking the `shows` table, the only place a title lives for a show TheTVDB has
  no record of. Biggest marathons, the watch badges, Deep Stats' top shows and
  You-vs-the-crowd fell through the same way. `showNameForStats` (pure.ts) now
  takes the library row first, then whatever each card read before, and returns
  null — the row is DROPPED — when nothing names the show, the id itself
  included (`ensureShowTracked` writes the id as a name when it has nothing
  better). Deep Stats names its shows before cutting to eight, so a dropped row
  never shortens the list. Wrapped shares `watchPass`, so a nameless show drops
  out of its top shows too. Tested pure, and end-to-end over mocked rows.
  Known and left: `getShowsMissingName` looks only for blank names, so
  `fillMissingShowNames` never repairs an id-named row.
- **FIXED (10 Oct): profile templates use three to five columns on an iPad;
  phones keep two.** The picker sized its cards as `(min(width, 700) − padding
  − gap) / 2`: the cap shrank the cards without centring the grid, so a 13"
  iPad drew two columns and left the right third empty. `cardGrid` in pure.ts
  now decides: as many columns as fit cards at least 220pt wide, never fewer
  than two. A phone's cards are ~175–193pt, under the floor, so every phone
  (and a phone-width Split View pane) resolves to exactly what it drew before;
  the iPad mini and 11" get three, a 13" four in portrait and five in
  landscape. Cards keep their shape, the container owns the gap. The cover
  picker's **Ours** tab (same arithmetic) and the **GIF grid** (the same bug
  exactly) follow the same rule; the GIF list is keyed on its column count,
  because a FlatList cannot change `numColumns` in place. **Add your shows**
  had a fixed `COLS = 3` — three 324pt posters per row on a 13" iPad in the
  first minute of a fresh start; it now takes its columns from `gridGeometry`
  like every other poster grid (three on a phone, seven to nine on an iPad).
  Left alone, by design: the profile's two-column block grid and Stats cards
  inside the 700pt centred profile; percentage grids (badges, emotions) that
  spread rather than add columns.
- **The Halloween app icon's pumpkin and bats look like Apple's emoji art.** It
  hasn't been flagged, but it's Apple's own artwork in our icon, the same kind
  of problem as the posters were. Redraw both before Halloween 2027.

Store screenshots now live in `design/appstore/` (captures in `captures/v2/`,
output in `out-v2/`). Only invented titles and our own art go in them, ever.

### Also in 2.0.0 (was the 1.6.9 plan — there is no 1.6.9 release; decided 10 Oct)

- **BUILT (10 Oct): a fresh second phone can no longer wipe a full profile.**
  Publishing replaces the shelves, so a phone that "started fresh" and signed
  into an existing account swapped a 300-show profile for 1 show on its first
  watched episode. Now the FIRST publish from a phone reads the profile's own
  stats once (`GET /v1/profiles/:handle/published`, no server change); if this
  library is under half of it (and the profile has 20+), nothing is sent and the
  Profile tab asks: Restore a backup / Import a file / Use this phone's library.
  After the first publish the phone is trusted, so a library that really shrinks
  is never second-guessed. `libraryLooksSmaller` in pure.ts, tested. Comments,
  ratings and followers were never at risk — publishing doesn't touch them.
- **FIXED: comments on profiles showed "you haven't watched this" on every TV
  episode.** `hasWatchedTarget` (db.ts) queried `watches.tvdbId`, a column that
  does not exist (it is `showId`), so it threw, the catch returned false, and
  `user-comments.tsx` curtained everything. Found 9 Oct while checking the
  2.0.0 friends feed, which depends on the same function.

- **BUILT (10 Oct): profile templates from the server.** The twelve built in
  stay. On top of them the dashboard's "New template": a banner (kept in
  COMMENT_IMAGES under `templates/`, served immutable from
  `/v1/templates/<id>.<ext>`), the two colours, the layout, the persona and
  the blocks — one a line, `a + b` for a pair, `name:2x1` for a size, refused
  at save time with the line that is wrong. Optionally tied to an event; hide
  and delete, no edit. They ride `GET /v1/links` as `templates` (migration
  0053), the read every member's phone already makes — still cached five
  minutes, the visible ones only, an event-tied one only while that event is
  on; only a phone with an account asks, exactly as with the event. The phone
  checks every field against what the build can draw (an unknown block or
  persona leaves the whole template out), downloads each banner once into
  Documents and shows them after "Made templates" under "From OpenTV" with a
  chip: the event's name, or "New" for 30 days. A banner that will not
  download leaves its template out rather than blank; a template seen once
  works offline. Known: the block/persona lists exist twice (backend
  `pure.ts`, phone `WIDGETS`/`PERSONAS`) — a widget added to the app needs
  the server list updated too, else the template is left out (fail-safe).
Moved in from Ideas on 10 Oct ("all of them, in 2.0.0, as TV Time-like as
possible"):

- **10. BUILT (10 Oct): "Your devices" and a cap of five — PLUS.** Sync had
  no registry, so there was no list, no way to drop a lost phone, and nothing
  stopping one Plus being handed round a group chat. Every sync now registers
  the phone (its own name where iOS will say it, else the model; the
  platform), with `last_seen` written at most once a day (migration 0054).
  Cloud Backup → Your devices lists them, most recently used first, a green
  "This phone" on the one in your hand, Remove on the rest. A removed phone's
  next sync, in either direction, is refused (`device_removed`); a sixth new
  device is refused (`device_limit`) while the five carry on; a removed one no
  longer counts, so remove-then-add works. Nothing already relayed is taken
  back; the library on the removed phone stays; device rows go with the
  account. A phone the server turned away says so once and stays off: the
  refusal is stamped (`sync.refused`), the auto-on skips a stamped phone, and
  only the person's own act — "Turn sync back on", choosing backup again — or
  a different account clears it. The cap applies on a self-hosted instance
  too (one rule).
- **11. BUILT (10 Oct): import from Serializd.** Serializd has no export yet
  (Aug 2026; one is "planned") and no public API, so OpenTV reads Serializd's
  own data vocabulary — the shape the only public tool, serializd_to_trakt,
  reads off their private API: `showId` (a TMDB id), `dateAdded`, the five
  account lists, `seasonNumber`, `episodeNumber`, `episodeLogs`. Whatever
  nesting the file uses, every record it recognises is collected; detection
  is by content and runs before Simkl; a serializd.zip holding a TV Time
  export imports as TV Time. Shows arrive keyed by TMDB id and are resolved to
  TheTVDB ids — bundled metadata first, then one TMDB call per show that also
  brings the title; a show nothing can place is listed under "not imported",
  never matched by name. Episode logs become dated watches; episode ratings
  become stars (half rounds up; >5 anywhere reads as out of ten); reviews
  become comments; `droppedShows` → stopped; watchlist → followed. No films.
  The import screen lists Serializd in six languages and says the honest
  thing: no export button yet, go through Trakt meanwhile. Every assumption
  is marked `ASSUMPTION n` in `foreign-import.ts`; a real export file is
  needed to confirm the id key, rating field and scale, review field, and
  whether episodes are inline.
- **12. BUILT (10 Oct): a daily puzzle, "Guess the show" — FREE.** One show
  a day, picked by the phone's date from the shows YOU have watched — the
  still is from an episode you've seen, so it can't spoil you — with the
  bundled classics (`src/data/metadata.json`, 113 shows with artwork)
  joining the pool when fewer than ten of yours qualify, so a fresh install
  has a puzzle on day one. Six tries, a clue per miss: very blurred still →
  less blurred → year + genre → country + network → number of seasons → a
  famous character (the one you voted for most, before TheTVDB's featured
  list). Blur is `expo-image`'s `blurRadius` (36 → 3, then 0); pictures are
  watched-episode stills first, then a textless TMDB backdrop (asked once,
  cached), then the cached backdrop, then TheTVDB fanart; nothing is
  uploaded. The answer box suggests titles under the library's name AND the
  English name. Solved and it's yours → "you watched it in 2019 — 62
  episodes" and the show; not yours → add to watchlist. Streak 🔥 of days
  played, one ❄️ freeze per rolling week; the share grid ("🎬 OpenTV #12
  🟥🟥🟩 3/6 🔥 7") goes everywhere as text, with the card picture alongside
  on iOS. A card on Explore; a profile block of this month's squares (counts
  and colours only, never a title; placing a block is Arrange, which is
  Plus). Settings → App → Daily puzzle: game on/off (history kept), a streak
  reminder OFF by default that fires once, at your hour, only on a day the
  streak would end, and "Streak on your public profile". State in `meta`
  under `puzzle.*`; analytics `puzzle_played` / `puzzle_finished {won,
  tries}` only. **Before shipping: set `PUZZLE_EPOCH` in `src/puzzle.ts` to
  the release day; after release it must never move.** The fallback pool is
  the seed library's metadata, not a curated list. The reminder rides on the
  notifications master switch like the memory does. TMDB's commercial terms
  for artwork in a game are Mahmood's call, not code's.
- **13. BUILT (10 Oct): a yearly goal — FREE, all local.** Settings → Yearly
  goal, or the profile block: how many films and how many episodes this year
  (or next). A ring per kind fills from the counts the library already keeps
  (`episodesInYear`, the new `filmsInYear`), and "3 ahead / 2 behind" is
  Goodreads' rule — the target spread evenly over the year, compared by the
  day of the year (`goalPace`, tested). Nothing is recounted and nothing
  leaves the phone. A profile block in the same system as the others: one
  ring small, both kinds wide; the public profile receives the year and four
  numbers per kind through the existing `widgets` JSON (no server change),
  behind a "Show on my profile" switch. The nudge when behind is OFF by
  default: a local notification at 19:00, at most one a week, never when
  ahead and never once the goal is done; the stamp is the booked slot, so the
  scheduler's cancel-and-replan books it again instead of losing it. Wrapped's
  year hero carries "Goal: 52 films — 61 done ✅". Six languages, namespace
  `yearlyGoal`. Known: the nudge rides on the app's master notification
  switch (the existing one-master model); the ring is drawn with per-side
  border colours on a rotated View — only a device confirms clean seams.
  Pre-existing bug noticed, not fixed: `memoryNotifiedDay` is stamped when
  scheduled, and a later sync's cancel-all drops it without re-adding, so a
  second app open before 21:00 loses that day's memory notification.

- **14. BUILT (14 Oct): half stars for films — tap stays whole, slide gives halves.**
  Researched 12 Oct: TV Time rates an episode with five labelled stars plus
  feelings, built for one quick tap; Letterboxd rates films 0.5–5 (ten steps
  shown as five stars); Trakt and IMDb use 1–10; Goodreads' longest-running
  complaint is "no half stars"; Netflix's thumbs got 2–3× more ratings than
  stars (simpler = more ratings). The cost today is real: the Letterboxd import
  rounds 3.5 to 4 and the Trakt/IMDb imports fold 7 and 8 together.
  - **Films:** five stars, half steps. A TAP is a whole star exactly as now;
    a SLIDE across the stars moves in halves with a haptic tick and the value
    shown (3.5) — nobody has to aim at half a star.
  - **Episodes:** unchanged — five whole labelled stars, TV Time's own.
  - **Stored out of ten** everywhere (the server already is): imports from
    Letterboxd, Trakt and IMDb keep their precision; stats, Wrapped and the
    community averages read the ten-point value.

- **15. BUILT (14 Oct): Simkl sync — and through it, Nuvio.** Asked for twice
  on 13 Oct: José (En Beta Permanente) said his community wants Trakt sync,
  and a TV Time Refugees member asked for Nuvio. One integration answers both.
  - **Not Trakt.** Researched 13 Oct: since ~30 Jul 2026 creating a Trakt API
    app needs Trakt VIP, and since 22 Jul a free Trakt account can connect only
    ONE community app (more needs VIP, ~$60/yr). So it costs us AND most users
    would have to pay Trakt to use it, and our audience includes r/TraktRejects.
    José was told this honestly (no promise). The read-only Trakt code from
    29 Aug is still in `src/trakt.ts` / `src/trakt-sync.ts` if Trakt reopens.
  - **Nuvio directly too — sign in with a Nuvio account (updated 13 Oct).** The
    same member replied that Movie Paradise (#1 on the Refugees table) and Seenr
    let you sign in to a Nuvio account, so users expect it. (Not confirmed from
    their store pages.) A Nuvio account is Supabase-backed and syncs progress
    across Nuvio's own apps. Its sync calls (`sync_pull_watch_progress`,
    `sync_pull_watched_items`, documented in Watchly PR #186) are unofficial and
    unversioned, so keep it in its own module, read-only, and make it fail
    quietly: a Nuvio change must cost a sync, never a library. Simkl stays the
    fallback for anyone it breaks for.
  - **Simkl instead.** Since 1 Aug 2026 Nuvio (mobile 0.4.0, TV 0.8.0) scrobbles
    to Simkl natively, and Simkl is where people leaving Trakt go. Its API is
    free with a client id and has no one-app limit. Read-only, like the Trakt
    code: Simkl is another live export and the phone stays the source of truth.
    Reuse `externalWatchesToApply` (its four refusals are already tested) and
    the Plex/Jellyfin/Stremio screen pattern. Match on `ids.tvdb` first; a
    title-only match needs a confirmation step, as Plex's does.
  - When it ships: tell José (thread in replies-log) and reply to Itsmericky
    in the Refugees #opentv thread.

- **16. BUILT (14 Oct): the TV Time importer as a library, and one open
  export format.** niceme (TV Time Refugees admin) asked the 90+ developers
  whether they'd build something shared. We offered what we already have: the
  importer is MPL-2.0, anyone may use it, and we're open to one shared
  export/import format so people can move their history between apps and are
  never stranded again. No date was promised. Worth explaining to other devs:
  `lists-prod-lists.csv` names a film by uuid only, so a list imports short
  (8 of 22 on one real export) unless the uuid is resolved across members
  (`movie-names` on the server: uuid → title, never who supplied it).
  - Pull the parser out of `src/importer.ts` into a standalone package with no
    Expo or SQLite imports, and its own tests.
  - Draft the format with any dev who wants in: shows, episodes with watch
    dates, films, ratings (out of ten, see item 14), lists, emotions.
  - Cost: it makes our strongest import easier for competitors to match. Small,
    because the code is already public and the migration wave is mostly over.

- **17. FIXED (13 Oct, on 1.7.0 → 2.0.0): Play's robots still signed in.** The
  1.6.6 Test Lab skip read only `firebase.test.lab`, and 7 more robot accounts
  arrived on 8–12 Oct from 1.6.8 and 1.7.0 builds. `modules/test-lab` now also
  checks `ActivityManager.isRunningInUserTestHarness()` and `isUserAMonkey()`.
  Check the dashboard's "Test robots" filter a day after the next Play upload.

- **18. FIXED (13 Oct, on 1.7.0 → 2.0.0): list shows named by their own TheTVDB
  id.** A show the library never held was listed as `String(tvdbId)`, published
  as "78857" for Naruto, and drawn as a "7" card. `fillMissingListNames` now
  treats an id-as-name as nameless, and the publish fingerprint counts posters
  so the repaired titles reach the profile.

- **19. BUILT (14 Oct): make shared lists look shared.** They shipped in
  1.5.0, but the screens copy the personal list so closely that the part that
  makes them worth having barely shows. Noddy won't post about them (planned
  for r/LetterboxdLists and similar) until this is done. UI only, no server change.
  - **Invite first.** An empty shared list offers only "Add shows & movies".
    The invite is buried in the ⋯ menu, but inviting is the first thing to do.
  - **Members with names and progress.** The row under the title is 24px
    avatars and "3 members". The server already sends each member's `watched`
    count, and the screen never shows it.
  - **Who added it, by name.** The adder is an 18px dot on the poster, and
    only your own tick is drawn. Show who else has watched it too.
  - **Findable.** Starting one is a toggle inside "Create a new list". Joining
    is a small "Join with a code" link, shown only when signed in. On the Lists
    screen a shared list differs from a personal one by a small mark.
  - "Sort by: added" is blue but does nothing.
  - `src/app/shared/[id].tsx` still carries the dead styles of the old row
    layout (`item`, `tick`, `inviteBox`, `member…`).

### Still to do for 2.0.0 (added 17 Oct)
- ✅ DONE 505d9e6 — **Watch List sort: two more options** Elodie (Le Sérigraphe) asked for — release date **newest first** (the reverse of today's oldest-first) and **random**. `WATCH_LIST_SORTS` in `pure.ts` + the sort sheet + `watchListSort.*` in 9 locales.
- ✅ DONE d0dfe75 — **Subscription screen shows any offer's price** (intro, win-back, promotional, creator code) — needed before Black Friday 27 Nov; today it shows `priceString` only.
- ✅ DONE d0dfe75 + backend 2.0.0-offers 4c76f78 (migration 0061, not deployed) — **Personal offers with a real countdown** set from the dashboard ("Give offer"), Apple promotional offers / Play developer-determined offers.
- ✅ Not needed — **Website privacy page** already has a Crashlytics section ("on unless you turn it off").
- ✅ DONE 505d9e6 — **Lists show name cards for shows with no poster** (habiba's public "Anime": Angelique 287494 has a TheTVDB poster, 355806 is no longer on TheTVDB). `fillMissingListPosters` only fills FILMS, so a show item with `poster: null` is published that way and never fixed; and `list/[id].tsx` has no fallback for a viewer. Fill show posters too (TheTVDB series image by tvdbId), and let the viewer resolve a missing poster by tvdbId.
- **BetaSeries import** (CSV export: episodes/series/films, no TheTVDB/TMDB ids) — needs a free BetaSeries API key to map its ids; real sample in gdpr-data/betaseries/.

- ✅ DONE 1a84e73 — **Episode plots and Explore blurbs in your language.** The structure fetch also reads TheTVDB's episode list in each non-English language of the plot chain (one request per 500 episodes per language, never per episode), falling back to English; untranslated episodes come back "" (checked live). Episodes share the show's `plotLang` stamp. English mode asks for nothing new. Explore feed cards use `meta=translations` on their existing request. TMDB-only shows and the Explore grid stay English.
- ✅ DONE 2bbf2d3 — **FIXED: shows named after their own id get their name back** (`SHOW_NAME_MISSING_WHERE`, tested on real SQLite; "1899"/"1923" untouched).

### Fixed after the 21 Oct simulator pass (3 test teams, then a re-test: 16/16 pass)
- **Email (and Google/Apple) sign-up no longer signs the new account straight back out.** The Profile tab looked up the temporary `user_p_…` handle a moment after the server renamed it and took the 404 for a deleted account; it now asks `GET /v1/me` before signing anyone out. **Also in 1.7.0/1.7.2.**
- **Restoring a backup (incl. the restore when sync is turned on) no longer gives a film the TMDB id of an older film with the same title** (a 2026 "Hope" became the 2013 one): matches within ±1 year; backups now keep every film's year. **Also in 1.7.0/1.7.2.** Rows already stamped wrong are not repaired.
- Joining a full Watch Together / shared list says "This list is full." (server code `list_full`, all 9 languages); a wrong invite code says "No list with that code." in your language. Backend: `PUT /v1/me/published` no longer 500s on an empty shelf.
- Compare refreshes on every open; Lists no longer says "No lists yet" under shared lists; Lists/Shared refresh when the app comes back.
- Changing language redraws every open screen and tab and rewrites the widgets; "Your 1 episode"; TV-time units follow each language's plurals (Polish "15 GODZIN"); "83,4K" uses the language's decimal separator; smart reminders delivered next morning / at the weekend say "is out", not "tonight"; German Wrapped title.
- Explore puzzle card shows Played / Win % / Avg. tries; iCloud/Drive sync switches are disabled (and announced so) while OpenTV sync is on; "On my services" is gone from Filters after Plus ends; "newest first" reverses same-day ties; no duplicate cast keys on the episode poll; a stray episode 0 no longer reads "31 of 30"; switching plot language refetches the library and updates an open show page.

### Faster screens, fewer requests (22 Oct)

Opening a show for the first time now asks TheTVDB and TMDB at the same time instead of one after the other. The TheTVDB login is remembered between launches, so a cold start no longer waits for a login before its first lookup. A film page makes one TMDB request instead of four or five, and none when reopened in the same session. Activity and comment lists fetch just the names of shows you don't track, four at a time, instead of downloading each show's whole record one after another. The episode pager asks for character votes only for the episode on screen. A profile you have already visited appears at once while it refreshes. Community lists fill their posters in as they arrive. The Watch List refreshes metadata three shows at a time instead of working through the whole library in bursts of twelve. Two identical TheTVDB requests made at the same moment are now sent once. The shared comment board gives up after 12 seconds instead of hanging. Shows TheTVDB has no poster for are no longer asked about on every launch.

Left: the Profile tab still refetches on focus (a cached copy could overwrite a Private toggle made seconds earlier); syncDisplayName PATCH every launch; widget poster re-downloads.

### 2.0.1 — the plan (decided 20 Oct; write-down only, nothing built)
- **Join screen reads as sign-in only** (23 Oct, a French radio editor could not find "create a profile"): "Continue with Apple / Google" creates the profile on first use, but nothing says so. Add one line under the buttons, e.g. "New here? This creates your profile.", in all 9 locales; also check the welcome-screen restore buttons ("Sign in with Google") are not mistaken for the join path.
- **Moving screen still says a Google Drive backup only restores to another Android** (found 23 Oct while fixing the blog): untrue in 2.0.0, where the iPhone welcome screen offers "Restore from Google Drive" and Drive sync runs on both. Reword in all 9 locales.

- **Android screen transitions feel wrong** (owner, 23 Oct): a pushed screen and the edit screens open with Android's default scale-and-fade ("splash") instead of sliding like iOS. Cause: the root Stack in `src/app/_layout.tsx` sets no default `animation`, so every push without its own (show, episode, settings…) gets the platform default, and the `presentation: 'modal'` screens without an animation (edit-profile, lists/create, review-movies, create-topic) fade in. Fix: `screenOptions.animation = Platform.OS === 'android' ? 'slide_from_right' : 'default'`, and `animation: 'slide_from_bottom'` on those four modals. Check swipe-down dismiss and the back gesture still work on Android.
- **Paywall still sells "Sync between your devices" as Plus** (found 23 Oct): `app/paywall.tsx` BENEFITS (~74-99) and COMPARE (~110-141) contradict the 17 Oct decision (own-cloud sync is free) and omit Watch together, Live rooms, Smart reminders and My services. Reword to "through OpenTV's server" and add the new Plus features, all 9 locales.
- **PLUS: OpenTV inside Claude and ChatGPT (an MCP server).** Bingers 1.0 ships this on its top plan ($4.99, "Icon"); ours would be part of Plus. Read tools (library, watchlist, recently watched, what's next, stats, search, "similar to") answered from the user's latest OpenTV Backup ZIP in R2; write tools (mark watched with date/rating/feeling, add to watchlist, rate) sent as sync_ops from an "assistant" device, so the phones apply them and the server still holds no watch-history table. Needs: OAuth 2.1 (PKCE + dynamic client registration) with a web sign-in page (today sign-in is app-only), a remote MCP endpoint on the Worker, consent copy that says the history goes to Anthropic/OpenAI, off by default. Only for Plus members with Backup on (that is where the copy lives); data is as fresh as the last backup. Estimate 3–5 days + tests.
- **Get people writing comments, not only reading them** (20 Oct: 12,521 comments on the server, only 27 written in OpenTV; the rest are imported TV Time archives; Attack on Titan has 31, none new). Ideas: a soft "what did you think?" right after marking an episode watched (one line, skippable, not every time); show new OpenTV comments above the archive so a thread looks alive; a gentle "be the first to comment on this episode" on empty threads.
- **Bugs found while porting screens for the 21 Oct videos** (all seen in 1.7.0 code; fix in 2.0.1):
  - **An episode reminder doesn't open the episode.** Episode notifications carry no `data`, so tapping one only opens the app where it was (`_layout.tsx`). Add the episode route to the notification and open it.
  - **Upcoming never says "Tomorrow".** `(tabs)/shows.tsx` takes noon of the air day minus today's midnight, so tomorrow is 1.5 days and rounds to 2. Compare calendar days instead.
  - **A Google Drive restore is titled "Restore from iCloud".** `import.tsx`'s `fromCloud` covers both sources, but the title and subtitle are always the iCloud strings ("downloading from your iCloud Drive"). Pick the Drive strings when the source is Drive.
  - **The welcome logo flips in Arabic.** The logo row is mirrored, so it reads "OPENTV OT". The mark should stay left of the wordmark in every language (`direction: 'ltr'` on that row).
  - **The OpenTV row on the import picker is too long** ("The export file from your other phone — in OpenTV there: Settings → Library → Backup → Export my data. A ZIP file."). It's the last row and gets cut at the bottom of the screen. Shorten it (e.g. "The file from your other phone: Settings → Library → Backup → Export my data.").
  - **The Emotion calendar draws one empty column too many.** `monthsGrid` in `pure.ts` does `round((gridEnd − gridStart)/7d) + 1`, which always adds a blank 28th column and makes every cell narrower.
- **Deferred from the 21 Oct 2.0.0 test pass** (decided 21 Oct; write-down only):
  - **Movie night** (Mahmood, 22 Oct): Watch together is episodes-only by design (a film has no position). For films: pick a film + day/time, invite friends (same invite link/code flow), a reminder before, a Live room for the film at that time, and the group's ratings afterwards. Until then a shared list ("added by / seen by") covers films.
  - **Daily puzzle home-screen widget, iPhone and Android** (Mahmood, 22 Oct): your puzzle streak, whether today is played, and how long is left today; tap opens the game. iOS = the hand-added OpenTVWidgets SwiftUI target (no plugin), Android = react-native-android-widget. Needs a native build and device testing, hence 2.0.1.
  - **CommsUni: send a comment's picture once it is approved** (Mahmood, 22 Oct). Today `/v1/commsuni/share` sends words only, because our pictures wait for approval in the dashboard. When a picture on a comment that was shared to CommsUni is approved, the server updates that CommsUni comment and attaches the image (same upstream call as the GIF attachment in `commsuni.ts` ~612); a rejected or deleted picture is never sent. Also: an author whose avatar is only a TV Time CDN URL (no `avatar_key`) shows a blank circle on CommsUni — send that URL too, or nothing.
  - **iPhone Duo, closed: put our buttons in the right-hand strip.** Apple moves top/bottom bar buttons (back, ⋯, toolbars) into the vertical strip beside the clock; the tab bar stays at the bottom. Two blockers: (1) the app must be built with Xcode 27.1, and Expo SDK 57's prebuilt `ExpoModulesJSI` fails there (`cannot find type '__ObjC::expo'`; autolinking 57.0.3 doesn't fix it) — until then the system boxes the app left of the strip (386×678); (2) our headers are drawn in JS, so even on 27.1 they won't move by themselves — move them to native header items, or place them in the strip ourselves. Then add left/right safe-area insets everywhere (native modals included). Open-screen split shipped in 2.0.0.
    - **Update 24 Oct (Mahmood: do it in 2.0.1):** blocker (1) is gone — Expo SDK 58 shipped 23 Oct "built for iOS 27 and iPhone Duo on day one" (expo.dev/blog/supporting-iphone-duo). Per that guide the rail fills itself only from native components: native Stack headers and expo-router `NativeTabs`; JS headers/tab bars "render classically" (empty top inset when unfolded, content under the 84pt rail). So: (a) upgrade 57 → 58 by hand on its own branch — **never `npx expo prebuild`** (loses OpenTVWidgets, `FirebaseApp.configure()`, the GoogleService-Info ref, Podfile polyfill, alternate icons; see CLAUDE.md), then `pod install`, Xcode 27.1, local iOS build; (b) `(tabs)/_layout.tsx` `Tabs` → `NativeTabs`; (c) move screen buttons (back, ⋯, actions) into native header items; (d) `SafeAreaView edges={['left','right']}` audit on every screen, absolute buttons use `insets.right + 16`. Optional per the guide: `expo-hinge`, `react-native-reserved-regions`, `verticalBarBehaviorIOS`. Widgets: StandBy isn't in the Duo simulator, test on a device.
  - **List sync between devices.** Custom lists are one JSON blob in `meta.customLists`; a whole-state op won't fit the server's 4096-byte payload. Needs per-list ops with stable ids (create, rename, delete, item add/remove, reorder) + apply + seed. Or move private lists onto the shared-lists server path.
  - **Two devices, two libraries, one profile.** The Profile name (`getMeta('username')`) and comment count (local archive) come from each phone, so they disagree. Decide which wins; a second device adopting the publisher's imported comments needs text+day matching (`own-comment-sync.ts:86` skips `imported_at` rows).
  - **Thread tab count stops at the first page** ("OpenTV (25)" with 41). The API returns no total; show "25+" while `next_cursor` is set, or add a total server-side.
  - **Arabic: Western digits left in strings.** `{{count}}` is interpolated raw (`yearlyGoal.behind`, `nudgeFilms/Episodes`, `refreshingProgress`), and "5" is hard-coded in `show.communityVotes` / `halfStars.value`. Needs formatted variables or a global i18n number formatter across 9 locales.
  - **Still not synced between devices:** favourite order, chosen poster/backdrop, Fix match re-keying, main-shelf order.
  - **`DELETE /v1/sync` still deletes this device's own ops that other devices haven't pulled** — needs a per-device cursor on the server.
  - **Rare Android native crash** (once in ~10 cold starts on a loaded emulator): SIGSEGV in `MountingCoordinator::pullTransaction`, React Native core only. Watch Crashlytics after 2.0.0.
  - Small ones: composer toolbar gap above the Android keyboard (`paddingBottom` keeps `insets.bottom`); email/set-password/support/prompt-modal keep `KeyboardAvoidingView` off on Android; the Arabic Lists shelf member badge sits far from its card; GIF picker items are all labelled "GIF"; Activity shows "No activity yet" until pull-to-refresh on first visit; shared list has no pull-to-refresh.
- **More alternate app icons, generic themes only** (CRT TV, VHS, popcorn, film reel, noir black-and-white, sci-fi neon, mosaic) alongside Halloween/Christmas; Plus like the existing ones. NEVER icons that reference a real show, character, logo or network (Apple 4.1(c)/5.2.1; the 1.6.8 rejection). Name them generically; never mention a show in their names, screenshots or metadata.

### Added 18 Oct: more people from the stores
- ✅ BUILT — **Native rating sheet** (`expo-store-review` pinned at 57.0.1; 57.0.2+ calls `SceneGeometry`, which our expo-modules-core lacks). Import and fresh-start moments now ask with Apple's / Play's in-app control instead of an Alert that leaves for the store; the Alert stays as the fallback. New third moment: after sharing a Wrapped card (native only). Needs `pod install` + a real build to confirm.
- **Store listings (ASO) in all 9 languages** — name, subtitle, keywords, Play short description, first screenshots. No app update needed; changed in App Store Connect / Play Console. Review in `outreach/aso-review-2026-10-18.md`.
- **Featuring nominations** — Apple (App Store Connect → Featuring → Nominations, "App Enhancements") and Google Play, sent 2–3 weeks before 2.0.0 ships.

### Decided 17 Oct: sync goes free, Plus gets new value
- ✅ BUILT (merged) — **2.0.0: device sync through the user's own iCloud / Google Drive is FREE** (Drive on iPhone too; iPhone ↔ Android). Our server sync and OpenTV Backup stay Plus. Final, no going back (Mahmood). Branch `2.0.0-cloud-sync`.
- ✅ BUILT (merged; not in the OpenTV-server backup ZIP) — **2.0.0, FREE: private notes on any show, film or episode** (on the phone only).
- ✅ BUILT (merged) — **2.0.0, FREE: compare with the people you follow** (the "coming soon" link on Stats).
- ✅ BUILT (merged) — **2.0.0, PLUS: smart episode reminders** (e.g. an hour after airing, weekends only, when the whole season is out). The plain episode notification stays free.
- ✅ BUILT (merged; ~120 TMDB calls/phone/day max) — **2.0.0 (moved up from 2.0.1), PLUS: "tell me when it's on my services"** — pick your streaming services; a notification when a watchlist title arrives on one in your country, plus a "my services only" filter. On-device TMDB checks, no server.
- Custom posters/backdrops: already Plus through the profile blocks; nothing to add.

### Built 14 Oct — what each branch did (merged into 2.0.0; nothing on a device yet)

- **Friends feed** (`2.0.0-feed`, backend migration 0055). Explore → Activity shows what the people you follow rated, felt, said and picked as a favourite character over the last seven days, newest first, with no archive rows. Anything you haven't watched is locked ON THE PHONE (`hasWatchedTarget`): the card keeps the verb, hides the content and opens the show. The request says nothing about your progress. Refreshes ask only for what's newer than a 100-card cache, at most once a minute, and someone who never joined sends nothing. A free switch, "Show my reactions to followers", keeps you out of other people's feeds. The three indexes are forced with `INDEXED BY` because SQLite picked the older activity indexes and read a week of everyone's activity. D1: about 470 rows cold, 110 per refresh, 900 per reader per day. Stars in the feed are still whole.
- **Watching together** (`2.0.0-together` + `-together-phone`, migration 0056). A together is a shared list of one show. The only thing it sends is a cursor, the furthest episode of that show you've marked watched, published 1.2 s after a mark and only when it moved. Starting one needs Plus. Joining, reading, moving, leaving and deleting are free, even after a lapse. At most five people. The show page gets a strip ("Ali is 2 episodes ahead").
- **Live room** (`2.0.0-room` + `-room-phone`, Durable Object migration v1, no D1 table). There is one Durable Object per episode-night, open 48 h from midnight UTC on the air date, after which an alarm `deleteAll()`s. The door does two D1 statements, and the count teaser costs none. The phone sends `join` only once the episode is marked watched on it. Reactions are the twelve feelings, one a second, and the last 50 are kept for late joiners. Blocks apply in both directions. Migration 0059 indexes `blocks.blocked_id` for the door. **At release:** add the live-room sentence to `docs/privacy.html` (the text is in `.worktrees/room/REPORT.md`). Also add the together sentence: "If you watch a show together with someone, the furthest episode you have watched of that show is shared with the people you invite — nothing else."
- **Half stars** (`2.0.0-half-stars`). Covered in item 14. Film ratings are now stored out of ten, and existing ones were doubled once in the same transaction as the `movieStarsScale` flag. Tonight's "your rating out of 10" was reading 1–5 for films; it's right now.
- **Simkl and Nuvio** (`2.0.0-simkl`). Covered in item 15. Read-only, through `externalWatchesToApply`, with Simkl's dates kept. **Needs** the Simkl client id (simkl.com/settings/developer/new, AUTH V2) in the gitignored `src/simkl-key.ts`. Ask Simkl whether read-only use satisfies their API rule 2. Nuvio now has public docs (v1.3), and the code still fails quietly.
- **Importer library** (`2.0.0-importer-lib`). `packages/tvtime-export` (MPL-2.0) produces byte-identical results on three real exports. `docs/OPEN-EXPORT-FORMAT.md` is a 0.1 draft.
- **Shared lists look shared** (item 19, in `-together-phone`). Invite first; members are named with "n of m"; every poster says who added it and who has seen it; there's a "Shared with friends" section on Lists; the dead "Sort by" line is gone.
- **Plots in your language** (`2.0.0-plot-language`). Asked for by an Italian Play review on 14 Oct: the app was in Italian and every plot in English, because the show fetch hard-coded `eng`. Plots now follow the app language, with TheTVDB `ita`/`ara`/`fra`/`spa` and, for pt-BR, `pt` then `por`, always falling back to English. Settings → Plot language → English restores the old behaviour. Each cached plot records the language it was asked for (`plotLang`), so changing the setting refreshes through the normal background sync, never all at once. Titles never change. Episode plots and Explore blurbs are still English. The TMDB film plot on the film screen isn't cached and costs one request per open in non-English mode.
- **VoiceOver and TalkBack** (`2.0.0-a11y`). Every control has a role and a label, and titles are headers. Sheets whose backdrop wrapped them were one silent element on iPhone; they're now modal to the reader, and two-finger Z closes them. Second controls in a row are offered as custom actions. Only a real VoiceOver pass can settle the focus order, how grouped cards read, and the focus trap in a `transparentModal`.

## 1.6.7 — submitted 7 Oct 2026 (Android 84, iOS 68)

Creator codes, and nothing else, so a podcast's listeners could get Plus at
half price as soon as the episode airs.

- **"Have a code?" on the OpenTV Plus screen.** iPhone opens Apple's own
  redeem sheet (offer codes `ENBETA`, `ENBETAYEAR`; Apple forbids an app
  unlocking a price with a code of its own). Android checks the code against
  the RevenueCat offering's metadata (`creator_codes`, code → last day) and
  buys the base plan's developer-determined `creator` offer — 50% for three
  months, or the first year at half price — tagging the customer
  `creator_code`. Codes start and end from the RevenueCat dashboard, no
  release. The Play offers carry `rc-ignore-offer` so nobody gets the
  discount by default.

## Ideas — no version yet

Not promised. A version number goes on one when it is decided.

- **Jump to an episode on long shows** (Arabic Telegram channel admin, 26 Oct, Boruto, 293 episodes): instead of scrolling down to the episode you're on, a way at the top to say "I'm at episode N" and mark everything before it. Kept as TV Time's design for now (Mahmood: changes to marking need studying first, TV Time users expect it as it was).

- **MCP: talk to your library from ChatGPT or Claude** (seen on Achriom, 10
  Oct). Only possible for Plus with cloud backup on — the backup is the one
  copy of a library the server holds — so free users' history still never
  leaves the phone. Needs an MCP endpoint on the Worker, OAuth for the
  connectors, reading the backup server-side, and "mark watched" written as a
  sync op the phone applies. 1–2 weeks, more server load, niche. After the
  friends feed proves itself, not before.

## 1.6.8 — submitted 9 Oct 2026 (resubmitted as Android 95, iOS 73)

- **The phone says why it didn't publish** (added 9 Oct, rebuilt into 1.6.8). @l8x, asmo,
  laurystomq, burhan and rewater use the app daily and have never sent their
  totals ("imported, not sent yet" on the dashboard). Every exit in
  `publishProfile` is silent, so the server can't tell which one. The phone now
  keeps a short code (`ok`, `empty`, `seed`, `no_token`, `fingerprint_failed`,
  `build_failed`, `error:<code>`) and sends it as `X-OpenTV-Publish`. The server
  stores it once a day next to `app_version` (migration 0051, already live). Once
  these members are on 1.6.8, the dashboard names the reason, then fix that exit.


Everything below was built on the 1.6.7 branch; on 7 Oct 1.6.7 was cut down to
the creator codes alone so they could reach José's listeners quickly, and this
work moved to 1.6.8 unchanged.

- **Seasonal looks** (8 Oct). Switched on from the dashboard (Event dropdown,
  seven events: Halloween, Day of the Dead, Christmas, New Year, Valentine's,
  Ramadan & Eid, Awards season), never by date. A look is a decoration on the
  avatar, two companions, a ring with an optional glow and an effect that
  crosses the banner (profile, and once over show and film pages). Free keeps
  or removes the running event's own look; Plus picks any part of any season
  and keeps it. Edit profile has an Avatar decoration row. A tint on the banner
  was tried twice and dropped — it drew a band either way.
- **The season on the loading screen** (8 Oct): the system's launch screen
  cannot know about an event, so the first frame lays the same plain logo over
  it and turns it into the season's — the pumpkin or the snowman as the O,
  bats or snow crossing — then fades (~1 s, once per launch, dark mode, only
  while the dashboard has an event on, never taking a tap; it waits for the
  logo to load and steps aside after a second without it). The Christmas icon's
  O is now a snowman, as Halloween's is a pumpkin; Halloween and Christmas
  templates; the banner picker's OpenTV tab (our twelve banners, free).
- **Alternate app icons work** (8 Oct): `expo-alternate-app-icons`; iOS icon
  sets added to the asset catalog by hand (prebuild is never run), Android
  from the plugin. Halloween and Christmas icons added.
- **Profile templates** (8 Oct, Plus). Edit profile → Profile templates: ten
  made ones (our own banner art, two colours, a layout, blocks) built around a
  persona — hero block first, squares in pairs, favourites before numbers —
  and up to ten made from the reader's own shows and films (the title's
  artwork, its colours). Those are made once and remade only when the set of
  titles changes. Applying sets the accent LAST: it restarts the app, and set
  first it cut the banner off mid-copy.
- **A block's options while arranging** (8 Oct): tap a block → style (Stats:
  row / grid / compact; counts: row / grid — `Placed.look`, published), size,
  replace in place, remove.
- **The banner picker can leave your colours alone** ("Take the banner's
  colours", remembered). **The backup banner closes for a week.** **"What
  interests you most"** is a row of chips.

- **OpenTV Backup turns sync on only once a copy has landed** (8 Oct). A
  subscriber's first upload failed ("needs Plus" while the purchase was still
  reaching the server), backup was switched off — and sync was switched on two
  lines later regardless. Five days of sync, no backup, and a green "sync on"
  that read as safe. Nothing is switched on by a failure now. (1.6.6's repair
  already reconnects a phone stuck in that state.)


- **A backup that never left is made on the next open** (7 Oct). The OpenTV
  backup ran on leaving the app and a minute after a change; iOS could suspend
  the app before either finished, and nothing tried again — a subscriber
  (@srh_03) marked 639 episodes over four days with no new copy on the server
  (last 3 Oct; "Back up now" on 7 Oct sent it). Now every open asks again,
  8 s after the screen settles; an unchanged library is a skip.
- **The bell opens the inbox again** (6 Oct). 21 Sep's "eight rows become
  one" (8648a15) put the notification SETTINGS in app/notifications.tsx — the
  inbox's own file — so from 1.6.4 to 1.6.6 the bell opened switches, and the
  TV Time notification archive, follows, likes, replies, follow requests and
  the dashboard's messages were unreachable. Restored as /inbox; a gear there
  opens the settings; a dashboard message is a row that opens /support, and its
  push (with no place of its own) opens the inbox.
- **Message the developer** (6 Oct). Nobody could reach the developer from
  inside the app — the dashboard's Message was one-way, the rest were Discord
  and Reddit — so a library that lost 1,106 episodes in a day could not even
  be asked about. Settings → "Message the developer" opens one private thread
  (`/support`); the dashboard's new Messages section lists threads with an
  unread count and replies; a reply is a push that opens the thread. Needs an
  account (a reply is addressed to one); without one, sign-in comes back
  here. Server live (0050, 6 Oct; 30 messages a person a day; deleted with the
  account). Checked: server tests, the sign-in screen on the simulator — the
  signed-in thread itself not yet on a device.
- **A notification can open a place in the app** (6 Oct): `route` from a
  closed list (`MESSAGE_ROUTES` — Cloud Backup, Plus, Join, Settings, sign-in
  then Cloud Backup), the same list on the server; the dashboard's Message asks
  where a tap should open. Server live; the app half is in 1.6.7.
- **Plus with no account is told** (6 Oct): the backup they paid for cannot
  run, and nothing said so. One local notification a day later ("Your library
  isn't backed up yet" → sign in → Cloud Backup), cancelled by signing in;
  the profile's "Cloud backup is off" banner already covered the in-app half.
- **No username without the community**: the dashboard shows "no username"
  for an account only; the placeholder is an internal key nobody sees, and the
  app never asks for a handle until somebody joins.
- **Play's test robots can't make an email account either** (6 Oct). 1.6.6
  stopped them signing in with Google (`isTestLab`); email sign-up had no such
  check, and a made-up address would leave an unconfirmed account. Built.
- **Comments are for the community** (the owner, 6 Oct). Somebody who has not
  joined — no account, or an account for backup only — reads no comments at
  all (OpenTV's or CommsUni's) and fetches nothing; a card says so, with Join.
  **Built.** And the server now knows who joined (`profiles.joined_at`, 0049,
  live 6 Oct: 128 members, 13 account-only, backfilled from what only members
  do; publishing marks it for any app version): account-only people are out of
  user search, public profiles and friend matches, and the dashboard says
  "account only" with their Sync changes counted. 1.6.7 also calls
  `POST /v1/me/join` the moment somebody joins.
- **HIGH PRIORITY — "Add your shows" for a fresh start** (5 Oct). **Step 1
  built** (`pick-shows.tsx`): after "your name", a grid of this week's trending
  series (TVDB) with search; one tap picks (yellow check), "Continue · n" adds
  them, Skip finishes onboarding; also the empty Shows tab's button. Names
  come in the reader's language, else English (trending carries original
  titles — 兰香如故, らんま½). **Step 2 built** (6 Oct): each pick gets Not
  started / Up to date / Partway, an S·E stepper whose episode number can be
  typed (Black Clover's season 1 is 170 episodes); aired, numbered episodes
  only, ticked "now" like the show screen's Mark all. Tested on the iPhone
  simulator. **Step 3 built** (6 Oct): "Films you've seen", the same grid of
  trending films (fresh start only — from the Shows tab it ends at shows); a
  pick is a watched film. Skipping shows goes on to films. A fresh start
  goes welcome → setup-profile → an EMPTY library, and nothing helps fill it:
  41 of 141 accounts have no library at all. TV Time's first minute was the
  fix, so copy its shape:
  1. **A grid of popular show posters** (TMDB trending/popular, the reader's
     language), a search bar on top; one tap adds (yellow check), a counter
     "5 added" and a Continue that lights up from one.
  2. **"Where are you?"** for each one picked: Not started / Up to date /
     up to S_E_ on a quick picker — never ticking episode by episode.
  3. **The same for films** ("films you've seen"), skippable.
  4. Land on a library that is already full, with stats moving: the first
     30 seconds decide whether they stay.
  Also offered from an empty Shows tab, not only at onboarding. Measure:
  the share of new accounts with "no library yet" on the dashboard.
- **Backup in the first minute on Android too, and a way back in** (5 Oct).
  An account protects nothing for a free user: OpenTV's own backup and Sync
  are Plus. What protects a free library is iCloud (iPhone, already asked for
  on the welcome screen) and Google Drive (Android, built, free, no OpenTV
  account — but hidden in the Backup screen). So, never "make an account":
  - **Android, "Start fresh" and import**: the same step iPhone has for
    iCloud — "Back up to Google Drive", one tap (`connectDrive`), skippable.
    **Built** (6 Oct): at Get started, when Drive is not connected; NOT yet
    run on an Android device (the emulator only holds the 1.6.5 store build).
    The welcome screen already had "Restore from Google Drive" (Android) and
    "Restore a backup" (sign in → OpenTV Backup), which is the "I have an
    account" path, and Profile already carries the skipped-it reminder — its
    "Turn on Drive backup" now opens Backup, not the old Data tab.
  - **Welcome gets "I have an account"** → the existing account-only
    `/sign-in` → the library comes back from the OpenTV backup. For anyone
    changing phones or reinstalling; missing today.
  - **One reminder if they skipped**, when the library reaches ~10 shows:
    Android without Drive → "turn on the Google Drive backup"; iPhone without
    iCloud → "turn on iCloud". Never an account for a free user.
  - **Android welcome gets "Restore from Google Drive"**, as iPhone has
    "Restore from iCloud". Built already (`findDriveBackup`,
    `restoreFromDrive`), just not offered on the first screen.
- **After buying Plus, ask for the account — for the backup they paid for**
  (5 Oct). Today `turnOnBackupForNewPlus` only fires when already signed in:
  a buyer with no account gets no Cloud Backup and is never told, and the
  purchase stays anonymous (Mark, 2 Oct). Right after a successful purchase:
  "🎉 Welcome to Plus" with **Cloud Backup + Sync, switched ON**, "sign in with
  Apple or Google so your library is saved and on all your devices",
  [Sign in] [Not now].
  - Switch on + signed in → backup and Sync start, and the purchase is tied
    to the account (no more anonymous purchases).
  - Switch off → no account asked; Plus works on this device without backup.
  - "Not now" → nothing forced; the Plus screen keeps one quiet line, "Cloud
    Backup is waiting — sign in to turn it on".
  Apple forbids requiring an account to BUY; asking afterwards for an optional
  feature is fine.
  **Built, smaller** (6 Oct): Plus's thank-you screen, for a buyer with no
  account, carries "One more step for your backup" → Sign in → OpenTV Backup
  (which turns Backup + Sync on, as before). Not a switch: closing the screen
  is "Not now", and the three reminders (day 1, 4, 10) follow. Fixes UX #8.
  Checked on the iPhone simulator.

- **From the 5 Oct UX walkthrough** (`UX-WALKTHROUGH-2026-10-05.md` at the
  workspace root has the detail and file lines; #1–#3 shipped in 1.6.6).
  **Done 6 Oct:** #4 (Plus and Join banners wait for a library), #5 (Tonight
  waits for something to watch), #6 (the non-member line and pencil were
  unreachable behind the comments gate — deleted), #7 (setupProfile.sub and
  explore.noActivityCaption rewritten; search.comingSoon sits on the hidden
  Groups tab), #8 (Plus thank-you), #9 in part ("Display name", and Member
  since only on the demo library — sign out stays absent ON PURPOSE: one
  device, one account, 11 Aug), #10 (Drive step):
  - A fresh start lands on Profile under two promos (Plus, join) — hide both
    while the library is empty (#4).
  - The Shows tab's first row, "Tonight", opens the paywall for a free user
    with an empty library (#5).
  - Comments tell non-members "what you write stays private until you join",
    but the pencil sends them to /join (#6).
  - Strings that still say accounts don't exist: `setupProfile.sub`,
    `explore.noActivityCaption`, `search.comingSoon` (#7).
  - The Plus thank-you says "everything is unlocked" to a buyer with no
    account, whose backup and Sync don't work (#8 — the post-purchase account
    step above fixes it).
  - Settings → Account: "Member since" says Today for everyone; "Username" is
    the local name, not the @handle; the account row can't be tapped and there
    is no sign out (#9).
  - The Android welcome never mentions Google Drive backup (#10 — the
    first-minute backup step above).
- **Checked against the code on 8 Oct**: of the UX list above, #4–#6, #8 and
  #10 shipped in this branch; #7's "coming soon" is unreachable (the Groups
  tab is filtered out) and #9 shows the real "Member since" for an account.
  From 1.6.6's "rest": the dev Plus route is a 30-day grant (29 Sep), Test Lab
  skips sign-in (`modules/test-lab`), R8 is on (`enableMinifyInReleaseBuilds`),
  Settings has one Community and one data section. Still open: the
  portrait-only lock on tablets, and an Android device pass (below).
- **CommsUni, what is left of facc's list** (all optional 💠): a rating on a
  new comment, editing your own comment's spoiler flag, and "more" on a reply
  thread with over 50 replies. Pictures and GIFs to CommsUni wait on their
  host allowlist (and photos on our own scanning).

## 1.6.6 — built 4 Oct 2026 (Android 83, iOS 67; replaces 66 / 50)

### TV Time's comments are back — CommsUni

- Every show, episode and film shows the archived TV Time comments and other
  apps' comments, in their own CommsUni tab beside OpenTV's (most liked /
  newest), each labelled with its source; a comment opens on its own page
  with its replies.
- Their pictures: archive images are granted once per picture and the BYTES are
  cached at our edge for a month (never the five-minute signed URL); external
  GIFs load directly. Generated archive avatars (SVG) now draw.
- Your own imported TV Time comments get their lost pictures back from the
  archive, by the original comment id the export carried.
- Share your comments there: asked once (share or keep on OpenTV, then which
  name), changeable in Settings. The server shares only comments already saved
  on OpenTV, by id — our moderation before anything leaves. Words only;
  deleting here deletes there.
- Writing is TV Time's way again: a yellow pencil opens a full writing screen.
- One thread, **OpenTV's comments first, then CommsUni's** under a "Comments by
  CommsUni.tv" divider; CommsUni's copies of OpenTV comments are dropped; every
  OpenTV comment carries the OPENTV pill; names show as display name with
  @username beside the date. No sort buttons (most liked first).
- **Reply to a CommsUni comment** (yellow pencil on its page, consent first;
  your own replies have Delete). The server applies our body rules and an
  hourly cap before anything leaves.
- Comment pictures cached to disk (expo-image); a picture no longer restarts or
  reloads on every visit.

### The banner

- **Drag to choose what shows, pinch to zoom**, on a see-through layer over the
  real profile; the **yellow handle resizes** the banner (Plus); **Smooth edge**
  melts it into the page (smootherstep, on the page's real colour); **Banner
  overlay** slider and colour (Auto or a chosen colour). Visitors see it the
  same way (`cover_frame`).
- **Upload your own GIF (Plus, 8 MB) or photo** as a banner.
- **A new banner always sets the theme from its colours** — GIFs and uploads
  through their blurhash, muted artwork through a gentler second pass; black and
  white gives a neutral theme. **Theme colours** is in Edit profile and the
  adjuster, with **Reset to OpenTV colours**.
- The picture follows the band: collapsing keeps its middle, pulling down grows
  it. GIF search: one request per pause, WebP previews, scrolls to the top.

### Plus

- **Bought before the account was named?** RevenueCat is told who the buyer is
  at sign-in, and the phone reports its anonymous purchase id so the server
  attaches it (a subscriber paid 53 seconds before their account existed, 3 Oct).
- **Cloud Backup (and Sync) switch on by themselves** for a subscriber, once,
  with a message — never over a chosen destination, never again once turned off.

### Also

- **Change your username** in Edit profile (dots allowed: `itsnoddy.dev`).
- **Fresh start**: offered the community, asked for a rating at 25 episodes; the
  keyboard no longer pops up over a show after marking a season.
- "Joined …" is remembered, with a skeleton line the first time.
- **An import is published straight away**: totals and shelves go up when the
  import finishes, not at the next launch — @burhan and @mary imported, closed
  the app, and read "no library yet" to everyone. The dashboard now tells
  "imported, not sent yet" apart from "no library yet".
- **Sync turns Cloud Backup on**, the other half of the rule below: a second
  device on a backed-up account synced but never backed up (@test, 4 Oct).
- **Comments in two tabs, OpenTV | CommsUni** (Movie Paradise's layout). Opens
  on OpenTV when it has comments, else CommsUni — the full board, unfiltered
  (partner guide §9). The tabs show while CommsUni loads, with a spinner,
  instead of "no comments" and then a jump. Replaces the merged list with its divider (`mergeThread` deleted).
- **Coming back to the app froze it, sometimes**: leaving after a change built
  a full library ZIP for iCloud AND another for the OpenTV server (and Drive),
  on the JS thread; iOS suspended it mid-way and the rest ran on return. Now
  one ZIP per change, shared (`libraryZip`), and pictures are read as native
  bytes instead of base64 plus a per-byte loop.
- **The profile reached the server late**: 8 films sat on the owner's phone
  for 11+ hours of use before the server heard of them (5 Oct). Publishing ran
  only at launch, behind four awaited steps, and on return from background.
  Now also once a minute while the app is open (an unchanged minute is a few
  local COUNTs, no request), and never two runs at once.
- **facc's CommsUni checklist (5 Oct)**, every required item:
  - **Filters**: source (all by default, from the sources catalogue) and
    language (chips with their counts), both asked of CommsUni's server —
    never a page thinned out here (§9). A third sort, **Top** (`most_relevant`).
  - **The CommsUni tab shows its count** — the first page's
    `include=language_counts`, summed: no extra request.
  - **Report** on every CommsUni comment (spam, abuse, spoiler, sexual,
    illegal, other), and on an archived TV Time comment also **"this is mine"**
    (hide / claim later) — never offered on other apps' rows. Hidden for the
    reader once accepted. New `POST /v1/commsuni/report`, 20 an hour.
  - **A rename or a new picture reaches the other apps at once**, not on the
    next comment (`refreshCommsuniProfile` after a display name, handle or
    avatar change; only for somebody sharing).
  - **Replies two levels deep**: "Show replies (n)" under a reply that has
    its own, fetched with `parent=`; answering a reply fills in "@name" and
    goes to that reply (the server flattens). The attribution sits on a
    comment's own page too.
  - **"Sending…"** on a new comment until the server has it.
  - Languages by their own names ("Português", "العربية"), one chip per
    language (en, en-US, en-GB were three "English"; `und` is not one),
    counts grouped,
    the reader's own language first.
- **A reply shows the moment it is sent** (5 Oct): CommsUni's reads are a
  snapshot a few seconds behind, so the reload straight after a send came back
  without it, and our server kept that copy a minute — the first reply never
  appeared and the second showed only the first. Now it is drawn at once and
  the list is asked again after 8 seconds — at the TOP, where CommsUni's
  newest-first list puts it, so it no longer jumps from bottom to top.
- **Deleting your reply removes it at once** — the just-sent copy put it back
  until a refresh. Your own replies show your display name from the first
  moment (CommsUni's name), and carry no Translate.
- **No Translate on a comment already in your language** (CommsUni tells us
  the language): the tap did nothing and the link vanished.
- **A CommsUni reply has a comment's tools**: a spoiler flag and a GIF — the
  GIF on Plus, as a picture on a comment is everywhere else, checked by the
  server too (sent
  as its GIPHY address — CommsUni stores links, from hosts allowlisted for our
  source). Until facc allowlists GIPHY, a reply with words goes without the
  GIF and a GIF-only one says so. No photo yet: ours are not served publicly
  until they can be scanned. The tools sit above the keyboard.
- **Android can restore from Google Drive** (5 Oct UX walkthrough, #1): the
  backup was written but nothing read it back — `restoreFromDrive` had no
  caller, and "Restore a backup" only asks OpenTV's server, so a Drive user was
  told there was nothing. The Android welcome now offers "Restore from Google
  Drive" → sign in to Google (not joining) → the same restore screen as iCloud.
- **Explore → Groups hidden** (#2): a mockup with made-up member counts
  ("54.9K") and a Join that did nothing; Search's "Groups — coming soon" tab
  too. The code stays for when groups are real.
- **Cloud Backup → OpenTV asks for Plus first** (#3): a free user was sent to
  sign in, and only then told it needs Plus, with no way to buy. Now straight
  to the paywall.
- **Space between the tabs and the first OpenTV comment.**
- **Picking artwork froze the app for seconds**: its colours came from decoding
  the 1280-px JPEG in JavaScript (jpeg-js), right as the adjuster opened. Now
  read natively from the saved file (`paletteFromImage`), GIPHY stills too;
  jpeg-js removed.
- **"What's new" dialog** (OT logo, version pill, a tinted card per item),
  once per version, for people who updated (never on a
  new install); ✕ or "Got it" closes it. Six languages. New version = new row
  in `NOTES` (whats-new.tsx) plus its keys.
- **Translate on CommsUni comments**, under a show, an episode and on a
  comment's own page — the same link as OpenTV's own.
- **"Show more" on an episode's CommsUni comments** did nothing: page two's
  KV cache key was 520 bytes, over KV's 512 (shows fit at 506). Server only.
- **CommsUni off switch** on the dashboard: one tap stops the archive on every
  phone, no app update (server only).

- **Stremio**: sign in once; episodes marked watched there are ticked off here
  (tracked shows only, read-only).
- **The friends already here** on the join screen; a message from OpenTV to one
  person arrives as a push; the push token is refreshed every launch.
- **Profile**: no longer rebuilds every block on each return (old layouts got
  random ids), refreshes after a closing film has closed, hides the grid until
  measured; swipe-down closes immediately instead of springing back first.
- **Cloud backup to OpenTV turns sync on**, also for backups older than sync;
  signing in asks the server for Plus at once; Plus screen lists backup, sync
  and the calendar.
- Comments: approved pictures reach your other devices; an empty picture box no
  longer shows; Wrapped shares with square corners and the OT logo.
- Code shrinking (R8) for Play; Google's pre-launch robots skip sign-in; the
  developer test-data button is gone; one Account section in Settings.

## 1.6.6 — the plan (was 1.6.5)

Decided 29 Sep 2026, after 1.6.4 went to both stores. In this order:

1. **Cloudflare back to the free plan before 27 Oct** (server only, no app
   release). D1 reads 7.7M rows a day against a 5M free cap; the Workers Paid
   plan is a stopgap. Find the worst queries (`wrangler d1 insights`), fix or
   index them, confirm well under 5M, then downgrade before the renewal.

2. **CommsUni comments — the headline.** Everybody's archived TV Time comments
   under an episode, beside OpenTV's own. What exists: the client
   (`src/commsuni.ts`), the consent routes (`/v1/commsuni/consent`), the key as
   a Worker secret, and `tvtimeUuid` on imported comments. What is missing is
   the feature itself:
   - a Worker route that fetches comments from CommsUni with the key and
     caches them — the key stays on our server, and one reader's page never
     costs a request per viewer (promised to CommsUni's owner, 29 Sep)
   - the consent sheet, asked once
   - the archive comments under an episode, marked as from the archive
   - the comment pictures CommsUni kept, inside the TV Time import
   - and then the CommsUni video, filmed from the real screens

3. **What real users are hitting now**: the one ANR Play reports on 1.6.3,
   and reconnection, which misses four importers in five (why the whole
   community has five follows).

4. **The approval screen on the dashboard** — the server approves a GIF once
   for everybody (1.6.4) but there is nowhere to press it, and 33 pictures are
   waiting.

5. **Code shrinking for Google Play** (R8, via `expo-build-properties`): Play
   reports obfuscation at 2%, deadline Feb 2027. Needs a full Android pass —
   shrinking can break reflection in React Native.

6. **The rest:**
   - Settings — the duplicate "Your data" / "Community" sections
   - one screen for account, backup, sync and server
   - "3 of your TV Time friends are already here", and a message to one person
   - the developer Plus route counts as "paying" on the dashboard; make it a grant
   - Google's pre-launch robots sign in on every Play upload (10 accounts by
     29 Sep, deleted; the dashboard now tags and excludes them). Skip account
     creation on Firebase Test Lab (`firebase.test.lab` system setting) —
     needs a small native Android read
   - an Android device pass of everything 1.6.4 only tested on iPhone,
     Arabic right to left included
   - tablets and Chromebooks: drop the portrait-only lock (Play recommendation)

## 1.6.5 — building 1 Oct 2026

A Wrapped release, cut from 1.6.4 the day September's Wrapped arrived and
was not something anybody would post. The work planned as 1.6.5 (on its own
branch) becomes 1.6.6.

### Wrapped, the month deck rebuilt

September — five films, no shows — came out as "you definitely had a type",
three of the five posters, "THE LOYALIST · 0 shows you stayed with" and a
calendar of grey squares. Every one of those was a real fault: the type was
read only from shows, the cards were never given the films as a list, and a
card appeared whether or not the month had anything to put on it.

The month is now up to fourteen cards, each shown only when the month has its
subject — no card renders a zero:

- **Now showing** — a cinema marquee with the month's hours, lobby posters under it
- **Everything I watched** — every title on film strips, dates or episode counts in the rebate
- **My top titles** — the month ranked by time per title
- **Film of the month** — a ticket stub: poster, your stars, runtime, the date you saw it
- **Top show**, **genres** as one bar, **my biggest day** as a TV listing (or the show itself when it was one show all day)
- **When I watch** (24 hours), **my night** (the day of the week), **my verdict** (your stars)
- **New vs. again**, **first and last**, **your type** on a yellow stamp, and the closing card with every title by name

The watching type learns three film types — the film purist, the double
feature, the night owl — so a month of films is never read through shows.
Years keep their deck. Wrapped is back in Settings, under Make it yours.

## 1.6.4 — building 29 Sep 2026

Tested on 28–29 Sep on an iOS 27 simulator and a real iPhone — see
`RELEASE-TESTS.md`. The subscriber who paid with no account on 28 Sep is the
reason the account path was tested end to end: on 1.6.3 their cloud backup
said "Backup failed" and nothing else. Found and fixed during that testing:

- **"Needs Plus" read as "the server could not be reached"** — `plus_required`
  and `list_full` were missing from the codes the app recognises, so every 402
  became `unknown`. Live in 1.6.3.
- **Email sign-up forgot why it was opened**: confirming the address landed on
  the profile with no backup made, and ran the join steps for an account that
  had not asked to join.
- **A purchase made before sign-in** reaches the server a few seconds after
  sign-in; the first backup now waits for it instead of switching itself off.
- **Sessions expired after seven days and nothing renewed them** — members were
  silently signed out a week after signing in, and sync and backup stopped. The
  server now issues 60-day tokens and renews them on launch.
- The profile tells a Plus subscriber when cloud backup is off or failing; the
  reminders banner can be closed; a theme applies without reopening the app;
  one show can no longer hold an import on "115 / 116" for ever.

### The original plan


**THE SCOPE, decided 21 Sep 2026** and written down because a release with
everything in it is a release with half of it untested.

In: the splash that never finishes · an account that is not a profile · the
pictures CommsUni kept · the open screen that does not refresh · one backup
key per device · settings somebody can find their way around · one approval
queue behind every picture · and an IMDb importer, asked for by a stranger.

Deferred to 1.6.5: the friends already here, answering one person, and the
reconnection that drops four importers in five. All real, none of them urgent.

### The splash that never finishes

`runStartupRepairs` sees `reimportRev` behind `REIMPORT_REV` and re-runs the
whole preserved ZIP through the importer on the first launch after an import.
Watched on 19 Sep: it downloaded the comment images, then wrote nothing for
over fifteen minutes while holding the splash, with the CPU at 8% — which was
the Popcorn game animating, not import work.

NOT NEW, AND THAT IS THE REASON TO FIX IT. `REIMPORT_REV = '2'` was set on
11 August and shipped in 1.6.1, so this path is live right now for everybody
who imported. The failure is a launch that never finishes, and the only thing
distinguishing it from a hang is that the game keeps moving. The question is
whether the metadata pass after the images has a timeout; it appears not to.

### An account is not a profile

Cloud backup and device sync both ask for a token, and the only token this
server issues is a community one. So the person whose whole wish is "do not
lose my decade if I lose my phone" has to join a community to get it — and
joining, today, does all of this without being asked:

- creates a profile with a **public handle** (`is_private` defaults to 0)
- **publishes** their shelves and totals
- **uploads** their comments and ratings
- registers a **push token**
- turns on **analytics**

For an app whose first promise is "no account, no server, your data stays on
your device", that is the sharpest contradiction in it. The privacy-minded
reader — the one most likely to want a backup at all — is the one it serves
worst, and their only way out is to run Nextcloud.

It is also what the one paying subscriber walked into: they asked for sync,
were told it was coming, paid for it, and to use it must become a public
profile.

**SIGNING IN AND JOINING BECOME TWO THINGS.** The same auth issues the same
token; what changes is that a fresh account is nobody until it asks to be
somebody. No handle, no publish, no seed, nothing findable. `POST /v1/me/handle`
and the community screens are what turn an account into a profile, and the
paid features stop caring either way.

**AND PRIVATE BY DEFAULT.** A profile that is public the moment it exists has
made a decision on somebody's behalf that they cannot take back — their taste
was already published by the time they found the switch.

**AND ONE SCREEN FOR IT.** Account, backup, sync and which server are four
parts of one question, and they live in four places today: the server under
"Your data", backup on its own screen, sync a toggle inside that, Plus
elsewhere. Nothing tells the reader they are the same story.

### IMDb, asked for on r/moviecritic

"I have watch info on imdb and justwatch, any chance of importers for those?"
-- 25 Sep 2026, under the post about the TV Time shutdown, and the first line
in this file that came from a stranger rather than from us.

**IMDb is done.** It needed no sample in the end: the export's columns are
documented and have changed exactly once, so `imdbRows` was written against
both header generations and tested against both.

- **One bare CSV, no ZIP**, which is why it cannot be detected the way
  Letterboxd, Trakt and Simkl are. There is no file list to read, so
  `isImdbCsv` reads the HEADER instead -- `Const` plus `Title Type`, the two
  columns nobody else has. Every CSV in a pick is offered to it, so somebody
  who exported their ratings AND their watchlist and zipped both gets both.
- **A rating is the only evidence of a watch.** IMDb holds no watch history:
  it knows what you scored and the day you scored it. So a rated film imports
  as a watched film, which is true of nearly everybody and wrong for the
  person who rates from memory. Importing the ratings WITHOUT the watches was
  the alternative, and it leaves a library of films the app thinks you have
  never seen -- wrong for far more people. An unrated row is a watchlist entry
  instead, dated by `Created`.
- **Films only**, the same honest limit as Letterboxd and for a harder reason:
  the export has no series column and no season or episode number, so a rated
  episode is a row whose Title is the episode's own name. There is nothing to
  hang a television watch on. `tvSeries` and `tvEpisode` rows are skipped
  rather than imported wrong -- the alternative puts "Ozymandias" in somebody's
  film library. `tvMovie` and `short` DO import: they are films everywhere
  except IMDb's own taxonomy.
- **windows-1252, not UTF-8.** IMDb changed the encoding in 2018, and this is
  the difference between importing `Amelie` and importing a title that can
  never match TMDB -- which reaches the reader as "this film would not import"
  with no clue why. `decodeCsv` decodes UTF-8 first and falls back on the
  proof that it was never UTF-8: a U+FFFD substitution. A cp1252 `é` is the
  single byte 0xE9, which is not a legal UTF-8 sequence on its own, so the
  test is safe in both directions and an ASCII-only file decodes identically
  either way.
- **No invented dates.** A date in a shape none of the three parsers know
  leaves the film undated rather than stamped with today. The whole argument
  for the archive is that it remembers the day.

**JustWatch has no export of its own**, and that is the finding that decides
what to build. What exists is a browser extension that scrolls the page and
writes a CSV for **Letterboxd's IMPORTER** -- which is not the format
`letterboxdRows` reads. That function reads Letterboxd's EXPORT: four files
named `diary.csv`, `watched.csv`, `ratings.csv`, `watchlist.csv`, with columns
`Name`, `Date`, `Watched Date`, `Rewatch`. Letterboxd's import format is one
file with `Title`, `Year`, `Rating`, `WatchedDate`, `imdbID`, `tmdbID`. Same
company, different vocabulary, and assuming otherwise is how an importer reads
0 rows and tells somebody their library is empty.

So the thing to build was never a JustWatch parser -- it is the Letterboxd
IMPORT shape, and **that is in too**. One documented format reaches the
JustWatch extension and every other "get your list out of X" tool that writes
for Letterboxd, detected on its header in the same walk as IMDb. The two
cannot collide: an IMDb file carries `Const`, and `isLetterboxdImportCsv`
refuses anything that does. A row with a date or a score is a watch; a bare
title and year is a watchlist entry, because this format has no "seen" flag
and what is in the row is the only evidence there is.

### Any import could overwrite the preserved TV Time export

Found while wiring IMDb in, and it predates it: the promote at the end of
`pickAndImport` was unconditional, so **every** import overwrote
`tvtime-original.zip` and the iCloud copy beside it -- Letterboxd, Trakt and
Simkl since August.

Import your TV Time export, then bring your films over from IMDb, and a 40 KB
CSV replaces the one file the self-repair re-reads. `lookUpOriginalZip` hands
it to `unzipSync`, which cannot open it, and the export itself is gone from the
device AND from every other device on that iCloud account.

WHAT MAKES IT BAD IS THAT NOTHING BREAKS THE DAY IT HAPPENS. The library is
fine, the import worked, the films are there. A `REPAIR_REV` bump months later
is where it shows up, silently repairing from nothing -- and by then the export
is long gone from the user's downloads too.

`holdsTvTimeExport` now gates both copies, by content like every other
detector here: a ZIP with `user_tv_show_data.csv`, `tracking-prod-records*` or
`comments-prod-comments*` in it at any depth, nested ZIP included. A foreign
import has nothing TV-Time-shaped to repair from, so it leaves the existing
copy alone rather than replacing it with something useless.

### A way to answer one person

Somebody writes a one-star review saying the import failed, and there is no way
to reply to them. The store answer is public and slow, Discord reaches only the
people who joined it, and email is closed by our own privacy policy — the
address was given to sign in, and that is what the policy says it is for.

So: a message to ONE person, from the dashboard, arriving in their bell beside
the follows and the likes.

`notifications` carries a kind and two ids and no text at all — every sentence
in that screen is generated on the phone from the kind — so this needs a `body`
column, an admin route, a button on the row that already has Give Plus, and one
more case in `activityText`.

ONE WAY, on purpose. Replies would be a support inbox: threading, rate limits,
and somebody using it to abuse the person reading. That is worth building only
once the first half has proved it earns its keep.

AND NO BADGE, like everything else in that screen. The rule this has to keep is
that a message in this app is about the reader's own library or their own
people — which a personal answer is. The moment it becomes "a message to
everyone, sent one at a time", it is marketing and the distinction is gone.

### "3 of your TV Time friends are already here"

The best reason to join is not a list of features, it is a fact about people you
know — and the import is the one moment somebody has just proved they care about
their own history. The export names their friends as numeric TV Time ids, so the
question "how many of these are already members" can be asked and answered
without anybody typing a name.

IT RIDES THE IMPORT REQUEST THAT IS ALREADY GOING. The picture restore below
needs the server during an import anyway; this asks the same trip a second
question rather than adding one.

AND IT ANSWERS WITH A NUMBER AND NOTHING ELSE. The person asking has not joined
yet, so the endpoint is unauthenticated — which makes what it refuses to say the
whole design:

- it returns `{ found: 3 }`, never a handle, an id, a name or an avatar
- it stores nothing: the ids are matched in memory and discarded, never written
- it requires a list, not a name — a minimum number of ids, so it cannot be used
  to ask "is this one person on OpenTV"
- it is rate limited per address

Which makes it a membership count rather than a social graph upload: the server
learns how many of a stranger's friends are members, and forgets it. Who they
are is only revealed once that person joins and reconciles as themselves.

### Reconnection has been dropping four importers in five

55 people have imported an archive and 11 of them have a `tvtime_user_id` on the
server, which is why there are five follows across the whole community. The
design was right all along — the server writes `friend_found` both ways when a
newcomer reconciles, so a friend arriving next year does notify you — but it can
only match people it can see, and it cannot see 44 of them.

Two causes, both small:

- the client skips the call entirely when the friend list is empty, though the
  caller's OWN id is the half that lets other people find THEM
- the fingerprint that stops the app polling is stamped even when the call
  achieved nothing, so somebody who signs in after importing never gets a second
  attempt — and the server column is write-once, so there is no recovery later

### Pick the shape of Stats where you pick the block

The Stats block can be drawn three ways — a horizontal rail of wide cards, a
2x2 grid of uppercase ones, four across for the poster body — and today the
choice lives in Appearance under "Profile layout", one switch governing the
whole body. So two profiles can look completely different and neither owner can
say why: one picked Cards months ago and forgot.

The choice belongs in the widget picker, beside the block it describes, as a
variant you can see before you add it.

ONE THING MUST OWN IT. Blocks are addressed by a single key today
(`DEFAULT_BLOCKS`), so the tempting move is a second key — `stats-grid` beside
`stats` — and that is the move to refuse: the shape would then be set in two
places, by the widget and by Profile layout, and nothing says which wins. That
is the same shape as the cursor that counted against the wrong server and the
fingerprint that recorded a library without its profile: a value stored twice
and reconciled nowhere. The widget carries the shape; Profile layout becomes
the default a newly added widget inherits, and stops governing anything after
that.

### A screen you are looking at does not hear the relay

Sync receives correctly — the ops arrive and land in SQLite within a minute.
Nothing tells a screen that is already open. Screens re-query on
`useFocusEffect`, so one you never leave never asks again: the database is
right and the pixels are stale. Watched on 21 Sep with two devices, an episode
rated on one and the other showing nothing two minutes later with the screen
open the whole time.

The transport stays a poll — a socket per device is battery on the phone and a
live connection per user on the Worker, for a relay nobody needs to watch move.
What is missing is the notification inwards: `db.ts` already has the
`onDataWiped` registry, and the same shape fires after a batch of remote ops so
the episode screen, the show screen and the Profile tab re-read. It has to be
state React sets, or the React Compiler deletes the counter that invalidates it.

### Two devices, two backup keys

`backups/<profileId>.zip` is per profile, not per device, so whichever device
uploads last wins. On 21 Sep the cloud copy went from a 1,260-episode library to
a 1,042-episode one and back again, twice, in an afternoon. It is survivable
only because each device keeps its own library locally — but a third device
restoring in between takes whatever happened to be up there.

### Settings grew by accretion and now nobody can find anything

Counted rather than felt: **3 tabs, 17 sections, 57 rows, 15 switches, 1,378
lines**. Every one of them arrived for a good reason and none of them arrived
with a plan, and that is exactly what it looks like now.

What the audit found, all verifiable in `settings.tsx`:

- **"Your data" is a section in TWO tabs.** `account.yourDataSection` and
  `data.yourDataSection` are different sections with the same name. So is
  "Community", which is a section under Account and another under App.
- **Backup lives in five places.** A Google Drive section, an iCloud backup
  section, a "Cloud backup" row, "Backup as JSON", and "Export my data" — four
  of them in one tab, three of them as separate top-level sections. A person
  who wants their history kept safe has to understand the difference between
  five things before they can do one.
- **Crash reports is filed under "Upcoming"**, a section about the episode
  list. It is telemetry. It is there because it needed a home and that was the
  nearest one.
- **Two identities, two sections.** "Username" under Identification and "Your
  handle" under Community are different things, listed apart, and nothing on
  the screen says which one strangers see. That is the same confusion "An
  account is not a profile" is about, seen from the settings screen.
- **Seven notification switches** — reminders, a time, finales, almost done,
  movie night, come back, popcorn — with no grouping and no sense of which
  matter.

THE FIX IS NOT RENAMING THINGS. It is deciding what the tabs are FOR. "Account,
App, Data" are categories of implementation, not of intent: a person arrives
wanting to keep their library safe, stop a notification, or find out what is
published about them, and none of those is a tab. The work is to write down
those intentions first and let the sections fall out of them — and to accept
that some rows should not be in settings at all. Wrapped is a feature. The
Popcorn game is a feature. Neither is a preference.

### A GIF you can actually look for, and one queue that says yes

Three screens pick GIFs and they do not agree with each other. Comments pass
`mode="search"` and get a free text box; the banner and the widget picker pass
nothing, default to `title`, and make you choose a show from your own library
before you may look at anything.

The restriction has a written reason and it is a real one — *an open text box is
an open text box; whatever GIPHY returns for an arbitrary phrase ends up on a
public profile, and `rating=g` is a filter, not a guarantee.* The trouble is
that COMMENTS ARE PUBLIC TOO and already have the open box. So the rule in
force today is not "protect the public surfaces"; it is "whichever screen was
written last". A rule that is only kept in two places out of three is not
protecting anybody, it is just inconsistent.

So: the same free search everywhere, and the protection moves to where it can
actually work.

**APPROVE THE GIF, NOT THE PERSON.** Moderating every user's banner does not
scale — it rises with the user count, and somebody stares at an empty banner
until a human gets to it. GIPHY ids repeat heavily, so approving the ASSET once
covers everyone who picks it afterwards: the first person to choose a new GIF
waits, and everybody after them gets it instantly. The queue shrinks as the app
grows instead of the other way round.

That queue is also the only honest place to put UPLOADS, which is the other half
of this. Comment images already land at `scan_status = 'pending'` and are
served to nobody, because scanning was never wired up (`images.ts`), and avatars
carry the same note. One approval queue answers uploads, banners and comment
images together rather than adding a third thing that does not work.

### The app would not start on iOS 27

1.6.3 build 45 was rejected under guideline 2.1(a) — "we were unable to review
the app because it crashed on launch" — reviewed on an iPad Air on iPadOS
27.0. It was not the iPad, and it was not anything 1.6.3 added. UIKit killed
the process before a line of this app's own code ran, and said exactly why:

```
_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption
Application failed to launch: UIScene life cycle is required for apps built
with this SDK.
```

"Built with this SDK" is the whole of it. Apple has asked for the scene
lifecycle since iOS 13, made not adopting it a runtime issue in 26, and made
it fatal in 27 for anything compiled against the new SDK. Nothing here
regressed; a deadline passed. **The same is true of 1.6.2, which is live** —
any user who has taken iPadOS or iOS 27 cannot open it either, and no crash
report reaches us because the process dies before Crashlytics starts.

It was invisible from here for the ordinary reason: every device in this house
is on 26, and the CI simulator was too. The reviewer's iPad was the first
machine on 27 the binary had ever met.

Expo has not done this for us — SDK 57's `ExpoAppDelegate.swift` still carries
`// TODO: - Configuring and Discarding Scenes` — so `SceneDelegate.swift` is
hand-written, and joins the widget target and `FirebaseApp.configure()` on the
list of things `npx expo prebuild` destroys. The manifest is in `Info.plist`
AND `app.json`, so a regenerated project still has it.

ADOPTING SCENES MOVES MORE THAN THE WINDOW, and that is the part that could
have shipped a second, quieter bug. UIKit stops calling a long list of
`UIApplicationDelegate` methods once a scene manifest exists, and
`ExpoAppDelegateSubscriberManager` fans exactly those methods out to every
Expo module that asked for them. React Native itself is fine — `AppState`
listens for the UIApplication *notifications*, which are still posted — but
linking, notifications and background handling would have gone quiet with
nothing to show for it. So every handler in the scene delegate forwards to the
app delegate rather than reimplementing anything, including the cold-launch
paths: a link tapped while the app is not running arrives in the scene's
connection options exactly once, and a delegate that only implements the warm
paths drops it.

The window is now built with `UIWindow(windowScene:)` rather than
`UIWindow(frame: UIScreen.main.bounds)`. On an iPad those are not the same
rectangle — the app is resizable, so the screen is the whole display while
the window is whatever the user dragged it to.

Verified by reproducing the rejection: a Release build on an iPad Air 11-inch
simulator on iPadOS 27.0 died on launch with the message above, and the same
build with this change reaches the welcome screen.

AND THEN IT ALMOST SHIPPED WITH THE WIDGETS BROKEN. Every widget in
`OpenTVWidgets.swift` is a `Link` or a `widgetURL` into `opentv://`, and a
widget is tapped precisely when the app is NOT already running. A cold-launch
URL arrives in the scene's connection options, and a scene delegate that only
implements the warm paths drops it: tap tonight's episode, land on the home
screen. No crash, no log, nothing to notice until somebody complains.

The first attempt at fixing that was wrong in an instructive way. Reasoning
from React Native, `RCTLinkingManager.getInitialURL` reads exactly one thing —
`launchOptions[UIApplicationLaunchOptionsURLKey]`, whose own SDK header now
says `API_DEPRECATED("Use UIScene lifecycle and
UIScene.ConnectionOptions.URLContexts instead")` — so the URL was put back
there and the job looked done.

**expo-router never asks React Native.** `link/linking.js` sends the iOS branch
straight to `ExpoLinking.getLinkingURL()`; `Linking.getInitialURL()` is the
Android branch and is not consulted on this platform at all. And
`getLinkingURL()` reads one variable, `ExpoLinkingRegistry.shared.initialURL`,
written in exactly one place: `LinkingAppDelegateSubscriber`, from
`application(_:open:)` and `application(_:continue:)` — the very methods the
scene lifecycle stops UIKit calling. A fix that satisfied React Native and
never touched that registry would have left the widgets just as dead, while
looking correct in the diff.

So both go in. The connection options are forwarded to the app delegate, which
feeds Expo's registry, AND they are written into `launchOptions` for anything
that asks React Native directly. Forwarding works here for a reason worth
stating: the registry is a STORED VALUE, not an event, so it does not matter
that React Native has not booted when it is written — the URL waits there until
JS asks. The notification those subscribers also post goes nowhere at that
instant, because `ExpoLinkingModule` only observes once JS has added a
listener, which is why this cannot deliver the same link twice.

This one is NOT verified end to end. The simulator on this machine cannot
dismiss the "Open in OpenTV?" confirmation a custom scheme raises, and there is
no Simulator GUI installed to tap it, so the cold-launch path needs a tap on
hardware: close the app completely, tap a widget, see whether it lands on the
episode or on the home screen. What IS verified is every link in the chain by
reading it — `ExpoLinkingRegistry`, `LinkingAppDelegateSubscriber`,
`expo-router`'s iOS branch, and `RCTBridgeProxy` carrying `launchOptions`
through the New Architecture.

### Android was named in the App Store release notes

The card is a landscape ticket — poster left, yellow panel right, 1:0.62 — and
that is the wrong shape for where most people share things. A Story is 9:16,
and a landscape card posted into one is a letterboxed strip floating in a sea
of background.

So the story is a SECOND COMPOSITION, not the same card made taller. Resizing
is what every app that "supports Stories" does and it is why none of those
pictures are worth posting. Here the poster IS the picture, full bleed, with
the words over the foot of it — the idiom of the format.

The fade under the words is a real gradient, after two attempts at faking one.
Stacked views work elsewhere here — `profile-template` ramps a page colour that
way — but that ramp is 460pt tall and sits behind ordinary content. This one is
a third of a picture people POST, and at every band count the seams showed:
each band is its own view rounded to device pixels, so the edges land on whole
pixels and read as lines drawn across the poster. 24 striped; 96 striped more
faintly. The technique has a limit and this was past it, so `expo-linear-
gradient` is one native module added for the one screen whose output leaves the
app and is looked at by people who have never heard of it.

THE FIRST VERSION OF IT WAS UNREADABLE, and the arithmetic says why. One scrim
over the bottom 62%, squared — so at the point the text actually begins, about
39% into it, the alpha was 0.39² ≈ 0.15. Fifteen per cent. The curve held the
poster beautifully and did its darkening AFTER the words were drawn, so a
bright poster read straight through them; Spider-Man's own title art was the
one that showed it.

The fade and the floor are separate now. The fade ends where the text begins,
and the text sits on a solid floor at 93% — not 100%, because a sliver of
poster showing through keeps it a picture rather than a caption box stuck to
the bottom. There is no arithmetic left to get wrong: the words are always on
the floor, whatever the poster does.

NO INSTAGRAM BUTTON, deliberately. The share sheet already knows every app on
the phone, and a button naming one of them is a button that rots when that app
changes its URL scheme — and that has to be maintained for every other app
somebody might want. The picture is the right shape; the sheet does the rest.

**A 120-hour film, and one card that knew things the other didn't.** The date
of the watch went onto the badge and the runtime went beside the release year,
so the two years on the card stop reading as two dates — and then the runtime
said `120h 0m`, because `movies.runtime` is the one length in this database
stored in SECONDS and `runtimeLabel` takes minutes. Every other caller
formats a length that came straight off TheTVDB or TMDB in minutes, which is
why the unit had never had to be thought about before. It also went missing
entirely for the handful of films whose column the TV Time export left empty;
those fall back to the bundled metadata, which is already in minutes. No
guessed ~100 like the stats pass uses — a total can average over an
assumption, a card naming one film cannot.

Both of those landed on the Story and not on the horizontal Card, which is the
older failure of having two layouts for one set of facts — and giving the Card
the Story's badge verbatim broke it, which is the more useful half of the
story. The panel is under two thirds of a card already narrower than the
screen; `WATCHED · AUGUST 21, 2026` wrapped mid-badge, every line below it
moved down, and a card of FIXED height with `overflow: hidden` quietly sliced
the bottom off somebody's rating. Four stars, two of them cut in half, on the
picture they were about to post.

The panel is laid out against its floor now rather than stacked from its top:
the rating block takes `marginTop: 'auto'`, so a two-line title and a long
date can no longer push anything off the bottom of the card. The badge keeps
the one word it can always hold and the date sits under it, quieter and
smaller — the same two facts, ranked instead of run together, which is what
the narrower column was asking for. `I RATED:` shares a line with the stars
rather than sitting above a block of them, and the stars carry an explicit
line height: a bare `fontSize` left the glyph's descent to the platform and
the row came out taller than what was drawn in it.

### A film you cannot read the name of

The library lists `天使のたまご` and `La Tortue rouge` to a reader who has
never read either script. `name` is the row's primary key AND the route
parameter, so it is whatever the import wrote — and TV Time's export carries
whatever title that account happened to have.

1.6.3 fixed half of this and the wrong half. `alt-titles.ts` already fetches
the film in English, in the original, and in the reader's language, and stores
them as NAMED fields rather than a bag of strings. Search uses them, Siri uses
them — so both films are already findable as "Angel's Egg" and "The Red
Turtle". They simply went on being unreadable on the screen that shows them.

`displayTitle` chooses now: English, then the stored name.

ENGLISH RATHER THAN THE READER'S LANGUAGE, which was tried first and is wrong
here. TMDB has a localised title for some films and not others, and a library
imported from TV Time is already English throughout — so following the UI
language would translate part of somebody's shelf and leave the rest, and half
a shelf in each language is worse than a whole shelf in one. The localised name
is still stored and still searched: somebody who knows a film only by its
Arabic name finds it. It simply is not what the row says.

Display only. Nothing renames a row, because `name` is what `getMovie`, the
route and every list selection use, and rewriting it would break all of them.
So a row now carries BOTH: `name` is the key, `title` is what you read, and
`getMovies`/`getMovie` compute the second on every read.

THAT IS THE PART THE FIRST ATTEMPT GOT WRONG. Choosing the title at the render
site meant seven sites, several shared with shows — and the first pass fixed
one of them, the detail screen, leaving every poster, list row and share card
still showing the imported name. One read, one decision, and the share card in
particular: a picture somebody posts is the least forgiving place to print a
name the reader cannot read.

Still outstanding: a custom list stores the name it was given, so a list made
before this shows the old one until the item is re-added.

ONE REASON IT LASTED: `MovieRow` never declared `altTitles`. The column has
existed since 1.6.3, `SELECT *` has been returning it, and no screen could
legally read it.

### An evening of testing, and six things that made the app feel broken

Found in one sitting on 23 Sep 2026 by using the app rather than reading it.
Five of the six are the same species: a rule that was right in one place and
was never made true everywhere it applied.

**One tap, one screen.** `router.push` stacks a screen every time it is
called, so two quick taps on a poster opened the film twice and three taps
three. Backing out then walked through the copies one at a time, which reads
as the app being stuck — you press back and the same page is still there. It
was never a poster problem: there are 234 `router.push` calls in this app and
not one of them guarded against it. The guard now sits where all 234 meet.
`router` is a plain object exported once by expo-router and every import
reaches the same one, so wrapping its `push` makes the rule true everywhere by
construction, `Link` and unwritten screens included. Same destination inside
700ms is swallowed; a different one always goes through.

**The three dots that sometimes did nothing.** `useSwipeDown` kept its arming
timestamp in `useState` beside the at-top flag, which put it in the gesture's
dependency list — so every scroll that changed the flag built new `Gesture`
objects and handed them to the detectors. Replacing a gesture while a finger
is on the screen drops that touch. Scroll a film page, reach for the ⋯, and
the tap lands in the gap. "Sometimes" was the moment right after a scroll, on
the three busiest screens in the app. The timestamp is a shared value now, the
flag is a ref, and those screens stopped re-rendering on every scroll event to
change a boolean only one function reads.

**Swipe-down could dismiss twice.** Two independent paths take a detail screen
away — the fling on the header and the overscroll pull — and only one was
guarded, so a fling while the list was already pulled past its top called
`router.back()` twice. That is not a harmless repeat: it pops this screen AND
the one behind it. On top of it, a drag left `translateY` wherever the finger
let go and only the non-dismissing branch ever sprang it home, so when the
second `back` had nothing left to pop the screen stayed on top of the stack
translated a few hundred points down the display — mostly off the bottom edge,
still mounted, still taking touches. Frozen, in the only sense that matters to
somebody holding the phone. Both paths share one guard, and `onEnd` springs
home always.

**A recent search opened a different film.** Tapping a search result pushes the
film with its identity — tmdbId, tvdbId, year. Remembering it kept only the
NAME, so the recent row was worse at opening a film than the result it was
made from. A name is not an identity: `movieIdentityMatches` also compares a
candidate against a row's `originalName`, so "Ghost in the Shell" legitimately
matches a row titled "THE GHOST IN THE SHELL" that carries the other as its
original title — and then whichever row sits first wins. `SearchHistoryEntry`
carries the ids now. Entries written before this have none and behave as they
did.

**The ⋯ on a film you have not added.** `openMenu` opened with
`if (!dbMovie) return;`, and a film previewed from search has no row — which
is most of what that screen gets opened for. The button was drawn at full
strength where pressing it could never do anything. Hiding it was the first
repair and the wrong one: it answers a dead control by removing a control.
Every action there needs a row, and the screen already knows how to make one —
`ensureInDb()` is what ADD MOVIE and "mark as watched" both call — so each
action creates the row on its way through. Favouriting a film you have not
added, or putting it on a list, plainly means adding it. Remove appears only
when there is something to remove.

**The tick in Explore was a one-way door**, and it read the library once,
ever. `add` only ever added: tapping the tick called `addMovieToWatchlist` on
a film already there and set a flag already true. It toggles now — and
removing is deliberately not symmetrical with adding, because `deleteShow`
takes the watches, ratings, emotions and character votes with it. Right for
undoing an add made ten seconds ago, catastrophic for a show somebody has
watched for six years, and one badge cannot tell those apart, so it asks the
database how much history is at stake and confirms only when there is any.
Separately, the tick came from a lazy `useState` initialiser, which runs on
mount — and that tab is never unmounted. Open a title, remove it, come back,
and the tick was still there for the rest of the session.

### A share card said WATCHLIST about films that were on no list

`trackedLabel` read `watchedAt ? WATCHED : WATCHLIST` and had no way to say
"not mine". A film in neither list — previewed from search, or shown to a
friend because they ought to see it — fell into the else, and the card
announced a watchlist it was not on.

The card's entire value is that it is a TRUE sentence about a person.
"Watched · 21 August 2026" is why a friend replies to it. A false one is worse
than a plain poster, because a plain poster never claimed anything. There is a
third answer now and it is no badge at all: the row is not drawn and the card
is what it honestly is, this film and who is showing it to you. The name and
poster come from the route in that case.

Sharing also stopped adding the film. Routing every menu action through
`ensureInDb()` is right for favouriting and listing and wrong for this one:
showing somebody a film is not a claim to have it, and a share that quietly
puts it on your watchlist is how a watchlist stops meaning anything.

### The share card was 3.1 MB, and the fix was not fewer pixels

The lever everybody reaches for is resolution — drop 1080 to 720 — and it is
wrong twice over: it costs real sharpness and 1080 is the width Instagram
Stories wants. The size was never the resolution. PNG is lossless, and on a
card that is mostly film grain and gradient it spends megabytes encoding noise
that nobody can see on a phone at arm's length. JPEG at 0.92 carries the same
1080×1920 card in the hundreds of kilobytes.

So the format follows the PICTURE now, not the screen it came from: jpg for
the share card, favourites, profile, ratings and Wrapped — posters, backdrops,
stills, all photographs — and png for deep stats and badges, which are charts,
labels and one emoji, where PNG is both smaller AND sharper and JPEG would
ring around every piece of text. Two cards were also captured as JPEG and
announced to the share sheet as `image/png`.

### A rounded corner in an image file is four filled triangles

The captured view carried a `borderRadius`, so the rounding went into the
file. PNG made the corners transparent and nobody noticed; JPEG cannot, so
they came out as solid blocks of backdrop colour — a faint frame on a dark
timeline, four black wedges on a light Instagram story. Rounding was always a
preview concern, a thing on a screen with a background behind it, and that is
where it lives now. Every app that displays a shared image rounds it itself;
what they all want handed to them is a full-bleed rectangle.

### A feed crops the bottom off a story, which is where the name is

A 9:16 card puts OPENTV and "Open source · your data, forever" at the very
bottom of a very tall picture — and a feed is the one place that shape is
never shown whole. Reddit's app clamps a tall image to about 4:5 and crops the
bottom, so a post that reached three thousand people carried the film, the
date and the stars, and not one pixel of the app's name. The branding is the
entire reason the card is generated.

So there are three shapes — Card, Post, Story — and **Post, at 4:5, is the
default**: the tallest a picture can be and still be shown in full by Reddit,
Twitter and the Instagram feed. Story stays 9:16 for Instagram Stories and
TikTok, which want exactly that. Two layouts, not three: the layout is driven
off the export WIDTH, which both tall shapes share, so the poster simply crops
less — at 9:16 a 2:3 poster loses a sixth of each side, which is how THE
QUEEN'S GAMBIT came out as UEEN'S GAMBIT.

### Wrapped lost its only free door

Wrapped left Settings for a good reason — a recap of your watching is not a
preference — and the move was justified with a claim that was false: that
Stats already carried the identical row. It did not. The only permanent
Wrapped entry in the app was inside Deep Stats, behind the paywall, which left
the one feature deliberately built to be FREE reachable, for a free user, only
through a banner that appears from the 1st, needs last month to hold a watch,
and vanishes the moment it is dismissed. Dismiss it once and Wrapped was gone.

It is the app's own advertising — every card leaves the phone carrying the
name, to people who mostly lost TV Time and are still looking — so putting its
only door behind a subscription was exactly backwards. The row is on Stats
now, first, above the paywalled one and outside every gate.

### Marking a film watched left you on the synopsis

Opening a film already watched lands on More; the screen has always known that
is where a watched film's own page is. But marking one watched left the reader
on About, looking at a plot summary and a cast list they had just finished
needing. Everything the tick unlocks is on the other tab — the stars, the
feelings, the rewatch count, the community percentages that `requireWatched`
exists to gate. Same rule as the initial tab, applied at the moment the
condition becomes true rather than only when the screen opens.

### The pictures CommsUni kept

Comment images were on TV Time's CDN and the import downloads what is still
there. For anything already gone, the archive at CommsUni.tv holds a copy, and
the plan is that an import asks for the pictures that are in that person's own
export and nothing else. Their archive, their comment uuids, their photographs.

## 1.6.3 — iOS build 46, Android versionCode 60, in development

It began with three bugs, all found by one stranger within an hour of the app
being posted to r/TraktRejects, and all three fair. Nobody inside the project had
noticed any of them, which is the argument for posting somewhere unfriendly.
Everything after them came from the same week of people using the thing and
saying what was wrong with it.

### The app would not start on iOS 27

Build 45 was rejected under guideline 2.1(a) — "we were unable to review the
app because it crashed on launch" — reviewed on an iPad Air on iPadOS 27.0. It
was not the iPad, and it was not anything 1.6.3 added. UIKit killed the process
before a line of this app's own code ran, and said exactly why:

```
_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption
Application failed to launch: UIScene life cycle is required for apps built
with this SDK.
```

"Built with this SDK" is the whole of it. Apple has asked for the scene
lifecycle since iOS 13, made not adopting it a runtime issue in 26, and made it
fatal in 27 for anything compiled against the new SDK. Nothing here regressed;
a deadline passed. **The same is true of 1.6.2, which is live** — any user who
has taken iOS or iPadOS 27 cannot open it either, and no crash report reaches
us because the process dies before Crashlytics starts.

It was invisible from here for the ordinary reason: every device in this house
is on 26, and so was every simulator. The reviewer's iPad was the first machine
on 27 the binary had ever met.

Expo has not done this for us — SDK 57's `ExpoAppDelegate.swift` still carries
`// TODO: - Configuring and Discarding Scenes` — so `SceneDelegate.swift` is
hand-written, and joins the widget target and `FirebaseApp.configure()` on the
list of things `npx expo prebuild` destroys. The manifest is in `Info.plist`
AND `app.json`, so a regenerated project still has it.

ADOPTING SCENES MOVES MORE THAN THE WINDOW, and that is the part that could
have shipped a second, quieter bug. UIKit stops calling a long list of
`UIApplicationDelegate` methods once a scene manifest exists, and
`ExpoAppDelegateSubscriberManager` fans exactly those methods out to every Expo
module that asked for them. React Native itself is fine — `AppState` listens
for the UIApplication *notifications*, which are still posted — but linking,
notifications and background handling would have gone quiet with nothing to
show for it. So every handler in the scene delegate forwards to the app
delegate rather than reimplementing anything, including the cold-launch paths:
a link tapped while the app is not running arrives in the scene's connection
options exactly once, and a delegate that only implements the warm paths drops
it.

The window is now built with `UIWindow(windowScene:)` rather than
`UIWindow(frame: UIScreen.main.bounds)`. On an iPad those are not the same
rectangle — the app is resizable, so the screen is the whole display while the
window is whatever the user dragged it to.

Verified by reproducing the rejection: a Release build on an iPad Air 11-inch
simulator on iPadOS 27.0 died on launch with the message above, and the same
build with this change reaches the welcome screen.

AND THEN IT ALMOST SHIPPED WITH THE WIDGETS BROKEN. Every widget in
`OpenTVWidgets.swift` is a `Link` or a `widgetURL` into `opentv://`, and a
widget is tapped precisely when the app is NOT already running. A cold-launch
URL arrives in the scene's connection options, and a scene delegate that only
implements the warm paths drops it: tap tonight's episode, land on the home
screen. No crash, no log, nothing to notice until somebody complains.

The first attempt at fixing that was wrong in an instructive way. Reasoning
from React Native, `RCTLinkingManager.getInitialURL` reads exactly one thing —
`launchOptions[UIApplicationLaunchOptionsURLKey]`, whose own SDK header now
says `API_DEPRECATED("Use UIScene lifecycle and
UIScene.ConnectionOptions.URLContexts instead")` — so the URL was put back
there and the job looked done.

**expo-router never asks React Native.** `link/linking.js` sends the iOS branch
straight to `ExpoLinking.getLinkingURL()`; `Linking.getInitialURL()` is the
Android branch and is not consulted on this platform at all. And
`getLinkingURL()` reads one variable, `ExpoLinkingRegistry.shared.initialURL`,
written in exactly one place: `LinkingAppDelegateSubscriber`, from
`application(_:open:)` and `application(_:continue:)` — the very methods the
scene lifecycle stops UIKit calling. A fix that satisfied React Native and
never touched that registry would have left the widgets just as dead, while
looking correct in the diff.

So both go in. The connection options are forwarded to the app delegate, which
feeds Expo's registry, AND they are written into `launchOptions` for anything
that asks React Native directly. Forwarding works here for a reason worth
stating: the registry is a STORED VALUE, not an event, so it does not matter
that React Native has not booted when it is written — the URL waits there until
JS asks. The notification those subscribers also post goes nowhere at that
instant, because `ExpoLinkingModule` only observes once JS has added a
listener, which is why this cannot deliver the same link twice.

This one is NOT verified end to end. The simulator on this machine cannot
dismiss the "Open in OpenTV?" confirmation a custom scheme raises, and there is
no Simulator GUI installed to tap it, so the cold-launch path needs a tap on
hardware: close the app completely, tap a widget, see whether it lands on the
episode or on the home screen. What IS verified is every link in the chain by
reading it — `ExpoLinkingRegistry`, `LinkingAppDelegateSubscriber`,
`expo-router`'s iOS branch, and `RCTBridgeProxy` carrying `launchOptions`
through the New Architecture.

### Android was named in the App Store release notes

Rejected in the same message under guideline 2.3.10, for one sentence in the
cloud-backup bullet: "It's the only copy that crosses between an iPhone and an
Android." An App Store listing does not advertise other platforms, and a
What's New note naming Android is the textbook case of it.

The replacement keeps what the sentence was for — that this backup is the copy
which survives changing phones — without naming anyone else's platform. The
corrected text, in all six languages, is in `store-notes-1.6.3-appstore.md`,
which exists because the previous note was written into a conversation and not
into the repo, so nothing could be checked against it afterwards. Trakt and
Simkl stay: they are services this app imports from, not competing platforms.

### The new phone could not get its library back

The Restore screen is how somebody with a new phone signs in and pulls their
backup down, and it is what the Reddit post points people at. It was declared
OUTSIDE the onboarding guard — it has to be, the people who need it have no
library yet — while every screen it leads to was declared inside it. So on a
fresh install "Continue with email" and "I use my own server" pushed routes
that did not exist and did nothing at all. Silently, and for precisely the
person the feature is for. Five routes moved: the sign-in form, the
verification page, the handle picker, the backup destination and the server
address. `verify-email` is the sharpest of them — its own comment says it has
to survive a cold link out of a mail client, and the guard had been defeating
that.

Three more on the same screen, all of them the screen answering a question
nobody asked. "I use my own server" opened the bare Cloud backup page, which on
a phone that had ever chosen OpenTV's server read "Backing up to: OpenTV's
server" with a Plus notice under it — the opposite of what was just asked for.
"Sign in with email" opened a page headed "Create account", and a brand new
account is the one thing there guaranteed to have no backup to restore; that
path is now sign-in only, with no offer to create one. And the switch between
the two modes was grey body text on a screen where somebody who already has an
account arrives, so it read as a caption rather than the only way across.

### The Android navigation bar was sitting on the tab labels

Expo draws Android edge-to-edge, so the app owns the strip the system
buttons are painted over and has to keep out of it itself. It did not: with
three-button navigation, back, home and recents landed directly on "Shows",
"Movies" and "Explore" — unreadable, and the tabs under them hard to hit. On
every screen, for every Android user.

Nothing in this release had been run on Android until the last hour before it
shipped, and this was found within a minute of an emulator finally being
opened. The other bottom-anchored screens — the paywall, Wrapped, the import,
Restore, the join sheet — were checked the same way and already clear it.

### Pressing LET'S GO appeared to do nothing

Onboarding ended and the app stayed where it was; the screen it should have
shown turned up on the NEXT launch instead. That pair is the whole diagnosis.
Every route past onboarding lives behind a guard computed from `onboarded`, so
at the moment the flag flips the destination does not exist yet — the layout
has not re-rendered, and the navigation is dropped on the floor. Four call
sites did this by hand, so the fix is one `leaveOnboarding()` that flips the
flag and waits a frame.

### Restoring by email signed you in and restored nothing

"Sign in with email" on the Restore screen opens the shared sign-in screen,
and that screen finishes with `router.dismissAll()` — which dismisses the
Restore screen along with everything else. Restore's whole design is that
coming back to it with a session is enough, because it looks for the backup on
focus. It never got focus again.

So the one route people take when they have lost their phone signed them in
correctly, threw away the screen that was waiting to find their library, and
returned them to the welcome screen with nothing restored. The only visible
trace was a stray "GO_BACK was not handled by any navigator" in a debug build.

Apple and Google never showed it, because Restore handles those itself without
leaving. Email was the one route out of the building — and the only one
available to somebody whose account has no provider on it.

### Creating an account meant failing a sign-in first

The join screen prefills the email field from whatever it knows — and it knew
two very different things through one variable. `communityLastEmail` is the
account this phone has signed in with; `tvtimeEmail` is an address read out of
an export, with possibly no account behind it anywhere.

The screen treated both as "we know whose account this is": it locked the
field, opened in sign-in mode, and hid "create an account". So somebody whose
TV Time export named an address they had never registered — everybody, on a new
server — met a form that could not succeed, with the only route through being
to invent a password, fail, and take the button the error offered. Reported as
"i create new acccount by enter password i dont have".

The caller now says which kind of address it is passing. A suggestion opens
ready to register and can be edited; this phone's own account still locks, for
the reason it always did.

### One account's changes could be pushed into another's

The sync outbox was a bare list, and `syncDevices` pushed all of it with
whatever token it held. Change account or server with work still queued — which
is exactly what pointing the app at a self-hosted instance and back does — and
those changes go into the new account's relay, then get applied on that person's
other devices.

Seen as "216 changes waiting" on a phone that had just moved servers, holding a
queue belonging to an account it was no longer signed into.

Every op now carries the profile that made it, and only that profile's are sent
or counted. Rows left behind by another account are not ours to push.

### "Your library isn't backed up" — to people who had backed it up

The banner asked one question: is iCloud Drive available on this device. It
knew nothing about cloud backup. So somebody who pays for Plus, has switched it
on, and whose library is sitting safely on the server was told their library was
not backed up, and pointed at iCloud.

Wrong, and aimed at exactly the people who paid to stop seeing it. The Android
half — "export a copy to keep it safe" — had the same hole.

A destination is only set by a connection that has proved itself: ours uploads
on the spot and WebDAV PUTs a real file. So having one means a copy exists, and
neither banner has anything left to say.

### Somebody else's profile was publicly showing our email address

TV Time let people sign up with their address as their name, so plenty of
exports carry one — and the username out of an export becomes the public
display name and the suggested handle. An address nobody chose to publish ends
up printed on a profile page for anyone to read.

Found on a store reviewer's profile, which was showing the OWNER'S review
address: the review notes say to use that account, so they typed it in as a
username and then signed in with their own Google account. The handle came out
as `mahmoodbashar08_appr`, which is what the suggester makes of an address.

The part before the `@` is a name somebody chose; everything after it is
routing, and the `+tag` is addressing rather than identity. Both are dropped
now, for the display name and for the handle — so "someone@gmail.com" is
"someone" and not "someone_gmail_com".

### Feelings and favourite characters did not cross

Twelve kinds of change travelled between devices — episodes watched, unwatched,
rewatched, rated, unrated, the four show flags, and five for films — and two did
not: the feeling you tag an episode with, and the character you pick as your
favourite. A subscriber asking for "sync" does not mean "most of it", and the
one there is tags episodes with feelings.

BOTH CARRY THE RESULTING STATE, not "toggle it". Both controls are toggles in
the app, and a toggle applied twice is its own opposite — two devices replaying
the same op would end up disagreeing about a thing they had both been told. "It
is on" and "the favourite is Finn" arrive at the same answer however many times
they land.

Applying a character vote needed its own call for the same reason:
`setCharacterVote` CYCLES, so the same name twice means "take it back", which is
right for a finger on a screen and wrong for a message reporting what is true.

### One promise, one switch

Keeping a copy off your phones and keeping those phones equal are two halves of
the same sentence — "my library is safe and the same everywhere" — and they were
two switches on one screen, the second below the fold. Somebody could buy Plus,
turn cloud backup on, own two devices, and never get sync because they never
scrolled to it.

So the sync switch is gone. Turning on cloud backup turns on both; turning it
off stops both, including what is still in flight on the server. What remains is
a row saying when the devices last agreed, and a tap to make it happen now —
that is a fair question to be able to ask, and not a decision anybody has to
make.

BOTH MECHANISMS STAY, because neither can do the other's job. A backup is a list
of what you HAVE, so it can never carry a deletion — restore merges, and the
episode you un-ticked comes back. Sync relays what happens NEXT, so it can never
furnish an empty phone. Each covers the other's blind spot. That is an
implementation detail, and it is the app's business rather than the reader's.

### The backup waited for you to put the phone down

Cloud backup ran when the app went to the background and at no other time, so a
change made and then sat with was not safe anywhere until the app was left. Tick
an episode, keep reading, put the phone in a pocket — nothing had been written
off the device.

It now follows a change by a minute, restarting on each one, so a sitting is one
upload rather than one per episode. That clock is deliberately slower than
sync's: a sync op is a sentence, a backup is the whole library, and sending two
megabytes of ZIP per tick would be twenty uploads to mark a season.

The background trigger stays. This covers the app being open; that covers it
being left.

### A themed profile had one navy hole in it

Every block on a profile wears the owner's colour except the "no lists yet"
box, which painted itself `colors.panel` — a fixed near-black grey. On a plain
profile that is correct and invisible; on a themed one the page wears a wash
mixed from the owner's colour and this sat in the middle of it as a navy
rectangle, the only thing that had not heard about the theme. It takes the same
mix the stat cards above it use — the theme over the page colour, with a
matching edge — so the two blocks read as one family rather than two kinds of
box. Without a theme it falls back to the translucent lift the widget tiles
use, which is right on black.

### Where to cancel was inside the screen that sells it

The route existed — the paywall carries a "Manage subscription" link, and the
comment beside it is right: *cancelling must never be something this app makes
hard to find*. The placement did not live up to the comment. A subscriber had
to open Settings, tap a row whose value reads "Supporter" and says nothing
about managing anything, land on the screen built to sell them the thing they
already bought, and find the link at the bottom of it.

Worse, that link rendered only when RevenueCat had answered. Unconfigured, no
entitlement, or a call that simply failed — three ordinary cases, one of them a
bad connection away — and there was no way out of the subscription anywhere in
the app.

"Manage subscription" is a row in Settings now, next to Plus, whenever you have
it. It still prefers RevenueCat's deep link to your own subscription when that
arrives, and falls back to the store's own subscription page when it does not,
so the row can never be the thing that is missing.

### A third unit of time printed itself on the card next door

"10 MONTHS 25 DAYS 2 HOURS" does not fit across a card half the screen wide, and
the 2x2 draws each number-and-unit as its own run — a row of those cannot
shrink, because every one of them sizes to its own content. So the third part
ran past the card's edge and the "2" landed on top of the card beside it.

The card shows the two largest parts. Wrapping the third onto a second line was
tried and looked worse than the problem: one card grew taller than the three
around it and their numbers were left floating against nothing.

WHAT THAT COSTS, plainly: `onStatsPress` is passed by your own profile tab and
by no one else, so on somebody else's profile the Stats heading opens nothing
and the hours are not shown anywhere. The figure itself is not missing — a
public profile receives `minutes_watched` in full — so this is the card
choosing what to say, not the server withholding it. Two hours against ten
months is a rounding error, which is why the card is right to be brief; letting
a visitor reach Stats at all is the real fix, and it is still open.

### Stats sat a gutter inside every other block on the page

The page margin was spent twice: the grid's wrapper carries it, and the grid
carried it again itself. So the Stats heading lined up with Lists and Shows —
headings use the wrapper alone — while the four cards under it sat inset from
all of them, and the Lists box below sat further out again. One block, one
margin. The cards are wider for it, which is where the clock readings stopped
crowding their own edges.

### "EPISODES WATCHED" needed two lines to say itself

The label is the widest thing on a stat card and the first to give way — it
carries an emoji besides — so it wrapped, which pushes the number down and
leaves two cards in a row taller than the other two. It has the room now,
taken from the card's own padding and from letter-spacing that sixteen
uppercase characters were paying for sixteen times. NOT from the page gutter,
which is shared with every section heading above and below: narrowing it there
would have left Stats sticking out past the rest of the page.

### Picking a favourite, then unpicking, left half the faces blank

The favourite row re-sorts by vote share, so choosing somebody moves the cards
and unchoosing moves them back. Each card was keyed by name AND POSITION, so a
card that moved got a different key — React threw the node away and built a new
one rather than moving it, the picture remounted mid-flight, and what was left
was the card's own grey. Pick, unpick, and a row of characters turns into a row
of empty tiles that only a reopen brings back.

Keyed by the name alone now, which is already the identity: matching on it is
how picking works at all.

### A restore dropped 215 episodes and called itself ok

An episode you un-tick is remembered in a list of tombstones, so that
re-importing your own export cannot resurrect it: the export is made of
presences, and without that list every un-tick would come back on every import,
for ever. Correct, and load-bearing.

A CLOUD RESTORE IS NOT A RE-IMPORT. It says "make this device match the copy up
there", and that copy is generally newer than the tombstone. Worse, a tombstone
can be left by SOMEBODY ELSE'S DEVICE: an `unwatch` crossing the relay marks the
episode here as deliberately un-ticked, so a later restore refuses to bring it
back. One show lost 215 episodes that way, and the import's own diagnosis read
`"verdict":"ok"` — it had accepted all 1,260 rows and written 1,045.

A restore clears the tombstones first now. Re-importing an export still honours
them.

### The first sync landed on top of the first paint

Everything else the relay does is a sentence over the wire; taking the library
is a whole import, and the launch sync fires from the root effect. So the import
ran while the first screens were still mounting, and React reported a state
update on a component that had not finished. It waits for the app to be idle
now — once per account, a second later, which costs nobody anything.

### A device that had tried a self-hosted server went permanently deaf

The sync cursor is a position in one server's sequence, and it was stored as a
bare number. Point a phone at your own instance, sync until the cursor reads
353, point it back at ours where the same account's sequence has reached 1, and
it asks for everything after 353 — for ever. The relay has nothing that far
along and never will, so the device receives nothing again while reporting
itself perfectly in sync: the request succeeds, the last-sync time keeps
updating, and nothing on screen can show what is wrong.

The same shape as the publish fingerprints that cost three bugs in August: a
stamp that records a position but not whose. It carries the account and the
server now, and a change of either starts the count from the beginning.

The server was taught the other half of it as well, for devices already in this
state: a cursor further along than anything the relay holds is served from the
start rather than answered with silence.

### A second device arrived empty and waited to be told

Turning sync on starts the relay from that moment — nothing before it travels,
because the backup is what carries a library. Right for the device that already
has one; useless for the one that has just signed in. It sat there with nothing
in it, waiting for the next episode its owner happened to watch, and the only
way to fill it was a Restore button nobody should have to find.

The first sync on an account now takes the copy on the server by itself. The
import merges, so the device that already had everything loses nothing and the
device that had nothing gains it all — the same operation either way, which is
why it is safe to do without asking. Once per account, not once per device: the
stamp carries the profile id, so signing in as somebody else brings their
library too rather than reading "done" for ever.

The union goes back up afterwards. A restore marks what it took as already
backed up, which is true of the download and not of the merge — a device
holding rows the server never had would otherwise sit on them until its owner
next touched something.

### The other device never asked

Sending became immediate; RECEIVING did not. A pull happened at launch and when
the app returned to the foreground, and nowhere else — so two devices both
sitting open never heard each other. Tick an episode on the phone, look at the
tablet, and the tablet does nothing, because from where it stands nothing has
happened: it is not going to ask until somebody puts it away and picks it up.

It asks once a minute now, while it is the app in front of you, and stops the
moment it is not — a phone in a pocket asks for nothing. A minute rather than a
second because the relay is not a conversation: nobody needs their tablet to
keep up in real time, they need it to be right when they look at it.

### A tick reached the other device only after you left the app

Sync sent on background and on launch, the reasoning being that leaving the app
is when a batch of ticks is finished and therefore the cheapest moment to send
them. Both true, and together they made the wait invisible: tick an episode,
look at the tablet, nothing has moved. Nobody knows to background the app, and
nothing on screen says so.

It sends about a second after the tick now, debounced — marking a season is
twenty ops in a few seconds and twenty requests for one intention is the reason
batching existed at all, so the timer restarts on every op and a burst still
leaves as one request. The background and launch sends stay: they cover a
failed attempt, a device that was offline, and ops queued before sync was on.

### Your own server told you to buy Plus

Running it yourself is supposed to cost this project nothing — the self-host
screen says exactly that. But `is_plus` is written by a RevenueCat webhook that
a self-hosted instance never receives, so every profile on one reads zero, and
both `POST /v1/backup` and `POST /v1/sync` answered `plus_required`.

The result was a server that refused its own owner: your machine, your disk,
your electricity, and a message asking you to pay us for the use of them. The
one person who definitely should not see a paywall was the only person seeing
it.

A self-hosted instance now says so, and the paid gates stand down. Cloud backup
and keeping your own devices level work on your own box without a subscription.

This hands nothing to a stranger. The app still refuses to let any custom server
claim Plus for the features gated on the phone, so a "free Plus server, just
paste this URL" post buys nobody anything — and pointing the app at one takes
your own TMDB token and TheTVDB key besides, which is most of the work of
running it yourself.

### Connecting to your own server destroyed the backup you came to restore

"I use my own server" on the Restore screen is reached by exactly one kind of
phone: one with nothing on it, whose owner wants their library back. It routes
to the cloud backup screen, and `connectWebdav` proved the credentials by
uploading the library immediately — which, on that phone, is an empty ZIP
written straight over the backup.

Measured on 19 Sep 2026 on a real WebDAV server: 4,788,365 bytes became 6,310.
A decade, deleted in one tap, reported as "Backed up. Your library is safe off
this phone."

The rule already existed and had been written down — `publishProfile` refuses to
replace a profile from an empty library, and says so at length — but it had been
applied to publishing and never to backup. `serverBackupNow` had it too
(`hasLibrary()`); this one path did not.

So when there is nothing to send, the credentials are now proven by ASKING
rather than writing: HEAD the file, and if it is not there, HEAD the collection,
so a wrong folder is still told apart from an empty one. Nothing is uploaded and
no stamp is set, because the first real backup still has to happen. And instead
of announcing a backup that did not occur, the screen offers the copy that is
already up there — which is what the person came for.

### Erasing everything left the app remembering what it had just deleted

`wipeAllData` runs on Start Fresh, on erase-everything and on every non-merge
import, and it does `DELETE FROM meta` — which takes the onboarding flag, the
notification flag and the community flags with it. But three modules read those
rows ONCE, at import time, into module-level variables. The rows went; the
variables stayed.

So the app came back believing it had already onboarded you, already asked about
notifications and already offered the community, and skipped all three on the way
back in — silently, because every one of them is a "show this once" flag and
skipping is what they look like when they have been honoured.

`resetCommunityPromptCache()` had been written for exactly this and was never
called by anything. It is called now, from a registry on the wipe itself rather
than from each of the three call sites, so the next cache to be added does not
have to find them all.

### The community was offered to a screen nobody was looking at

Finishing an import routes to the notification ask, and the same flag that sends
you there is what brings the tab navigator into existence. So the tabs mounted
underneath the bell, offered the community, and were immediately replaced by the
notification screen's own exit — an offer presented to nothing.

It only happened once, which is the damaging part: presenting the prompt stamps
its flag, so the offer was spent on that discarded push and never came back. The
notification screen now makes the offer itself, once it has been answered, and
the tab navigator stands down while the bell is still owed.

The suppression is a session flag rather than a read of `notifyAsked`, because
anybody who onboarded before the notification screen existed also has that flag
unset — and they are precisely who the tab-layout offer was written for.

### Watching, on the home screen

The activity grid from the profile, as a widget on both platforms. One square
per day, shaded by how much was watched, today ringed. Size buys months: one on
a small tile, three on a medium. Nothing about it is decided twice — the grid
and the colour ramp are computed once in `pure.ts` and handed over flat, so the
widget and the profile cannot drift apart. It also turned up a bug in the ramp
itself: at a quarter of the accent per level the mix reached full strength on
level 3 and clamped, so the busiest day and the second busiest had always been
the same colour.

### An update you can put away

A new version no longer takes the whole screen. `minVersion` still does — that
is for a build that corrupts data — but an ordinary release is a sheet from the
bottom with a scrim that dismisses, stamped with the version so the next one
asks again and this one does not. And after an import that brings a decade back,
once per version, the app asks to be rated.

### The word "null" was somebody's comment

Some TV Time exports carry the literal string where the caption should be. The
importer trusted it, so 29 comments across 8 people had that word as their
entire body, on the episode and on the profile. Photo-only comments stay real;
a placeholder with no picture was never a comment at all.

### Smaller

- The join screen says which door you came in through. The export names the
  provider and the address you used on TV Time, and the screen otherwise asks a
  question the phone can already answer — answering it wrong does not fail, it
  quietly makes a second, empty profile.
- Wrapped builds for a thin month instead of refusing one. The fear behind the
  old floor of three is `wrappedSlides`'s job and it already does it: every card
  a period cannot fill is dropped rather than shown at zero.
- Wrapped is offered above the memory strip, and not at all for a month with
  nothing in it — the banner never consulted the rule the screen already had.
- The quiet-period screen is centred rather than stranded under the header.

### The buzzing could not be turned off

There was no setting, in any language. Every buzz in the app goes through two
functions in `haptics.ts`, so the gate is there rather than at the 59 call
sites, and the switch lives in Settings → App → General.

The value is **cached, not read per tap**: marking a season watched fires one of
these per episode, and a SQLite read inside that loop is a real cost for a
preference that changes about twice in a lifetime. `setHapticsOn` is the only
writer, so the cache cannot drift from the row.

On by default, because a tracker whose confirmation you cannot feel is the app
most people already have. Somebody who does not want it now says so once.

### "The Great" filed under T

Every library, video shop and streaming service ignores a leading article,
because filing a third of a catalogue under T is the same as not sorting it.
`compareTitles` in `pure.ts` is now the single comparison behind the shows tab,
the movies tab and list sorting.

**English articles only, deliberately.** The app ships in six languages but the
titles do not: `show-meta-fetch.ts` asks TheTVDB for the English translation, so
`shows.name` is English whatever the interface language is. Stripping "La"
would refile "La Femme Nikita" under F, which is right in France and wrong on an
English shelf. And the article is *dropped*, not moved — "Great, The" is a
card-catalogue habit that only makes sense on paper.

The tie-break is the original name, so "Office" and "The Office" hold a stable
order instead of swapping between renders, and the comparison still ends in
`localeCompare` so a user's Arabic list name orders sanely rather than by code
point.

### RESET and APPLY hid under Android's navigation bar

`filters-sheet.tsx` ended in `paddingBottom: 26`, measured on a phone with
gesture navigation where the system leaves about 20dp. Turn on three-button
navigation — any Android phone can — and the bar is around 48dp and drawn OVER
the app, because Expo forces edge-to-edge from SDK 54. The only two controls
that commit anything in that sheet sat underneath it.

Now `Math.max(insets.bottom + 10, 26)`, the same shape `action-sheet.tsx`
already used: the inset when there is one, the designed spacing when there is
not. **`popcorn-game.tsx` has the same missing inset** and was left alone — it
is a full-screen game rather than a control bar — but it is the next place to
look if this is reported again.

### "All aired" was cut to "Al…"

The badge shipped inside the same single-line `Text` as the episode code and the
unwatched count, so on a narrow phone the line ran out exactly where it was.
Reported from the community with mock-ups, which were right.

**The first fix was worse than the bug.** Making it a pill in a flex row, with
the code allowed to shrink, moved the truncation onto the EPISODE NUMBER — the
one thing on the card that cannot be guessed from anything else. The reporter's
own first suggestion was the answer: the badge is a green band on the artwork,
where it competes with nothing.

### Films answer to more than one name

A library imported from TV Time holds ONE title per film, and often not in the
language of the person looking for it. One real library stores the film as "La
Tortue rouge", so searching "The Red Turtle" returned zero rows and the film
looked missing. Measured both ways before and after, not assumed.

`alt-titles.ts` asks TMDB for each film in English and in the reader's own
language and stores the English, original and local names — two hundred films
per launch, once per film for ever, with a marker so a film with no other name
is never asked about twice. The search screen matches them.

**Named fields, not a bag of strings**, and that was a bug worth keeping on the
record: the first version stored an unlabelled array and guessed which entry was
English by picking the longest Latin string. That kept "La Tortue rouge" over
"The Red Turtle" — longer, Latin, and wrong — and for a film stored in English
with an Arabic original it would have offered the Arabic.

### Siri can answer, and tick things off

Three App Intents, in the app target rather than a new extension: the system
finds them in the app binary, and this project has already lost a widget
extension to `prebuild` once.

**Nothing touches the library from Swift.** The intents read a small index the
app publishes into the shared App Group — followed shows, where each is up to,
and films with their watch dates — and a mark is appended to a queue the app
drains on its next launch or foreground. Marking an episode touches watch rows,
counters, widgets and the community seed; that logic exists once, in TypeScript,
and a second copy in Swift is how a counter gets broken. `markWatched` takes an
optional date now, so a mark queued on Sunday is recorded as Sunday.

**What does not work, on the record, so nobody rediscovers this wall.** A spoken
title inside an App Shortcut phrase is never bound to a film. Verified with the
app name right, the full title right, the film visible in the offered list and
the phrase matching the template word for word. Tried: both phrase orders,
alternative app names, correcting the displayed title, cutting the list to sixty,
and `IndexedEntity` with Spotlight indexing, which is the mechanism built for
exactly this. The compiler also refuses a free-text parameter outright — only
`AppEntity` and `AppEnum` may appear in a phrase — so the one shape that would
work is not allowed. **What does work**: a phrase with no title in it, after
which Siri asks "Which film?" and accepts the spoken name, matched against the
whole library by our own code.

### The paywall was addressed to somebody else

Seven of the twelve Plus features, and five of the nine lines on that screen,
were about a profile other people look at. Four in five people who open the app
never join the community, so the screen read to almost every reader as "pay to
be social".

The first four lines are now what one person gets on their own phone — deep
stats, the heatmap, filters, themes — and the community half sits under a quiet
heading that says so. Nothing changed tier and nothing was removed.


### Ratings got a chart, a grid and a page of their own

The app has asked for a star on every episode since 1.0 and then had nowhere
to put the answer. There is a line across each season now, a grid of every
episode, and a page that says which one was the best and which was the worst.

**THE GAPS ARE THE FEATURE, and they are why this took a week.** An episode you
never rated is not a zero and not the average of its neighbours — it is
silence. The line breaks at it, the grid leaves the cell empty, and every
average ignores it rather than counting it as nothing. That rule lives in
`ratingSeries` and `ratingGrid` in `pure.ts` with tests, because a chart that
quietly joins across a gap looks completely correct and is the one bug here
that could never be caught by looking.

**A DOT CAN SAY WHICH EPISODE IT IS**, which is the thing everybody hated about
this chart in TV Time: you could see that something fell apart and never find
out what. Tap it, or press and drag along the line to read the season. The
target is the COLUMN and not the mark — the dots are six points across and
nobody can hit a dot — and a hold is what starts the scrub, because a plain
horizontal drag already means "next season".

**THE GRID SUITS A SPARSE LIBRARY BETTER THAN THE LINE DOES.** A real library
is 167 ratings across 28 shows; a line has to invent a rule for everything
else and a grid simply leaves it blank. Its colours are not ours — they were
sampled pixel by pixel out of the heatmap everybody has already seen, so
purple through blue reads the same here as it does anywhere else, and a five
here is a ten there.

**AND IT SHARES AS A PICTURE**, composed rather than screenshotted: poster,
title, the two figures, your handle as an address somebody can actually visit,
and the date, because a community average moves and a card without one is a
claim about today being read next month. A sixty-four episode season is three
thousand points tall and iOS refuses to photograph it, so the rows run in
side-by-side blocks like a newspaper column — the number of them is worked out
from the aspect rather than guessed, which is also why it looks better.

### An episode nobody rated was being counted as a zero

`vote_count` counts every ratings row, and a row can be emotions with no score
at all — somebody tapped "shocked" and moved on. Those rows add one to the
denominator and nothing to the numerator, so `score_sum / vote_count` read
LOWER than anybody had voted on every episode where people reacted without
rating. One episode of Fullmetal Alchemist sat at 0.0 and dragged the whole
season's line to the floor.

The server's own comment says it cannot fix this: the schema has no
`scored_count`. The score DISTRIBUTION does have it, so the mean is now taken
over the votes that carried a score, and an episode that collected only
reactions honestly has no average rather than a low one.

The same distinction, at the other end: **the same star again takes a rating
back**, and undoing DELETES the row rather than storing a zero. Every other
control on that screen toggled and the rating was the odd one out.

### A favourite per episode, which is how it was always asked

TV Time asked "who was your favourite?" per EPISODE and every archive answers
it that way. This server kept one row per person per SHOW, so importing
collapsed them — the first won and the rest came back as `skipped`, an honest
number for a real loss. Measured on one genuine archive: seventeen votes, five
shows with more than one, **eight rows dropped**. A ten-year library loses the
same proportion of hundreds.

Migration 0003's reasoning was right and was applied to the wrong thing: "a
per-episode rollup would spread a few thousand votes so thinly that every bar
would read 100%" is still true, and nothing here changes it. What it got wrong
was letting that govern STORAGE as well. Those are two rules. **The row is per
episode; the rollup is still per person per show**, at their most recent
favourite, so a bar reading "62% chose Jinx" still means 62% of people.

And the poll now answers about the episode it is printed under, instead of
showing the same two faces and the same two percentages on every episode of a
series.

### Cloud backup, and the only copy that crosses

A decade of watch history that exists on exactly one device is one dropped
phone away from gone. iCloud covers iPhones and Drive covers Android; neither
covers somebody moving between them or signed into neither.

Two destinations, one file, because the only thing that differs is the four
lines that put and get the bytes: **OpenTV's own server**, which needs Plus
because it costs us storage, and **your own WebDAV server** — Nextcloud,
ownCloud, a Synology box — which costs us nothing and is gated on nothing. It
sends the same TV Time-format ZIP the exporter already builds; a real heavy
library is 190 KB, because these are CSVs and not images.

**PLUS GATES WRITING AND NOTHING ELSE.** Download and delete need only a
token. A backup that locks when a card expires is not a backup, it is a
hostage — and the failure would be invisible until somebody's card actually
expired, so there is a test that lapses Plus and downloads anyway.

**The password is not in `meta`.** That table is inside the very ZIP this
feature uploads, so a credential there would ride along in every backup and
every export. Keychain, as the Jellyfin session already does it.

### An update is news, not an emergency

The update gate had one strength: a full screen nobody can dismiss. So the only
way to mention a new release was to lock everybody out of the app over a
feature, which meant it was never used for that at all.

**Two levels now, because they answer different questions.** `minVersion` is
still the emergency — a build that corrupts data, or calls a route the server
has removed — and still takes the whole screen, because the alternative is
somebody quietly losing a decade of history. `suggestedVersion` is the ordinary
case and gets a sheet from the bottom: it says there is an update, and the
reader can carry on watching television instead.

**Asked once per version.** Dismissing stamps the version it was about, so the
next release asks again and this one does not. Tapping the dark area counts as
Later, because a sheet you can only leave through a button is a blocker wearing
a sheet.

The emergency always wins; the two are never shown together.

### Asking to be rated, at the one moment anybody is pleased

Eight ratings and four written reviews, months into two stores. Nobody rates an
app they were never asked to rate, and that listing is the first thing a TV Time
refugee sees before they ever open the thing.

**There is exactly one good moment and it is not a launch.** The import summary
is on screen and a decade of history has just come back. Every other place in
the app is an interruption, so it asks there, once per version, and only when at
least fifty episodes came back — below that the import was a trial run, and
being asked to rate it is being asked about nothing. It has a No in it, because
a prompt that cannot be declined earns one-star reviews from the people it
interrupted.

**It is a link rather than Apple's own sheet, and not by choice.**
`expo-store-review` is the right tool and draws the in-app control, but 57.0.3
does not compile against this Xcode — `cannot find 'SceneGeometry' in scope`, in
the module's own Swift. Not a thing to fight before a release, so this opens the
review composer directly with `?action=write-review`, which needs no native code.
`maybeAskForRating` is the only caller either way, so swapping back is one file.

**About gained a plain "Rate OpenTV" row**, because somebody who actually wants
to write a review should never have to wait to be asked.

### The comment uuid TV Time gave you, kept before it is too late

CommsUni's archive holds the comment PICTURES that died with TV Time's CDN, and
it is addressed by TV Time's own comment uuid. `comments-prod-comments.csv`
carries that uuid on every row. The importer read the file and threw it away.

**Nothing already stored can stand in for it.** The old CloudFront URL carries a
DIFFERENT id — `758d716d…` in the path against `465a609f…` for the comment
itself — so the image address is no help. And the partner guide is explicit: an
id the app generated itself "will not match, and there is no way to recover the
mapping after the fact".

Which is what made this urgent rather than tidy. **Every import that ran without
the column produced comments whose pictures can never come back**, and that was
still true this morning.

`backfillCommentUuidsFromZip` fills it in for libraries imported before the
column existed, reading one csv out of the preserved export — the same shape as
the lists repair, and for the same reason: a `REIMPORT_REV` bump re-runs the
whole import behind a blocking overlay to recover 50 KB.

**It runs once at launch even though nothing reads the column yet.** The thing it
reads from can go away: the preserved ZIP is a file a user can delete, and once
it is gone the uuids are gone permanently, for a feature that has not shipped.
One csv, once per install ever, against losing it silently.

Matched on entity + text + date, the triple merge-mode import already treats as
a comment's identity. It is not a key and does not need to be: a wrong match
writes a uuid the archive answers `missing` for, which costs one request and
shows the comment without a picture — exactly what happens today. It only ever
fills blanks, so it cannot overwrite a good value with a guess.

### The privacy and terms addresses became rows, like the social ones

`links.ts` has said it since it shipped: **a link compiled into a release
cannot be fixed.** It said it about a Discord invite, which expires in seven
days. It was just as true of the two addresses hardcoded in four screens —
privacy and terms — and those are the ones App Review reads and the paywall is
legally required to show. Move the site or rename a path and every shipped copy
points at a 404 until a store update lands, which on iOS is days.

**THE SAME TABLE AND THE SAME FETCH**, under a `url.` prefix, because a second
mechanism for two strings is a second thing to remember. `appLinks()` drops the
prefixed keys so they never appear in the "where to find us" row, and the
deliberate globe fallback in `linkIcon` — the thing that lets a NEW service
arrive without an app release — is untouched.

**It falls back per key**, unlike the social list, which refuses to mix. The
reason they differ: a half-applied social list resurrects a service somebody
deliberately removed. A privacy URL has no such failure — there is one right
answer per key, and the bundled one is only ever stale, never wrong about which
page it means.

**The share domain stayed a constant, deliberately.** Routing it through
`appUrl` pulled `@/db` and `expo-sqlite` into `share-link.ts`, which
`jest.config.js` will not load, and took that file's whole suite down —
precisely the trap `CLAUDE.md` names. Lazy-requiring moved the failure from
import time to call time and no further, because the tests call it. Not worth a
mock: the domain changes only on a day that has a release in it anyway.

### "13m" was thirteen months, and read as thirteen minutes

Spotted on a real user's profile: their TV time said **13m 1d 2h** and their
film time said **1m 17d 11h**. The second is not a duration anybody can parse,
and the first quietly understated nine thousand episodes as a quarter of an
hour.

The compact stat card built its abbreviation with `u.slice(0, 1)`, so MONTHS
became "m". Months and minutes start with the same letter in English, and in a
language where they do not, the slice picks whatever letter happens to be
first — so this could never have worked, in any locale.

Each unit names its own short form now, translated like everything else:
`mo`, `d`, `h`, and `ش`, `ي`, `س` in Arabic. The two non-compact cards were
never affected; they spell the word out.

### A full iCloud stopped the backup silently

Raised by the owner, about his own phone: most people's iCloud is full — of
photos, not of this, because a heavy library is 194 KB — and when it is,
`ICloud.writeFile` throws.

The automatic backup is `void backupNow().catch(() => {})`, so that throw went
nowhere. No message, no mark, and the only trace was a "last backup" date that
quietly stopped moving. Somebody could go months believing they had a copy off
their phone when the last one had failed in March.

**Pressing the button by hand always surfaced it**, which is exactly why it
survived: the alert exists and works, and nobody presses a button for something
advertised as automatic.

So the failure is RECORDED now, and the settings screen says it standing
still — in red, with the system's own words underneath, because "backup failed"
is the same sentence for a full account and for iCloud Drive switched off, and
only one of those the reader can do anything about. Cleared on the next
success.

Same family as the two before it: something stops working, and the only place
that knows is a catch block.

### When Plus ends, the app says so

Reported after a subscription lapsed: the calendar switch was still on, the
cloud backup screen looked normal, and Tonight was still on the shows tab.
Nothing said anything. The calendar had quietly stopped filling and the only
way to discover it was to press Refresh and read an alert.

**A LAPSE HAS TO BE LEGIBLE STANDING STILL.** A row now says it, under the
switch, without being asked — and it goes to the paywall rather than leaving
somebody to work out what changed.

**WHAT STOPS IS THE WRITING, AND ONLY THE WRITING** — the rule `backup.ts`
already kept, now kept everywhere. The calendar stops adding new episodes and
**does not remove one entry already written**. Deleting them is the obvious
reading of "the feature stopped" and it is wrong: those are in somebody's real
diary next to their dentist and their flights, and an expired card must never
reach in there and take things out. Turning the switch off deliberately still
deletes the calendar; a card expiring does not.

Cloud backup was the same shape: uploading stops, the existing backup stays,
and downloading and deleting were never gated. That was already true and was
invisible — a card that expired in March would be found in June, with three
months of a library that never left the phone.

**"Could not set that up" is now its own separate sentence from "Plus ended".**
They were the same alert, which sends somebody to check their calendar
permissions for an hour over an expired card.

And the reason it was showing at all: `plusUi` is true wherever the tier is on
sale, so everybody can SEE a Plus feature and want it. Whether it RUNS is a
different question, and three places were asking the first one.

### Tonight — the app helps you watch, not only record — Plus

Every paid feature to date was a theme, a badge, a chart or a shelf. None of
them is missed on a Tuesday. This one answers the question somebody actually
has while standing in front of a library they own: **what do I watch now?**

Three questions — how long have you got, what sort of thing, what mood — and
then **three answers, never a page of them**. A longer list is the problem, not
the cure. Every question defaults to "doesn't matter", so three picks are on
screen the moment it opens; a screen that shows nothing until a form is filled
in is a form, and nobody fills in a form to decide what to watch.

**TIME EXCLUDES; MOOD NUDGES.** This distinction is the whole design and it
ruins the feature in both directions if reversed. Told you have half an hour, a
two-hour film is not a worse answer, it is a WRONG one. Mood is a preference
and a personal library is small, so filtering on genre would routinely return
nothing at all — it moves things up instead. And an unknown runtime is offered
only where being wrong is cheap, never when somebody said they had twenty
minutes.

**IT RANKS ON THINGS ONLY THIS APP KNOWS.** Half a dozen apps already pick a
film from a global catalogue and are better at it than we would be. Not one of
them knows you are two episodes from finishing The Bear, that you last opened
Severance four days ago, or what you gave Chernobyl. Two episodes from the end
of something you started is the most satisfying thing anybody can be offered,
so it wins — that is "finish something", folded in rather than sold separately.

**Three different decisions, not one show three times.** Ranked purely by
score, a library mid-way through one show returns that show's next three
episodes, which is the Watch Next screen with extra steps. One pick per show,
at most two of a kind. And it returns two rather than pad to three with
something silly.

### Catch up before the new season — Plus

Watch Next says what comes next. The calendar says when the season lands.
Neither says the thing anybody actually wants to know in September: **can I
make it, and at what pace.**

> The Last of Us — season 3 in 36 days. You are 9 episodes behind. Watch 2 a
> week and you finish 8 days early.

**A PLAN IS A PACE, NOT A DEADLINE.** "Nine episodes in 36 days" is a fact
nobody can act on; two a week is a thing to do on Tuesday. Rounded UP, always —
a plan needing 1.4 a week is a plan for two, and the slack shows up as
finishing early rather than as a promise quietly broken on premiere day.

**It never promises what it cannot.** Sixty episodes in a week is said plainly
to be more than a plan can honestly offer, rather than dressed up as a cheerful
pace that misses.

**Urgency is pace, not date** — the obvious sort is by premiere and it is
backwards. A premiere in three days with one episode left is calm; one in six
weeks with forty left is the emergency.

The hours are scaled from the runtimes that are known rather than summed from
them. Roughly forty per cent of episodes carry no runtime, so a plain sum reads
forty per cent short — and "six hours" when the truth is ten is exactly the
kind of wrong that makes somebody miss a premiere they were told they would
make.

### The series a film belongs to, ticked

Open Iron Man and the whole Iron Man collection is there in release order, with
what you have watched already ticked and "next up" named.

**THE HALF THAT IS A FACT.** TMDB maintains these collections, so this costs
nothing and is somebody else's job to keep current. What TMDB does NOT know is
that Andor comes before Rogue One which comes before A New Hope — a mixed
film-and-television chronology is an editorial opinion, not a fact in any
catalogue, and maintaining one is a permanent job rather than a piece of code.
So the free half ships, and the curated half waits to see whether anybody uses
this one.

**Matched on the TMDB id first, the name second.** The library's primary key is
a name and names collide — "Amado" (2011) and "Amado" (2022) are two films the
catalogue tells apart only by id — and ticking the wrong one is worse than
ticking neither, because it is invisible.

**The count ignores what is not out yet**, or a series you have completely
watched could never say so.

### Your own devices, kept level — Plus

The phone and the tablet each held a separate library. Cloud backup fixed
losing a phone; it never fixed having two.

**WHY NOT JUST SEND THE BACKUP BOTH WAYS**, which is the obvious answer and is
wrong. That ZIP is a TV Time-format export, and every row of a TV Time export
is something you HAVE. Un-marking an episode, taking a rating back and deleting
a film are ABSENCES, and an absence cannot be written into a format made of
presences. A sync built on the ZIP silently resurrects everything you deleted
on the other device, on every sync, for ever.

**SO INTENT TRAVELS, NOT STATE.** The phone says "watched S2E3", "took that
rating back", "deleted that film", and the tablet does the same thing to its
own database — through the very same functions the screens use, so the episode
counter, the streaks, the widget and the calendar all come out right by
construction. Shipping the ROW instead would mean shipping `episodesSeen` with
it, and two devices that disagree about a derived number have no way to settle
the argument.

**The server still cannot answer "what did they watch."** These are short-lived
relay messages, pruned after ninety days, not a history table. Drop the table
whole and every device keeps its complete library and loses only the few
minutes in flight.

**PLUS GATES SENDING, NEVER RECEIVING** — the rule cloud backup already keeps.
When a subscription lapses, this device stops telling the others and still
hears them, and still holds everything it ever had. The outbox is kept, so
renewing resumes rather than restarts.

**Ordered by the clock on the device that acted**, not by arrival. Rate then
unrate leaves nothing; unrate then rate leaves a rating — and a phone that was
offline all morning pushes its morning after the tablet pushed its afternoon.

A device away longer than the relay keeps messages is told so and falls back to
the full backup, which is the one thing that is always complete. Nothing is
dropped for being offline: the queue is only emptied once the server has
acknowledged it.

### A new phone can now find that backup

The cloud backup above shipped with a hole in exactly the journey it exists
for. A person who loses their phone, installs OpenTV on a new one and opens
it is offered iCloud, a TV Time import, or starting fresh — and nothing at all
about the copy sitting on a server. To reach it they would have had to finish
onboarding with an empty library, find the community, sign in, then find
Settings → Data → Cloud backup. Nobody does that; they conclude it is gone.

So the welcome screen has a third option, **Restore a backup**, and signing in
is the whole of it — the backup is keyed to the profile and nothing else. What
is found is described before it is restored: the name on it, the date, and how
many shows, episodes and films. "Restore" with nothing behind it is a button
somebody presses in hope.

It also offers **your own server** from the same screen, which needs no account
of ours at all — and it merges, so a phone that already has something on it
keeps it.

### Crash reports, on before our first line runs

Somebody installed the app and it never got past the splash screen, and there
was nothing to look at. The app had shipped for months with analytics and no
crash reporting at all, so the only signal was a message in Discord.

**NOT GATED ON COMMUNITY CONSENT, and the reason is that bug.** Somebody who
cannot get past the opening screen has not joined and cannot — a reporter
waiting for permission would never see the one crash that made them give up.
So collection starts with the process and `crash.ts` can only turn it OFF,
which inverts how `analytics.ts` works and is why the choice is reapplied on
every launch. Disclosed in the privacy policy and switchable in Settings →
Data.


### Your shows, in the calendar you already look at — Plus

The app has had episode reminders since 1.1 and they answer a different
question: a reminder interrupts you on the day, a calendar answers "what is
this week" before the week starts. It is also what every tracker that charges
for anything charges for — Simkl sells iCal and Google Calendar sync in VIP —
and unlike five of this app's nine Plus benefits it needs no community, no
profile and nobody else. Four in five users never join; this is for them.

**ITS OWN CALENDAR, NEVER YOURS.** Writing into somebody's default calendar
fills their work diary with television with no way back except deleting events
one at a time. OpenTV makes one of its own, which the phone can hide with a
switch — and turning the setting off deletes it outright rather than leaving
sixty entries nothing maintains.

**TIMED WHEN BOTH HALVES ARE KNOWN, a whole day when either is missing.**
TheTVDB's series record carries `airsTime` and its episode records carry a
`runtime`; neither was being read, and both arrive on responses this app
already makes — exactly like the episode synopsis before them. A start without
a length, or a length without a start, is a guess dressed as a fact, and a
wrong hour in a diary looks every bit as authoritative as a right one.

**A SEASON DROPPED IN ONE GO RUNS BACK TO BACK.** Ten episodes sharing a date
is a streaming release, and giving them all the same hour stacks ten identical
blocks on each other. The first starts at the show's hour and each one after it
begins where the last ended — which is also how somebody watches them. Two
different shows on the same evening still share the hour: they are on different
channels and the reader decides.

**Films too**, with a three-year horizon rather than the episodes' sixty days.
An episode is announced weeks out and a film years out, and years out is
exactly when somebody wants it in their calendar.

**WHAT THIS COST, AND WHY IT IS WORTH WRITING DOWN.** Seventeen builds, most of
them spent on a switch that failed silently. In order: the package's old API
now throws rather than warns (`expo-calendar/legacy`); the permission request
sat outside its own try block so the whole function rejected and the caller had
no catch; iOS 17 split the calendar usage description into two keys and we
shipped the pre-17 one, so a full-access request was refused before anybody was
asked; a calendar source cannot be invented and must be borrowed from one the
device already has; a borrowed source can still refuse additions, and nothing
says in advance which will. Every one of those was invisible until the error
stopped being swallowed — and twice it was swallowed by code of mine written to
report it.

EventKit then refused, twice, to change what it had already stored: an update
will not turn a whole-day entry into a timed one, and will not reliably shrink
one written with the wrong end. Entries whose shape changed are deleted and
remade, and a rules stamp rebuilds anything written under older ones, once.

### Trakt and Simkl, read but not announced

`foreign-import.ts` has read both since 19 August: `traktRows`, `simklRows`,
seventeen passing tests, and a source type naming all three services.
`detectForeignSource` returned only `'letterboxd'`, and the importer's file walk
only ever opened `.csv` — so a Trakt or Simkl export was refused with no reason
given, by code that already knew how to read it. The file walk now opens `.json`
too, so those exports import.

**BY SHAPE, NOT BY NAME**, which is the rule the CSV detector already keeps: a
ZIP called "trakt.zip" holding a Simkl backup must import as Simkl. A Simkl
backup is one object carrying `shows`, `movies` or `anime`; a Trakt export is
several arrays, and which is which is knowable from what the items carry —
`rated_at` is a rating, `listed_at` a watchlist entry, `watched_at` a watch.

**NO REAL EXPORT HAS EVER BEEN THROUGH IT**, and none can be obtained — nobody
here has an account on either service. The shapes come from those services'
documented API responses, which is what the ZIPs contain, and from the tests.

**SO IT SHIPS UNADVERTISED.** There is no button, no label and no line in the
store notes for it: drop such a ZIP on the import screen and it works, and
nothing anywhere claims it will. That costs nothing — the code is inert until
somebody hands it a file of that shape, and the import stays merge-mode, so a
wrong guess fills no gap rather than damaging a library. The first real file
somebody sends is what turns this into a feature with a name on it.

### Smaller things, most of them reported

**Remembered people had no faces.** The Recent list in search recorded a handle
and dropped the avatar, so every person was the same grey outline. The avatar is
stored with the entry now, and a person is drawn as a circle rather than in a
poster's rectangle.

**The server is told which build is asking.** A Plus grant was written for
somebody and never appeared on their phone, and there was no way to tell whether
they had not reopened the app or were on a version older than 1.5.0, where
reading a grant shipped. A version string and nothing else — no device model, no
identifier — stored on the same one-write-a-day guard as `last_seen_at`.

**Catching up on season eighteen is not eighteen presses.** Marking a season
counts what is unwatched in the seasons before it and offers to take those
too — as a second button, never as the default: somebody may be watching out
of order, and silently ticking nineteen seasons is unrecoverable in one press.

**The cast row was photographs of adults standing in for Aang.** It drew the
performer's headshot, so every anime and cartoon got a rail of unrecognisable
faces with the right names under them. `characterFace` already existed for
exactly this and was only being used by the favourite poll.

**"Episode info" had shown "—/5" on every episode of every show** since the
line was written. It read `EpisodeMeta.rating`, a field nothing in this
codebase has ever written to.

**The favourite poll was answering before it asked.** The rule is written out
on that screen for the score and the emotions — percentages are revealed by
your own vote, because a row of numbers under the options is a suggestion —
and the character poll was showing them to everybody on arrival.

**Two viewports were still measured once, at launch.** Apple announced a
foldable iPhone, and a fold is not a new screen size to design for: it is an
app being resized while it runs, which is the same event as an iPad rotating.
The app already answered that in twenty-eight files; these were the two that
did not, and one of them was a paged carousel using a frozen width as both its
snap interval and its page-number divisor.


---


## 1.6.2 — iOS build 41, Android versionCode 50, 6 Sep 2026

### Your own server, and the setting that makes that true

**`backend/SELF-HOSTING.md` PROMISED A SCREEN THAT DID NOT EXIST.** It is one
container and a directory — `docker compose up`, a SQLite file, a folder of
pictures — and it ended with "point the app at it: **Settings → Server**".
There was no such row. The address was a build-time constant, so self-hosting
meant building the app from source, and the document described a server nobody
could reach.

So the row exists now, under Your data, and `api.ts` resolves the address at
call time instead of at build time. An install that never touches it is
byte-for-byte what it was: `serverUrl()` falls back to `API_BASE_URL`.

**CHANGING IT SIGNS THE DEVICE OUT, and that is the whole design.** A session
token is issued by one server and means nothing to another; a profile id, a
handle, every cached aggregate and every "already published" stamp describe the
server that answered them. Carrying any of that across is this codebase's
oldest bug shape — state kept without the condition it was made under — and it
would present as an account that exists on a server which has never heard of
it. `switchServer()` signs out, clears what leaving clears, and clears
`origin = 'app'` on comments, because that flag means "the server already has
this" and the new one does not. **The local library is untouched**: which
server you talk to has nothing to do with what you watched.

**ALL THREE OR NONE.** Pointing the app at your own server while it still
fetches every poster on OUR keys is half a move: the community data is yours
and the metadata traffic is still ours, issued to our application under terms
that name us. So **Settings → Your data → Community server** opens one screen
with three fields — server, TMDB token, TheTVDB key — and the switch will not
save without all three. Going back to the official server is one empty field,
and the keys are left alone, because they are the reader's and they work
either way.

**AND THE KEYS ARE TESTED BEFORE ANYTHING IS WRITTEN.** A required field whose
value is wrong is worse than an optional one: the app would come back with no
artwork, no titles and nothing explaining why. One call each — TMDB's
`/configuration`, TheTVDB's `/login`, both at once — and a rejected key never
reaches the database. A NETWORK failure is not a rejection and says so: a good
key refused because a train went into a tunnel is the error nobody could argue
with.

**AND THE OTHER TWO HALVES, IN THE SAME PLACE.** Pointing the app at your own
server changes nothing about where artwork comes from: metadata never touches
the community server — the phone asks TMDB and TheTVDB directly — so a
self-hosted setup was still fetching every poster on OUR bundled keys.
Somebody running everything themselves reasonably wants none of ours in it, so
the section now holds three rows together: **Community server**, **TMDB
token**, **TheTVDB key**, with one line saying why they belong together.

TheTVDB's own-key setting already existed (`userTvdbKey`, a safety net for the
shared free-tier key expiring); TMDB now has the same shape (`activeTmdbToken`
falls back to the bundled one). Blank means the app's key, which is what every
store install uses and always has. Changing a metadata token does NOT sign
anybody out — it is not an identity, it is which account the artwork is
fetched on.

**AND A GRANT IS ONLY A GRANT FROM THE SERVER THAT SELLS THE TIER.**
`/v1/me` answers `is_plus` on whatever server the phone is pointed at, and that
server is now self-hostable — so without a guard, running the container and
opening the dashboard would hand anybody Plus. **The danger is not the person
who self-hosts**: they were never going to pay, every Plus feature is
client-side, and it costs nothing. It is what would follow — a public "free
Plus server, just paste this URL", which lures ordinary readers into putting
their comments and their profile on a stranger's box for the sake of a theme.
That harms them, not us.

So a server grant counts from the official server only, in both places that
act on one (`setServerPlus`, and the immediate switch-on in `refreshSession`).
**A RECEIPT IS HONOURED EVERYWHERE**: somebody who self-hosts and subscribes
keeps every Plus feature, because the store answered rather than the server.
Self-hosting is not a lesser tier — a stranger's server is simply not the
thing that sells this one.

**HTTPS ONLY, except a machine you are standing at.** iOS App Transport
Security refuses plain HTTP, so accepting it in the box would mean an
undiagnosable network error at every request instead of a sentence under the
field. `localhost`, `127.0.0.1` and `*.local` are allowed, for a simulator and
a NAS. Jellyfin's address box shares the parser and passes `allowHttp` — a
Jellyfin box usually is on a LAN — so there is one implementation of "somebody
typed a hostname" rather than two that disagree about trailing slashes.

### Joining is asked for where the reason already exists

**A THIRD OF THE PEOPLE WHO HAVE THE APP HAVE JOINED** — about 100 community
accounts against ~300 RevenueCat customers, which is every install that ever
opened the app, anonymous id and all (RC counts devices, not people: a
reinstall without an account is a second customer). The other two hundred did
not refuse. Most were never asked anywhere they would notice, because all
eleven doors into `/join` sit on screens somebody only opens if they already
care about the community.

**"JOIN THE COMMUNITY TO COMMENT" WAS NOT TRUE**, and that was the real
problem. A user can already write — their notes are kept locally and always
have been — and reading the public thread has never needed an account either
(`comment-thread.tsx` says so in as many words: "nothing is blurred to sell an
account"). What an account changes is that somebody else can read what they
wrote. So the row says the thing that is actually different:

> **13 people are talking here.**
> What you write stays private until you join.

**PEOPLE, NOT COMMENTS.** The count is DISTINCT AUTHORS, taken from the page
already loaded — no extra request, no new field on the endpoint, and a partial
page undercounts, which is the safe direction. Fourteen comments can be two
people, and "13 people" over three authors would be a lie. Under three authors
it says nothing at all: announcing a thin thread advertises the emptiness
instead of the place.

**THE STRONGEST SENTENCE IS ABOUT THEM, NOT ABOUT US.** After an import, the
summary names what they brought — *312 comments you wrote · 14 people you
followed* — and then the fact that matters: **right now, only you can see any
of it.** Both numbers come out of the export they just imported, from SQLite
and `meta`. Their own archive screen carries the same line above the list.

**NOT ONE REQUEST IS MADE FOR SOMEBODY WHO HAS NOT JOINED**, and that rule
decided the design. An earlier draft put the count on the episode screen,
which would have meant a call per episode for every user including the ones
who declined the community — exactly what `community-prefetch.ts` already
refuses to do (`if (!isJoined()) return;`). So the count lives inside the
thread, which the reader opened deliberately, and the import numbers are
local. A device that declines the community still contacts nothing, ever.

**NO WALL, AND NO TEASER.** Hiding the comments behind the count was
considered and rejected: at this size most threads hold nought or one, so a
locked "0 comments — join to see" would advertise the empty room on every
episode, and somebody who joined for thirteen comments and found three would
never come back. Reading stays open, as it always has been.

**AND JOINING STILL DOES NOT PUBLISH THE OLD ONES.** `community-seed.ts` keeps
that a separate, explicit offer, and none of this touches it: words written in
2019 inside somebody else's app becoming rows other people can read is a
decision, not a side effect of signing in.

**AND ONE MOMENT THAT IS EARNED RATHER THAN SCHEDULED.** After somebody
writes their TENTH private note — a person who plainly has things to say about
what they watch — the app says so once, in a lifetime:

> **You've written 10 comments.**
> Nobody has read a word of them.

`shouldOfferAfterWriting()` has its own stamp rather than sharing the launch
prompt's `asked`, because whichever fired first would otherwise silence the
other, and they say different things at different moments. "Not now" silences
it for good, as it does everywhere else, and the count comes from SQLite.

### Every share carries a way back

Seven share surfaces left the app with no address on them — an invite that
said "Join me on OpenTV" and gave the reader nothing to tap, so half of them
had to go and search a store by name. `share-link.ts` holds the domain in one
place (not copied into six locale files) and every share now ends with a link:
`/download`, which carries both stores, or — for a member sharing their
profile — `theopentv.com/@handle`, a real page that unfurls into a card on
Discord and iMessage and carries the download link itself.

### "All aired" — for the people who won't start a season until it's finished

**ASKED FOR ON DISCORD BY LOVERANK, 6 SEP.** "I don't like to start any season
before it is released in full" — a real way of watching, and one the app
answers badly: the Watch Next row says `S04 | E17 +20` and nothing about
whether those twenty exist yet or are still coming out weekly.

Everything needed is already on the phone. Every episode carries an air date
(the Upcoming tab and the `+n` counts are built on them), so this is
surfacing, not fetching:

- **On the Watch Next row**, beside the code: **All aired** when every episode
  of the *current* season has an air date in the past; **3 to come** when it
  does not. SEASON-LEVEL, NOT SHOW-LEVEL — the decision being made is "do I
  start this season", and show-level would be wrong for anything still running.
- **A "Fully aired" chip** in the Progress group of the filter sheet, so the
  whole list can be only complete seasons in one tap — and saved as a preset.

**THE EDGE CASE THAT MATTERS MORE THAN THE FEATURE.** A season with no
announced episode count — TheTVDB often lists a season as it airs — must show
*airing*, never *All aired*. For this user a false "complete" is worse than
nothing: it is the exact promise they asked for, broken.

**Built.** `seasonAirState()` in `pure.ts` answers for ONE season and comes
back null — nothing claimed — for a zero count, an episode the map has not
got, or an episode with no date; every branch has a test. The row shows
**All aired** in green or *3 to come* beside the `+n`. The filter sheet gets a
free "Season" group (Fully aired / Still airing) as its own axis, `aired`, so
it composes with Progress instead of fighting it, and saves into presets like
everything else; old presets read back with the axis empty.

### The emotion calendar becomes a profile block

**IT IS THE MOST VISUAL THING IN THE APP AND IT IS TWO TAPS DEEP.** Profile →
Stats → Emotion calendar. The owner went looking for it in the profile-widget
picker and it was not there — Banner, Bio, Followers, Stats, Lists, Shows,
Favourites, Movies, Timeline, and no calendar. A wall of coloured days is
exactly the kind of block a profile is for, and it is the one people would
screenshot.

So it joins `components/profile-template.tsx` as a draggable block: a compact
version of the grid — the last few months, one square per day, coloured by the
feeling tapped on that day's episodes — with a tap through to the full screen.
Same rules as the other blocks: the container owns the spacing, the block is
clipped rather than sized to the screen edge, and the public profile renders
it through the same template as the owner's tab so the two cannot drift.

**WHAT IT PUBLISHES.** The public copy needs day-level colour, which is a new
shape for `published` — a short array of `(day, dominant emotion)` for the
window shown, nothing per-episode. Bump `PUBLISH_REVISION` so every phone
re-publishes. It is opt-in like every block: a profile that never adds it
sends nothing.

Empty state matters more than usual here: a member who has never tapped a
feeling has a grid of plain squares, which reads as broken. The block shows a
one-line invitation instead until there are at least a handful of coloured
days, and stays hidden on the public profile until then.

**Built** as the sized widget `emotionCalendar` (three months at 2x1, six at
2x2) in `profile-widgets.tsx`: weeks as columns, one square a day, coloured
by `dominantEmotion` of that day's votes, tap-through to the full calendar on
the owner's phone. It publishes `(day, feeling)` pairs and nothing else, only
from five coloured days up; `PUBLISH_REVISION` is 8.

### A device with a handle but no session must look signed out everywhere

**SEEN ON THE OWNER'S OWN PHONE, 5 SEP.** The profile tab drew
`mahmoodbashar08` with followers, comments and lists; Settings showed the same
username — and, two rows down, **"Join the community"** with *Member since:
Today*. The phone had a handle in `meta` and no token in the Keychain, so
`refreshSession` returned before `/v1/me`, no request ever reached the server
(`last_seen_at` sat on the previous day while the app was open), and a Plus
grant made from the dashboard could never arrive. The dashboard was blamed; the
phone had simply never asked.

This is the family CLAUDE.md already documents — a device showing itself
signed in when it is not — with a new member: the cached handle survives
whatever removed the token, so half the app says joined and half says join.
The fix is one rule: **a handle without a token is signed out.** Reconcile on
launch, clear the cached profile, show the welcome path, and never let the
profile tab render an account the device cannot prove. The bug the fix
prevents is the one that just cost an evening: a working grant, an open app,
and nothing between them.

**Built** in `refreshSession()`: when `joined` is off but a handle or profile
id is still in `meta`, both are cleared and the subscribers notified, before
anything else happens on launch.

### Jellyfin, and Plex finally proven

**PLEX SHIPPED IN 1.6.0 AND HAS NEVER SYNCED A REAL LIBRARY.** The PIN flow was
tested against the live API; the half that reads a library and ticks episodes
was not, because there was no server to point it at. `plex.tsx` says so on
screen — `plex.newWarning` — and that line stays until a real sync has been
confirmed. Confirming it is the first half of this release, and it is testing
rather than building.

**JELLYFIN IS THE SECOND HALF, and it is the better fit of the two.** Open
source, self-hosted, no company between the user and their own server, and its
users are people who already decided their watch history should not live on
somebody else's machine — which is the argument this app is built on. Plex has
more users; Jellyfin has the ones who will read "there is no watch-history
table on the server" and understand why that sentence is there.

The shape is already settled, and almost none of it is new code:

- **The decision layer is shared and source-agnostic.** `externalWatchesToApply`
  in `pure.ts` decides what may be written — not season 0, not a show you do not
  track, not an episode already recorded, not the same episode twice in one
  batch — and it does not know or care which server the rows came from. It was
  written for Trakt, it is what Plex uses, and Jellyfin gets it for nothing.
  Every refusal has a test, because a scrobbler's mistakes are silent and
  cumulative: a duplicate tick looks like nothing on screen while every total,
  streak and chart built on it drifts.
- **It matches on ids, never on titles.** Jellyfin stores `ProviderIds.Tvdb` on
  a series, which is the same guarantee `tvdb://` gives on Plex. A series
  Jellyfin never matched has no id, so its episodes are refused. An honest gap
  beats a wrong tick.
- **Batched where Plex could not be.** Plex needs one metadata request per show
  to find its GUID; Jellyfin's `/Items?ids=…` takes a hundred at a time.
- **The watermark, the Keychain and the disconnect rules are unchanged.** The
  token is a credential to somebody else's server, so it lives in the Keychain
  and not in `meta` — `meta` is a plain table inside a database that gets
  exported, backed up and restored. Disconnecting clears the watermark with the
  token, because reconnecting a *different* account against the old mark would
  skip everything that account watched before it.

**WHAT IS DIFFERENT IS THE CONNECTING.** Plex has a central directory, so a PIN
is enough and no address is ever typed. Jellyfin has no directory by design —
there is nobody in the middle to ask — so the user types a server address, a
username and a password. That is not a worse flow, it is the same decentralised
property that makes Jellyfin worth supporting, showing up in the one place it
costs something.

It reads and never writes, like Plex. No "sync back", no attempt to keep the two
in step. A media server is treated as another export that happens to be live —
exactly the standing the GDPR ZIP has. The phone stays the source of truth.

**Jellyfin built:** `jellyfin.ts` (authenticate by name, played episodes newest
first to the watermark, `Items?Ids=` batched series → `ProviderIds.Tvdb`),
`jellyfin-sync.ts` (the twin of `plex-sync.ts`, session JSON in the Keychain,
address alone in `meta`), `app/jellyfin.tsx` (address, username, password;
the password is sent once and dropped), a Settings row under Plex, and a
launch sync beside Plex's. **Plex is still NOT proven** against a real
library — that needs a server to point at, and `plex.newWarning` stays until
it has been. Jellyfin carries no such warning but has the same status: tested
against the API shape, not a real server. Both are read-only and add-only.

### Plus is gated when it is bought and never taken back when it ends

**FOUND ON THE OWNER'S OWN ACCOUNT.** `mahmoodbashar08` reads `is_plus = 0`,
`plus_until = NULL` on the server — a sandbox subscription from 21 Aug that
expired within the hour, exactly as Apple's sandbox is meant to. The phone kept
wearing the tier anyway.

**ONE OF THE FOUR PLUS APPEARANCE SETTINGS CHECKS ENTITLEMENT WHEN IT IS READ.**
Every one of them checks when it is SET — `requirePlus('themes')`,
`requirePlus('icons')`, `requirePlus('profile_layout')` — which is the half that
stops a free user turning it on, and does nothing at all about the day the
subscription ends:

| | gated on set | reverts on lapse |
|---|---|---|
| custom accent hex | yes | **yes** |
| OLED black | yes | no |
| custom app icon | yes | no |
| profile layout | yes | no |

`theme.ts` line 104 drops a custom accent when `plusEntitled` is not `1`, and
its comment explains precisely why — without it the profile reverts to plain
black while the tab bar, the buttons and the filter chips keep the old colour,
"the one visible reminder of a tier they no longer have, everywhere except the
screen it belongs to." Two lines below, `const oled = readMeta(OLED_KEY) === '1'`
has no such check. Same file, same concern, one guard.

So an expired subscriber keeps OLED black, their custom icon and their arranged
profile for ever. **This is the codebase's oldest bug shape again** — a state
recorded without the condition it was made under — and it is the fifth
instance: the publish fingerprint, the seed revision, the `origin = 'app'`
comment rows, the image-seed cursor, and now this.

**THE EIGHT NAMED ACCENTS ARE NOT PART OF THIS.** Choosing orange or purple is
free and always has been; only an arbitrary hex pulled from artwork is the paid
one. A coloured rating control on a free account is correct behaviour and must
stay correct after the fix.

**Built:** `theme.ts` reads OLED against `plusEntitled` exactly as it reads the
accent; `getProfileLayout()` answers null without the entitlement, so the
arrangement (and what gets published) reverts to the classic page;
`setPlusEntitled(false)` sets the app icon back to the default, because the
OS holds that one and nothing re-reads it.

**A one-launch lag is expected and should be left alone.** `theme.ts` resolves
at module load, before `/v1/me` and RevenueCat have answered, so the launch on
which Plus lapses still paints the old appearance and the next one is clean.
That is the deliberate consequence of baking the theme in at load — see the
file header — and chasing it would mean a theme that can change mid-session,
which is the thing that design exists to prevent.

---

### Wrapped, redesigned: eight cards, each its own composition

**THE OLD DECK WAS ONE CARD WITH DIFFERENT STRINGS** — ten of twelve slides
were a sentence and a number centred on a faintly tinted rectangle, and the
owner said so. The new deck is built to an art-direction reference (cinematic,
black, OpenTV yellow, very large type, the reader's own artwork as part of
the composition) and reduced to eight cards that each OWN their layout:

| card | what it is | artwork |
|---|---|---|
| hook | the period, a spread of the reader's posters and backdrops, *We looked at your June. You definitely had a type.* | up to 5 |
| scale | the hours as one enormous yellow number; episodes and films beside it | one backdrop, dimmed, optional |
| obsession | the top show's backdrop bleeding off the top, its poster, its name at whatever size fits three lines | backdrop + poster |
| taste | the primary genre enormous over a three-crop mosaic; *Crime wasn't far behind.* | 3 |
| personality | THE INVERTED CARD: a watching TYPE — Binger, Loyalist, Explorer, Regular, Comfort Watcher — set in black ink on a solid yellow plate, the one place in the deck the colours swap; under it the type's EVIDENCE from the period's own numbers (*10 episodes in one evening*, *23 of 30 days*) and the new/continued split | none, by design |
| biggestDay | *What happened on June 6?* — the count huge, an abstract month grid with the day lit | none |
| activity | *You were around a lot.* — active/total days, the month as a 7-wide grid of yellow cells, the streak | none |
| hero | the album cover of the month: one dominant backdrop, supporting crops, the reader's name, the month huge in yellow, the type as a chip, the totals, the top titles | up to 6 |

**EVERYTHING ON EVERY CARD IS THE READER'S OWN DATA.** `pickArtwork()` walks
the ranked top shows and hands each card the images it can actually fill,
preferring backdrops for wide slots and posters for tall ones, never
repeating a URL, and a card lays out for the count it received — no empty
frames. Backdrops come from the show metadata the show page already reads;
posters from the library row. Nothing is fetched to open a recap and nothing
is uploaded.

**THE WATCHING TYPE IS COMPUTED, NOT CLAIMED.** `watchingType()` in `pure.ts`
reads only figures the period already has — biggest day, episodes per active
day, the top show's share, presence across the month, new against returning
— and every branch has a test. It is deliberately not the rating personality
from Deep Stats, which describes how somebody scores things, not how they
watch.

**THREE THINGS THAT WERE WRONG ON THE FIRST DEVICE RENDER**, kept here
because each is the kind that comes back:

- *"SAVIN / G HOPE"* — `adjustsFontSizeToFit` shrinks only after a LINE
  overflows, so a single word wider than the box is broken by character
  first. `fitSize()` caps the size from the longest word before layout.
- The yellow glow drew as **concentric rings** over photographs. Stacked
  Views at stepped alpha are fine on black and terrible on a face. Both the
  glow and the black fade are now single inlined PNG alpha ramps, stretched
  by `expo-image` — smooth at any size, and they survive `view-shot`.
- The diagonal yellow "seam" beam is gone from every card at the owner's
  request — over a photograph a hard line reads as a stripe, not as light.
  Only the soft glow remains as the recurring motif.
- The taste mosaic had four crops fighting the genre word. Three, and the
  middle third is left to the type — and the crops were dimmed to invisibility
  on the first pass; the picture is allowed to be a picture now.
- The scale card was a number in a void: the backdrop sat in the bottom
  third at half strength. It is full-bleed now, held to a night level with
  the number the brightest thing on it — the reference's lit room, made from
  the reader's own artwork.
- Numbers could run off the card. `numberSize()` caps the size from the
  digit count BEFORE layout, every big number sits in a box that can shrink,
  and a one-word headline gets exactly one line, so it can only ever get
  smaller — never split, never wrap.
- The activity grid was sized by width alone and a 31-day month ran it into
  the streak line. It is sized by height too, laid out in flow so nothing can
  overlap, floored so a seventh cell never wraps to a new row — and "You
  were around a lot" is only said above two days in five.

**THE SECOND PASS: ONE CAMPAIGN, TWO FAMILIES, A YEAR IS NOT A MONTH.** The
first device renders were uneven — some cards were posters, some were still
dashboards, and a year was a month with a different label. The pass kept the
cards that worked (scale, obsession, the monthly personality and biggest day)
and rebuilt the rest:

- **Artwork is planned for the deck, not per card.** `deckArt()` decides
  once: obsession OWNS the top show's pictures, and every other card asks
  for something else first (`pickArtwork(…, avoid)`), falling back to the
  top show only when there is nothing else — so five shows are the whole
  month and one show is still one show everywhere, never a hole. The taste
  card asks the titles of its own genres first (`titlesInGenre`; top shows
  now carry `genres`).
- **Taste** is a spread, not a mosaic: the first genre's backdrop fills the
  top and dissolves down, the second's rises from the foot, and the genre
  word sits across the seam, left-aligned and as big as two lines allow.
- **Activity** — month = days, year = months. The month is a field of day
  cells big enough to be the picture, lit in four steps by how heavy each
  day was, THE day glowing; the year is twelve bars (`MonthBars`,
  `monthlyActivity`) with the day count as the headline. No more 365 dots,
  no more empty middle.
- **Hero** is identity, not a summary: one dominant backdrop, one poster,
  the month as a poster title, the type chip, three numbers, three names.
  The year version is the year itself across the whole card over a
  full-bleed still.
- **Personality (year)** is a stamp — squared, outlined, the year in the
  corner — over a column of evidence; **biggest day (year)** sets the date
  as the headline over a twelve-month strip with the month lit, and says
  *Apparently this was a normal Tuesday.*
- **Opening** is one world: a dominant backdrop, one straight poster, one
  still leaning in from the edge. No rotations, no scrapbook.
- `fitSize()` now also caps by total length across the lines, so *THE
  HAUNTING OF HILL HOUSE* lands at its size instead of being shrunk after
  the fact; `Media` takes `focus="top"` because faces live in the top half of
  nearly every backdrop.
- **"The Binger" is "The Marathoner"** in all six languages — Binger is
  another tracker's name, and the type id `binger` is unchanged.
- **Personality (month)** lost the yellow plate on the second device look
  and became a portrait: the type name enormous in white over a dim still
  from the month, the evidence in yellow under it — the same scene language
  as scale and obsession. The year keeps the stamp.
- Every headline's line-height is at least 1.02em: iOS clips the top of a
  glyph whose line box is shorter than its em, which is what cut `91` and
  `DRAMA` on the phone.
- Dev builds take `wrapped?month=…&demo=one|two|long|noart|noposter|huge|low|feb`
  to bend real data into the shapes the cards must survive.

**AND FILMS COUNT AS ARTWORK.** A card with no picture falls back to the
yellow light, which is correct and is what an August on the owner's own phone
came back as. The reason was not a missing picture but a missing SOURCE:
`topShows` is built from EPISODES, so a month spent at the cinema has none at
all, and every card was asking only that list. `d.posters` already carried the
films' posters, deduped alongside the shows'; the deck's pool is now shows
first — a show has a backdrop, and a wide slot wants one — then films as what
is left rather than as nothing. A month whose shows have no CACHED backdrop
lands in the same place: a backdrop arrives with the show page's metadata, a
poster with the library row.

**THE SHARE IS THE CARD ALONE.** `cardRef` wraps exactly the 9:16 canvas —
no segment bar, no buttons — so the PNG that leaves the phone is social-ready
without cropping. `?slide=n` opens on a card, which is how the capture rig
verified all eight on the real June library from the simulator.

Copy for all eight in six languages, under `plus.wrapped.cards`. The old
twelve-slide ids are gone; `wrappedSlides` now decides which of the eight a
period earned, with the same rule as before — no card is ever shown at zero.

---

## 1.6.1 — released 2 Sep 2026, both stores

### The films TV Time never gave you back — and the backups that were deleting them

**A LIST ARRIVES WITH HOLES IN IT AND NOTHING SAYS SO.** `lists-prod-lists.csv`
stores a list item as `map[type:movie uuid:d42b395b-…]` and nothing else — no
title, no year, no poster. The importer can name one only if the same uuid
happens to reappear in `tracking-prod-records.csv`, which does carry
`movie_name`. So a film is nameable **if and only if you watched, rated or
commented on it** — and a list is mostly things you have NOT watched. That is
the whole shape of it: the entries that make a list a list are exactly the ones
that cannot be resolved.

Measured on a real export rather than guessed. One list, `avenger`, 22 films:
**8 resolvable, 14 not.** The 14 are the MCU running order — The Incredible
Hulk, The Avengers, Iron Man 3, Thor: The Dark World, The Winter Soldier, both
Guardians, Age of Ultron, Ant-Man, Civil War, Black Panther, Ant-Man and the
Wasp, Infinity War, Endgame. Films anybody would recognise, and the app could
not name one of them. What the owner saw was eight films in an order that made
no sense, because every film that explains the order was missing.

**IT IS NOT AN IMPORTER BUG, and that had to be established before building
anything.** Another developer's importer read the same file with completely
different code and resolved the same 8. The information is not in the export.
TV Time kept those titles server-side and did not put them in the ZIP.

### THE EXPORTER WAS DELETING THEM, and that is the more serious half

`exporter.ts` wrote a custom list from `items` only. The unnamed films were not
in `items` — they are held separately as raw uuids — so **every backup and
every "export my library" dropped them**, and `totalCount` was recomputed from
the survivors, so the result looked correct. Restore from that backup and the
list is permanently shorter, with nothing to indicate anything was lost.

Measured on the author's own phone: a 22-film list stored as
`items=8, totalCount=8, unresolved=0`. Two round trips through our own export
and a 22-film watch order is 8 for ever. That is data loss in the one file
whose entire job is to be a safe copy, and it predates this feature entirely.
The unnamed films are now written out in TV Time's own
`map[type:movie uuid:…]` shape, so they survive a round trip and can still be
named afterwards.

### Where the names come from

**A CATALOGUE THE SERVER ALREADY HOLDS.** `movie_uuids` carries 13,355
`uuid → title` rows with TMDB and TheTVDB ids where they are known. The phone
asks `POST /v1/movie-names/resolve` in batches of 200, and a failed batch does
not abandon the rest.

**WHAT LEAVES THE PHONE IS THE SAFE HALF.** The request carries the uuids of
films the owner **listed and never watched** — unauthenticated, no token, no
profile id, and the same answer comes back for everybody who asks about the
same film. It cannot describe what anyone watched, which is the thing this
server refuses to hold, and that is what lets it run for somebody who declined
the community: no account is involved and nothing in it is about them.

The alternative was downloading the whole catalogue and matching on-device —
no question ever sent, but 474 KB gzipped per phone for a screen most people
open once. The uuids of unwatched films were the cheaper thing to give up.

**THE IDS TRAVEL WITH THE TITLE.** A name alone makes every screen SEARCH for
the film: the detail screen draws its first guess, then corrects itself when a
better match lands, which reads as the app malfunctioning. An id settles it
before anything is drawn. They are sparse across the catalogue (9% TMDB, 2%
TheTVDB) but dense where it matters — 13 of the 14 films in the real list
carried one.

Two consequences of that, both found on a device:

- the list tapped through on `item.tvdbId ? show : movie`, which was correct
  while only shows carried an id. A restored film carries a TheTVDB **movie**
  id, and the same number is a different title in the two databases — so
  tapping Guardians of the Galaxy would have opened an unrelated series. It
  routes on `kind` now;
- `fillMissingListNames` repairs SHOWS, because a list stores a series as a
  TheTVDB id. Films had no name to search on and so had no equivalent, and a
  restored film drew as a grey card with two letters on it. `fillMissingList
  Posters` fetches by id where there is one and falls back to the same
  two-database title search the rest of the library uses.

### Reaching the people who already have the app

**THEIR LISTS DO NOT MERELY LACK NAMES, THEY LACK THE UUIDS.** The older
importer dropped an unresolvable entry outright, so there is nothing to ask the
server about and the banner correctly offers nothing. Without this step the
whole feature works perfectly for new imports and is invisible to every
existing user — the failure mode that is hardest to notice.

`rebuildImportedListsFromZip` reads **one 50 KB csv** back out of the preserved
export. The obvious alternative was a `REIMPORT_REV` bump, and it was wrong: it
re-runs the entire import behind a blocking overlay, which on a real library is
a long wait imposed on everybody to recover a single file.

Three things it gets right that the first attempt did not, each found on a real
phone rather than in the simulator:

- **the export is usually not in `Documents`.** On a phone with iCloud backup it
  lives in the iCloud container as `TV Time Original.zip`. A version that read
  only the local path returned 0 on exactly the devices that most needed it,
  silently, looking like "nothing to recover";
- **which uuid is missing cannot be answered, so it does not try.** A stored
  item carries no uuid to match against, and the obvious guess — take the last
  n to make up the shortfall — is wrong in the ordinary case: on the real list
  the nameable films sat at positions 1–4, 6, 16, 17 and 19, scattered rather
  than clustered. It hands back ALL of them and lets the naming step drop the
  duplicates;
- **the done-marker is versioned, not a boolean.** The first version stamped
  itself finished after finding nothing, and every later fix then skipped,
  because a plain flag cannot tell "I finished the job" from "I gave up before
  I could do it".

It runs from the Profile screen's focus effect rather than the launch chain.
That chain is one long `await` sequence behind `runAfterInteractions`, and
anything throwing earlier in it skips everything after with no error anywhere —
which is exactly what happened, through two builds, while it looked like the
code was not deployed. Put where the result is used, it either works or is
visibly broken.

### What the user sees

**A NEW IMPORT REPAIRS ITSELF ON THE WAY IN**, before Lists is ever opened, and
the artwork is fetched while the progress screen is still up — a list that
opens full of grey cards reads as broken however correct it is.

**EVERYBODY ELSE GETS A STRIP ON THE PROFILE**, in the shape the other notices
use: *"14 films in your lists have no name."* It is the only banner in that
stack that is **not dismissible**, because unlike the invitations around it, it
describes something already wrong that one tap repairs — a fix nobody can find
again is worse than a bar somebody sees twice. It removes itself by being used.

It says what it ADDED, not what it named. The recovery hands back every uuid in
the list, so the ones that resolve to films already present are answered but
not added — counting those made it claim "Restored 22 films" over a list that
gained 14, which is a number a user can check.

"Nothing found" is a real answer and does not read as a failure: the catalogue
does not have every film, and the strip stays so it can be tried again.

### The counter, because a public endpoint is otherwise invisible

`counters` holds `list_repair_calls` and `list_repair_films`, and the dashboard
shows both beside the catalogue size. **Films is the number that matters** — a
call that resolves nothing still counts as a call, so calls alone would read as
success. Two numbers and no row per request: no ip, no user agent, no profile
id. This table cannot answer WHO or WHICH films, because no such column exists;
a public endpoint that logged per-request would have become a record of who is
repairing what.

The app's own event carries the same two counts and no identifiers. Note that
`analytics.ts` is gated on community consent, so people who never joined are
absent from it — and they are a large share of who this helps. The app-side
number is a floor, not a total; the server counter is the honest one.


### The popcorn game moves to the repair screen, and gains a snake

**Where it goes is the whole idea.** Startup repair is the one place in this app
where somebody waits with nothing to do: a big library re-importing can hold
that progress overlay for minutes, and right now the only thing to look at is a
number going up. That is the Chrome dinosaur situation exactly — a wait nobody
chose, on a screen that otherwise just asks you to watch it. Popcorn belongs to
a TV app the way a cactus belongs to a browser with no connection.

Not a menu item, not a settings easter egg. A game nobody stumbles into is a
game nobody plays, and it becomes code that is maintained for ever for the few
who find it. If it is not on the waiting screen it should not be built.

**Test the frame rate FIRST, not last.** The repair overlay runs while
`migrations.ts` is working through the library, and that work is on the JS
thread — the same thread a naively built game would animate on. A game that
stutters exactly when it is meant to distract you is worse than the progress bar
it replaced. So the first commit is a spike: can it hold a steady frame while a
real re-import runs? Reanimated on the UI thread, or a canvas driven off the JS
loop, are the two answers worth trying. If neither holds up, the feature is a
progress bar and that is a fine thing to be.

**Held back twice, then built.** It was cut from 1.5.0, which was already
carrying shared lists, Plus, widgets, links, translation and three importers,
and again from 1.6.0, which took the light theme, Memories, Plex and the handle
guard.

**IT WAS ALREADY BUILT, and that is the thing to notice.** The popcorn catcher
has shipped since 1.1.7 — on the import screen, with a Settings replay page and
a best score in `meta`. What blocked it from the repair screen was never the
game; it was `setInterval` and a React state update per tick, on the one thread
`migrations.ts` holds. Written from scratch it would have been a SECOND popcorn
game, which is how a codebase ends up with two of everything.

So the engine moved and the game did not. Same 45-second round, same bucket,
same speed-up per point, same one-in-nine clock worth five seconds, same saved
best. People have a number in there and it must not quietly become a different
game — there is a test asserting a kernel falls at the same rate at 60Hz and at
120Hz, because the old loop counted ticks and this one counts milliseconds.

**THE FRAME LOOP RUNS ON THE UI THREAD**, which is the whole point. The rules
live in `games.ts` as pure `'worklet'` functions — no timers, no components, no
drawing — so `useFrameCallback` ticks them while the repair blocks JS. Positions
come from `useAnimatedStyle` over a FIXED POOL of views moved rather than
created; a kernel per kernel would put React renders back on the busy thread,
and even the 🍿/⏰ swap is two mounted glyphs with one transparent rather than a
text change. The bucket follows the finger from the gesture worklet, so it keeps
tracking while JS is frozen. Only the score, the whole seconds and game-over
cross the boundary.

**AND A SNAKE, which is the genuinely new one**, reachable from the shuffle
button on both screens. It cycles rather than opening a picker: two games do not
justify a menu, and a menu on a waiting screen is one more thing to read.

Two rules worth writing down. **The walls wrap** — a game that ends because
somebody glanced away is a punishment on a screen they are already stuck on. And
the snake is `colors.brand`, never `colors.yellow`: that token becomes INK in
the light theme, and a board of black squares is a redaction rather than a game.
The same trap that made every progress bar black in 1.6.0.

The 17 tests are not ceremony. This runs inside the animation loop of an app
that is mid-repair, so a crash there is not a caught exception in a screen — it
is a frozen phone with an unfinished library on it.

---

## 1.6.0 — released: Play 31 Aug, App Store 1 Sep 2026

### A light theme, because somebody who pays for this asked for one

**IT CAME FROM A COMPLAINT, not a roadmap.** A subscriber said the dark
interface was "kind of difficult" for them. An app whose whole pitch is that
your library belongs to you should not be one you have to squint at, so this
is free and always will be — it is legibility, not decoration, and that is why
it sits in Settings rather than behind Plus with the accent and OLED black.

**ONE CONTROL, THREE ANSWERS.** Settings → App → Theme: Light, Dark, or Device.
There used to be a row here that said "Dark mode / Light theme arrives later"
and did nothing when tapped, and for one build the light theme shipped as a
SECOND switch further up — two controls for one setting, and the state they
could disagree in was the bug. There is one now.

**Device required a native change**, and it is worth writing down because it
looked like a JS bug for a long time. `UIUserInterfaceStyle = Dark` was pinned
in `Info.plist`, which makes `Appearance.getColorScheme()` answer with the pin
rather than with the phone — so "follow my device" could never work no matter
what the JavaScript did. The pin is gone. Native chrome — keyboards, alerts,
share sheets — now follows the app's own theme through a runtime override set
AFTER the system value is read, because doing it the other way round has the app
ask itself what the phone is set to and believe its own answer.

**THE SURFACE STACK RUNS THE OTHER WAY ON PAPER.** On black, a card rises above
the page. On white, a white card on a white page is nothing at all — the
provider tiles on the episode screen simply disappeared. So each surface now
SINKS below the page instead: `bg` #FFFFFF, `panel` #FAFAFA, `card` #EFEFF2,
`raise` #E5E5EA. Two cards that were painted with the page colour on purpose —
black on black, read by their shadow and their thumbnail — sink only in light,
so dark is byte-identical.

**THE ACCENT BECOMES INK, AND THAT IS THE WHOLE TRICK.** `colors.yellow` is
black in the light theme, which turns every filled CONTROL into black-on-white
and covers 244 call sites in one line. It is also the source of every bug in
this release, because a control is not the only thing that gets filled:

- a PROGRESS BAR is a surface reporting a status, and ink made every show still
  being watched a black stripe. `progressColorOf` paints the bar on every poster
  in the app, so one function was wrong everywhere at once;
- a full-width NOTICE BAR is a surface too, and a black stripe across the top of
  a white page reads as an error rather than a notice;
- a POLL ANSWER records what somebody thought and does not do anything, so the
  emotions and the interests now wear the brand like the rating stars beside
  them always did — with `onBrand` for the label, because an accent pulled out
  of artwork can be pale and white on pale is the failure that pairing exists to
  prevent.

**AND TEXT ON A PICTURE IS NOT TEXT ON A PAGE.** Show titles, film titles, the
episode code, the back arrow, the ••• menu, the match percentage, the badge on a
similar-show poster — all were painted with the page's ink while sitting on
artwork, which on paper is black on a photograph. They take `onArt`, which is
white in both themes because over an unknown image only one colour is ever safe.
This class of bug appeared three times in three screens before it was swept for
deliberately.

**The launch splash follows the phone** — white on a light device, black on a
dark one. Done in the iOS asset catalogue directly rather than in `app.json`,
because prebuild is not safe in this project; `app.json` carries the same change
so the Android build EAS regenerates matches.

### Memories, and "On this day"

**A memory is a fact about today, not an inbox item.** One line at the top of
the profile — "seven years ago today you watched six episodes of Game of
Thrones" — drawn as one of the full-bleed strips this screen already uses for
iCloud, backup and Discord, because that is what it is: something to glance at
and put away. It went through a padded card and a notification row first; both
were shapes this screen does not otherwise use.

Tapping it opens what it names — an episode memory opens the EPISODE, not the
show — and puts it away until tomorrow. What is stored is the DATE it was
dismissed, never a flag: tomorrow is a different memory and has to arrive on its
own, and the stamp is the phone's own day rather than UTC's, which would roll it
over hours early for anyone west of Greenwich.

**Memories** (••• → Memories) is the page behind it. It leads with **ON THIS
DAY** in the strip's own words, then everything else as a dated archive — and
that split is the difference between this and an activity log. A flat list of
dates is a log. What makes a memory a memory is the coincidence of the date.

It is in the ••• menu and not under Stats on purpose: Stats is the library
MEASURED, and it is the screen whose sections a profile publishes. A memory is
built from watch history, which never leaves the phone.

The evening notification now carries `data: { kind: 'memory' }` and lands on
Memories. Without it the notification carried nothing, so the router saw no
kind and returned — the app opened on whatever tab it opened on, which is
indistinguishable from routing being broken.

### Plex, and why not Trakt

**Trakt was built first and works.** Every item it returns carries a TheTVDB id,
so matching is a lookup and never a title guess — a fuzzy match that ticks the
wrong episode corrupts the one thing this app exists to protect. Then Trakt made
registering an OAuth application a VIP feature: `401 invalid_client`, and a paid
gate in front of something this app gives away.

**Plex has no gate.** A client generates its own identifier and asks for a PIN —
no registration, no approval, no fee, verified against the live API before any
of it shipped. And it keeps the property that made Trakt safe: library items
carry GUIDs like `tvdb://121361`. `tvdbIdFromGuids` accepts `tvdb://` and
nothing else, so a show Plex matched to TMDB instead has no id, is absent from
the map, and its episodes are dropped before the decision layer sees them.
`tmdb://1399` returning null has its own test, because 1399 is Game of Thrones
on TMDB and something else entirely on TheTVDB.

Every refusal — season 0, untracked shows, already-watched, duplicates within a
batch — lives in `externalWatchesToApply`, shared with the Trakt path and
renamed because it never knew which source it was deciding about. A scrobbler's
failures are silent and cumulative: a duplicate tick looks like nothing on
screen while every total, streak and chart drifts.

Syncs once per launch, costing nothing at all for anyone who has not connected
it, and stops at the first row older than its watermark. Trakt's modules stay in
the tree; only its screen is gone.

### The startup repair could greet you for ever

`originalZipBytes()` answered `null` — "not available right now, retry later" —
for a device with no preserved export AND no iCloud. That condition never
changes, so the revision was never stamped and **"Updating episode data…" ran on
every single launch**, for every user with iCloud Drive switched off. Three
attempts and it settles, with the budget scoped to one `REPAIR_REV` so a later
bump gets fresh tries rather than inheriting a spent one.

### Your TV Time name: one export, one profile

Claiming a handle has always been first come, first served. `claimImportedHandle`
reads the username out of somebody's GDPR export and asks for it; if it is free
they get it, and **nothing checked that the person claiming `@amanda` was the
Amanda who wrote nine years of comments under it.** The export carries a
`tvtime_user_id`, the server has had a column for it since the first migration,
and no route compared the two.

The claim now sends that id, and `POST /v1/me/handle` refuses one already held
by another live profile. It is recorded write-once and only after the handle is
actually won — `reconcile.ts` writes the same column the same way, so whichever
lands first wins and the other is a no-op.

**WHAT THIS DOES NOT DO, said plainly because it is easy to oversell.** An id
proves you hold an export, not that you are the person in it: somebody who
imports a friend's export passes this as easily as its owner. Handles claimed
before this shipped have no id recorded and are grandfathered, unverifiable
either way. Somebody whose TV Time account is already gone has nothing to prove
anything with.

What it does fix is the cheap version of the attack — one export used over and
over to take name after name. A squatter now needs a distinct real export per
name, which is the difference between a script and a project. That mattered
little at 75 accounts; it matters the day this is where TV Time people are
moving, because the names worth squatting are exactly the recognisable ones and
the person who loses their own name has no way to appeal.

The honest description of the outcome is "your old name is claimed automatically
if it is still free" — not "your identity is protected", and the marketing copy
should say the first one.

A deleted profile's id is ignored on purpose: somebody who deleted their account
and signed up again is the same person with the same export, and holding their
own id against them would lock them out of their own name for ever.

### Fixes

- **The interests poll never saved anything.** Reported from the outside, with a
  screen recording. It wrote React state and nothing else, so an answer lasted
  exactly as long as the screen did — on shows and on films. Nothing looked
  broken, which is why it went unnoticed: a tap that means nothing looks the
  same as a tap that means something. Stored per title now, with the trap under
  test: a cleared answer is `''` and `Number('')` is `0`, which is a real option.
- **The artwork picker was pulling a quarter of a megabyte to show forty
  pictures.** `extended?short=false` returns every artwork a series has — 746 for
  Game of Thrones, 544 for Adventure Time, 247–325 KB. The dedicated endpoint
  filters server-side: 44–53 KB. The poster picker calls it twice, so it was
  fetching ~600 KB for one screen.
- **The GIF picker could not see all your shows.** It was borrowing
  `artworkChoices()`, which requires a stored poster and caps at 300 — correct
  for choosing ARTWORK and wrong for choosing a search term. A show was hidden
  from it for having no poster, which has nothing to do with whether GIPHY can
  find a GIF of it.
- The Edit pill on the profile was the only piece of cover chrome ignoring the
  profile theme, with a black ring around white text.

---

## 1.5.1 — never shipped, split into 1.6.0 and 1.6.1

### Your TV Time name, and whether anybody else can take it

**WHAT HAPPENS TODAY, and it is weaker than it sounds.** `claimImportedHandle`
reads the username out of somebody's GDPR export and asks the server for it the
moment their account exists. If it is free they get it, and their old name
follows them across. If it is taken — by anyone, for any reason — the claim
fails and they are sent to `/handle` to choose something else.

So the rule is **first come, first served**. Nothing checks that the person
claiming `@amanda` is the Amanda who wrote nine years of comments under it. The
export contains a `tvtime_user_id`, the server has a column for it, and no
route compares the two.

That has not mattered yet at 75 accounts. It matters the day OpenTV is the
place TV Time people are moving to, because the names worth squatting are
exactly the ones people would recognise — and the person who loses their own
name has no way to appeal it. There is no support flow for "that was mine".

**THE FIX IS SMALL AND THE POLICY IS NOT.** Technically: record
`tvtime_user_id` on the profile at claim time and refuse a handle whose
`tvtime_user_id` is already held by a different id. The questions underneath it
are harder and want answering before any code:

- somebody who imports a friend's export, or a scraped one, would pass this
  check as easily as the real owner — it proves you hold an export, not that
  you are the person in it;
- names claimed BEFORE this ships have no id recorded, so they are grandfathered
  and unverifiable either way;
- and a person whose TV Time account is gone has nothing to prove anything with.

Worth doing, worth not overselling. The honest description of the outcome is
"your old name is claimed automatically if it is still free", not "your identity
is protected" — and the marketing copy should say the first one.

## 1.5.0 — planned

**Read this section against the code before acting on it.** Four of its bug
entries were already fixed when it was next opened — the join screen, the watch
region, the nameless profile and the watch-date editor — and two of those were
fixed by mechanisms other than the ones proposed here. A plan written before a
release describes the app that existed when it was written. Verify, then fix.

The release that can take money, and therefore the one the store paperwork
gates rather than the code: the Paid Applications agreement, the Play payments
profile and the RevenueCat products all live outside this repository and nothing
here starts without them.

### Shared lists — written, on the `shared-lists` branch, not merged
A list two people build together. Both add to it, both tick things off, and
every row says who suggested it — which is the part that matters, because a bag
of titles nobody is attached to is a bookmark folder and "Sara added this" is
why somebody opens the app on a Tuesday.

**The paywall is on the door handle, not the door.** Past the first list,
starting one needs Plus; JOINING never does, at any tier, for ever. That is the
whole design rather than a kindness: a list whose invitees must pay to accept is
a list of one person, and the member who paid has bought an empty room. One
subscription pulls three people into the app and they meet the feature by using
it.

It is also **the first table this server owns** — every other one mirrors a
phone. Two people write to one list, so neither copy can be authoritative
without silently eating the other's edits. That stays inside the rule rather
than breaking it: the rule is about a user's own library, and a list two friends
build together was never one person's private history.

### ~~Where to watch~~ — SHIPPED, see 1.4.0. Region comes from the phone's locale
(`watchRegion()` in `show-meta-fetch.ts`), with a stale stamp forcing the refetch.
Left below for the reasoning, which is still the reasoning.

### Where to watch — reported from Discord, twice by the same person
Three findings from one message, and the reporter was right about all three even
where the diagnosis was off.

**The settings button beside "Where to watch" does nothing.** A bare `Ionicons`
with no `Pressable` and no handler — the same shape as the `+` in People also
watched that the same person reported this morning. Two of these in one file
tree means the rest should be looked for deliberately rather than waited for: a
sweep for icons that look like controls and are not.

**The streaming list is not stale, it is American.** The region is hardcoded:

```
providers: d['watch/providers']?.results?.US?.flatrate
```

So everybody, everywhere, is told their show is on fuboTV and Peacock. The fix
is a watch region taken from the phone's own locale, with the dead settings
button finally opening the picker that changes it. (The suggestion to switch to
JustWatch would change nothing — TMDB's provider data *is* JustWatch, licensed.
What is missing is the country.)

**And only `flatrate` is read**, so a film you can rent, buy, or watch free with
adverts reads as "not available to stream" — a different and much more
discouraging sentence than the truth.

Two smaller things from the same message, both nearly free because the data is
already here: **provider logos instead of a text list** (the logos are already
stored, and the "where did you watch" tiles already draw them), and **a trailer
thumbnail** that opens the official video — TMDB's `/videos` marks trailers
`official: true`, so filtering on it gives exactly the safety asked for, the
studio's own channel rather than a reupload wrapped in adverts.

Changing region needs a refetch, since providers are cached inside each show's
metadata. `showMetaIsStale` gains a region stamp — the same mechanism that
healed `personId` on the day the actor page shipped.

### Live translation of comments
A comment written in Arabic gets a Translate row for a French reader, and taps
into French. In-app, on demand, per comment.

**On Cloudflare Workers AI**, which is the whole reason this is two days rather
than a project: the comment is already sitting on this server, so translating it
here sends nothing anywhere new — which would not be true of Google Translate or
DeepL, where every comment would leave for a third party to bill us for. Cached
in D1 by (comment, language), so each one is translated once per language ever
and the running cost stays near zero.

Six languages shipped and no way to read across them is the gap somebody was
always going to point at.

### A web page for a profile
`theopentv.com/@handle` — the published shelves, lists and stats that are
**already on this server**, rendered as a page. No sync needed and no new data:
that shelf was published for exactly this kind of reading.

Built for the funnel rather than for a feature table: sharing a profile with
somebody who does not have the app currently shows them nothing, which is a
strange thing for the one screen designed to be shared.

### A real web app — after sync, and only after
The browser has no SQLite on somebody's phone to read, so a web client that
shows YOUR library cannot exist before sync does. The order is forced.

And when it comes, it decrypts **in the browser**, with the user's own key —
the way Proton and Standard Notes do it. Anything else would mean the server
reading what it has spent this entire project not reading, and a web app is not
worth that.

Plus-only, which costs nothing on the comparison table: locked features score
the same as open ones there.

**A note on ordering.** Building this against sync that has never run in anger
is how a bad sync design becomes permanent — the web client is a second consumer
that freezes the format. If 1.5.0 gets heavy, this is the piece to move.

### Comments and likes on lists — an idea, not a commitment
A list is currently something you look at. With a thread on it, it becomes
somewhere you go back to — which is the gap the server data says matters most:
**38 accounts, 9,877 comments, and zero likes and zero follows ever recorded.**
Both paths were checked end to end and both work. Nothing in the app puts two
people in the same place, and a list with replies on it is the cheapest place
that could ever happen.

Free, at every tier. The rule the whole tier is built on is **charge for
creating, never for participating** — joining a shared list is free forever for
the same reason, and commenting on an episode is already free, so charging for
the identical action on a list would price the same tap differently depending on
which screen it happened on. The paid line on lists stays where it is and is
about REACH, not participation: how many lists get published, how many shared
lists get started, list covers.

**Most of it already exists.** `comments` is keyed by `(target_source,
target_key)` and `comment-thread.tsx` takes a `ThreadTarget`, so adding `'list'`
as a source with the list id as the key inherits replies, comment likes, spoiler
hiding, reporting, blocking, editing, moderation and the admin dashboard for
nothing.

The one real cost is a migration: `target_source` carries
`CHECK (target_source IN ('tvdb','tmdb','title'))` and SQLite cannot alter a
CHECK, so the table has to be rebuilt — create, copy, drop, rename. Routine at
this size, and the only part worth being careful with.

A like on the LIST itself is separate and equally small: one table and a count,
the same shape as `comments.like_count`.

### "On this day" — the one that gives a reason to open the app
A tracker is opened to mark an episode and then has no reason to be opened
again until the next one. It reacts; it is never a habit.

So: a memory from the same date in the user's own history.

> A year ago today you finished Dark. Last episode, 2am.
> Four years ago you watched 7 episodes in one day. It was a Friday.
> On this day two years ago you wrote: "I can't believe what just happened"

**Nobody else can build this.** Trakt and Letterboxd do not have anybody's TV
Time past. This app holds 33,133 ratings and 9,877 comments with their ORIGINAL
dates, imported from a service that no longer exists. It is the one thing the
import pipeline bought that no competitor can copy.

**It works on day one with no second person**, which is what every social idea
on this page fails at — 38 accounts and zero follows means anything needing a
friend converts nobody. This needs only the user's own archive.

**Local, and therefore for everybody.** Same machinery as `notifications.ts`,
computed on the device from its own SQLite. No server, no account, nothing
leaves the phone — so the people who declined the community entirely, who are
most users, get it too.

Free, and never Plus. It shows a person their own past, on their own phone,
and charging for that breaks the rule the whole app stands on. It is also built
to LEAVE the app, exactly like Wrapped: the card is what somebody screenshots.
Plus paints it in the profile theme and everyone else gets OpenTV yellow —
the precedent Wrapped already set, so no new decision is needed.

**Four rules that decide whether this is loved or muted in a week:**

1. **The notification carries the memory, it does not promise one.** "A year
   ago today you finished Dark" is worth reading even untapped. "You have a
   memory, open the app" is not.
2. **Not every day.** Most days hold nothing. A daily notification is six weak
   ones for every good one, and the six are what get it turned off. Fire only
   on a real event — a finale, a day with five or more episodes, a comment, a
   round-numbered anniversary. In practice that is roughly fortnightly, and
   every one of them earns its place.
3. **Evening, not morning.** People decide what to watch at nine at night.
4. **Its own switch**, separate from episode alerts. Wanting to know an episode
   aired and wanting to be reminded of three years ago are different people.

### "I have 45 minutes", and a Today screen — the same screen, not three
Both were considered as features and both are really the same question as the
memory card: *what do I do right now?*

- **"I have 45 minutes"** — pick the time available, get what actually fits.
  A 22-minute episode, two of them, a short film. Runtimes are already stored.
- **Today** — what aired across followed shows, and what was missed.

**None of these gets a new screen or a new tab.** The app already has the place
that answers "what now": the Watch Next tab is the first thing anybody opens.
Today is what that tab should already be, the time picker is a control on it,
and the memory is a card on it.

This is worth stating as a rule, because the app is at the size where it starts
to sprawl: **a new idea either replaces something, or it lives inside a surface
that already exists.** Three ideas that arrive as three tabs is how a tracker
becomes a menu. The same three inside the screen people already open is how it
becomes a habit.

### Import from Trakt, Simkl and Letterboxd — the only idea here that fixes distribution
Everything else on this page makes the app better for people who already have
it. This is the only one that goes and gets more of them.

The TV Time importer reaches people whose app **died**. A Trakt or Simkl or
Letterboxd importer reaches people whose app is **alive and annoying them** —
and there are millions of those, they exist right now, and they ask about
alternatives every week in their own subreddits. The bottleneck is not features,
it is 613 store visitors in a month.

**The expensive half is already built.** `importer.ts` is a parser, a merge-safe
writer and a self-repair pass, and none of that cares where the rows came from.
What a second source needs is a mapper into the same shape. Trakt's API app is
already registered with a device-code flow, parked since July.

**It is also a release with a headline**, which almost nothing else here is:
"move over from Trakt in one tap." That is a sentence that can be posted in
r/trakt, r/Simkl and r/letterboxd — three large communities this app has never
reached, where a link to an importer is help rather than an advert.

Letterboxd is the odd one out and the easiest: it exports plain CSV, no OAuth,
no API key, no rate limit. Films only, but it is an afternoon.

Order by cost, not by size of audience: **Letterboxd (CSV) → Simkl (JSON export)
→ Trakt (OAuth device code)**.

### ~~A profile can be born nameless and stay that way~~ — MOSTLY FIXED, by a
different mechanism than the one proposed below: `retryHandleClaim()` runs from
`_layout.tsx` on EVERY launch for EVERY provider, so a `user_p_…` account is sent
back to the handle screen until it picks one. What is still true: `claimImportedHandle`
reads only the TV Time import name, and `community-auth.ts` never touches the
provider's. Somebody who signed in with Google and never imported has nothing to
claim, so they meet that screen every launch, for ever. THAT is the ten-line fix.

### A profile can still be born nameless, and go on being used
Two of the first forty accounts are called `user_p_79fbc76e` and
`user_p_2fdcddb4`. One of them has **3,242 ratings, 13 comments and an uploaded
GIF** — an active user whose public profile is a hex string.

Every profile is born with a placeholder by design: `pure.ts` refuses to invent
a pretty name server-side, because the user picks it and a taken one must be
refused. The app then repairs it on the way in — `claimImportedHandle()` takes
the TV Time username out of the import and claims it, and for thirty-eight of
forty that worked silently.

**Why it fails, and it is usually not "the name was taken."** The username is
read from `routing-prod-users.csv`, which exists only in the **official GDPR
export**. The third-party browser-extension export — `tvtime-series.csv`,
`tvtime-episodes.csv`, `tvtime-movies.csv` — has no such file, so there is
nothing to claim and the screen is the only route left. There are three ways to
land on a placeholder and the interesting one is invisible from the dashboard:
no username in the import, the name already taken, or any network error at all
(the `catch` swallows every case identically).

**But the actual hole is that the screen can be walked away from.** The server
already answers this question — `needsHandle()` exists for exactly this — and
the app consults it **only on the email path**. Apple and Google sign-in never
check it again after joining, so killing the app on the handle screen and
reopening leaves somebody free to comment, rate and publish a profile for ever
under a hex string.

Two fixes, and the second is the one that matters:

- **Fall back to the provider's display name.** Apple and Google both hand over
  a full name, and `suggestedHandle()` already turns "Mahmood Bashar" into
  `mahmood_bashar`. That reduces the case to people who declined name sharing.
- **Make the handle a precondition of anything social**, checked in one shared
  place rather than on one sign-in path. A single call, on the route that
  already knows the answer.

Until it ships those two can still repair themselves: `community-prompt.ts`
pushes them back to the handle screen. Nobody is stranded — they just look like
a bug to everyone who sees them.

### ~~The join screen can push its own buttons off the bottom~~ — FIXED. `join.tsx`
line 145 carries `style={{ flex: 1 }}`.

### The join screen can push its own buttons off the bottom of the phone
Reported on Reddit, and worth reading in the reporter's words because they
described the mechanism without knowing it:

> "I didn't see continue with Apple or Google, I didn't see those buttons.
> Maybe I overlooked it because the app kept jumping — it was hard getting to
> sign up at the bottom but it kept going back to the top. I got frustrated."

Both halves of that are one bug. The provider buttons live in a `View` **below**
the `ScrollView`, not inside it, and the ScrollView carries only a
`contentContainerStyle` — **no `style={{ flex: 1 }}` of its own.** A ScrollView
without it takes the full height of its content, so on any phone where the
content runs long — a longer translation, large accessibility text, the
"last signed in" card being present — it expands and pushes the entire action
row past the bottom edge. The buttons are rendered, reachable by nothing.

And the snapping back is the second half: `contentContainerStyle` is
`{ flexGrow: 1, justifyContent: 'center' }`, which re-centres the content the
moment it overflows, so a scroll gesture returns to where it started.

One line fixes both:

```jsx
<ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
```

**This is the only door into the community**, which makes it the most expensive
screen in the app to get wrong. One person was annoyed enough to write it down.
Nobody knows how many hit the same wall, decided the app was broken, and said
nothing — and the answer to "why does nobody join" might partly be this.

Worth a sweep afterwards for the same shape: any `ScrollView` with a sibling
pinned below it and no `flex: 1` on the scroller.

### ~~Editing when you watched something~~ — SHIPPED 16 Aug (`6bca586`). A month
calendar on the mark-as sheet, `setEpisodeWatchDate` / `setMovieWatchDate` in `db.ts`.
`markWatched` still writes now, deliberately: you mark, then correct.

### Editing when you watched something
`markWatched(showId, season, episode)` takes no date. It writes "now", always,
and there is no screen anywhere that changes it afterwards.

Which is a hole in the one promise this app is built on. "It remembers the day
you watched it" is the line on the store listing, in the launch posts, and in
the import that rescued nine years of somebody's dates to the day. Then someone
watches three episodes on Friday, opens the app on Sunday, and the app writes
Sunday — quietly making the archive it just rescued less accurate than the
export it came from.

Every serious tracker has this, and it is regularly the top request on their
forums. Simkl called editing watch dates one of its most requested features.

**Small:** an optional date on `markWatched`, and a date picker on the
`mark-as` sheet that already exists and currently offers only "Rewatched".

### The emotion calendar — the largest thing on this server that nothing reads
There are **57,287 emotion votes** in `episode_emotions` and **36,377 ratings**.
People recorded how something *felt* more often than they recorded how good it
was — and ratings appear on every screen while emotions appear on none.

The app already asks "how did this episode make you feel?" and stores the answer
against twelve values: shocked, frustrated, sad, reflective, touched, amused,
scared, bored, understood, thrilled, confused, tense.

**The calendar is that question read backwards.** Join `watches` (when) to
`episode_emotions` (what it felt like) — two tables nobody has ever put together
— and a year becomes a grid of days, each carrying the feeling of what was
watched on it. Tap a day, get the episodes and the feelings.

The app answers *"how did this episode make me feel?"*. This answers one nobody
has asked: **"what was my year like?"** — and "February was all sad" means
something to the person it belongs to, computed from marks they made years ago
inside an app that has since died.

**No competitor can build this**, and not because it is hard. They do not have
the data. TV Time collected it and took it down with them; this app imported it.

The form is already proven — the same grid as the history field drawn across the
three launch posts, coloured by feeling rather than by density.

**FREE TO SEE, PLUS TO SEARCH.** The calendar and its shareable card are free,
for the same reason Wrapped is free: it is built to LEAVE the app, and charging
for that is charging for your own advertising. What Plus adds is the line
already drawn on filtering — **filtering the library by emotion.** "Everything
that ever made me cry" is new capability and belongs beside the advanced filter
axes. Looking at your own feelings is not.

### Profile widgets — the profile stops being a template
Today a profile is one of three presets: `classic`, `cards`, `poster`. Every
profile in the app is one of three pictures, and that is the quiet reason
nobody visits a second one.

**38 accounts, 9,890 comments, and zero follows ever recorded.** Part of that is
that there is nothing to discover on somebody's page — you have already seen it
on your own.

So: **the owner builds their own page out of blocks**, and reorders them.

    NOW WATCHING          the three things in flight
    TOP FIVE              chosen, not computed
    THE EMOTION CALENDAR  a year of how it felt
    A WRAPPED CARD        pinned, any month or year
    ON THIS DAY           today's memory
    STREAK                days in a row
    RECENT COMMENTS       the last few things written
    A LINE OF TEXT        a status, a favourite quote

**This is the right thing to charge for, for once, and not because it costs
money to run.** Expression is what people actually pay for on a profile —
Letterboxd Patron, Discord, Linktree, and MySpace before all of them. A person
who has arranged their own page has made something, and people pay to keep the
thing they made.

**Most of the tier is private — this is not.** Deep Stats, the advanced filter
axes, the heatmap and the timeline are all seen only by the person who bought
them. A profile is the one surface other people look at, so the subscriber does
the arranging and every visitor enjoys the result — and almost every visitor is
on the free tier.

Published lists, favourites, the badge and the themes are visible to visitors
too, so this is not the first of its kind. It is the strongest: those let a
visitor see MORE of somebody's things, this lets them see something the person
actually made.

**The constraint to design inside:** `components/profile-template.tsx` owns the
entire profile body and both the Profile tab and public profiles render through
it, precisely so they cannot drift. Widgets are a change to the template, never
a second renderer. Get that wrong and there are two profiles to keep in step for
ever.

The stored layout goes in `theme_layout`, which already exists and already
carries the three presets — so the free tier keeps them and Plus turns that
column into an ordered list.

### Three bug reports, one bug: nothing agrees on what "in my library" means
Two people on Discord, five symptoms, and the same cause under all of them —
**the app answers "is this in my library?" in several places, by several
different rules.**

| screen | how it decides |
|---|---|
| `search.tsx`, shows | by **name string** |
| `search.tsx`, movies | by tmdbId + name + year |
| `show/[id].tsx` | by **tvdbId** |

**Search "romance", tap + on the first result, the LAST one ticks.**
~~`movies.name` is the PRIMARY KEY, so six films called *Romance* are one row.~~
**That was the wrong diagnosis, and the fix needed no schema change at all.**

Adding already handles collisions: `addMovieToWatchlist` asks
`movieIdentityMatches` whether the row it found is the same film, and takes a
year suffix through `disambiguatedMovieName` when it is not — the same repair
that recovered five films silently lost from a real 546-film export.

The bug was in the matcher's last line, which read `return true` when neither
side carried a year. **One function was answering two questions with opposite
right answers.** Adding asks "is this the film I already hold?" and should err
toward YES, because a false no duplicates something already there. A tick asks
"is this exact result the film I hold?" and must err toward NO — and it did not,
so every yearless *Romance* claimed to be the one in the library and tapping the
first appeared to tick the last.

It takes a `strict` flag now: display demands positive evidence, adding stays
forgiving. Four tests pin both directions.

**Shows already being tracked offer "ADD SHOW".** Reported for Reacher, One
Piece, Bleach and Re:Zero. Search decides membership with
`showNames.has(r.name.toLowerCase())` — a string compare — and every one of
those is a title the search source spells differently from the stored one.
Anime is the worst case, and three of the four reported are anime.
**The result already carries `tvdbId` and it is simply not used.** One line.

**The "+ Add show" inside a title and the "+" outside it disagree**, and on a
film, marking it watched without adding removes the inner one while leaving the
outer one. Two controls, two checks, one truth.

**Two more arrived from the same two people, and one is the same bug again.** A
show six seasons deep still offered "Add show" in search — Reacher, One Piece,
Bleach and Re:Zero, every one a title the search source spells differently from
the stored one, which is what a name comparison cannot survive.

**"Partner" (2007) could not be found at all**, and this one is NOT the same
bug: the year went to the catalogue as part of the TITLE, so it looked for a
film called "Partner 2007", found nothing like it, and returned whatever else
shared a word. `splitYearQuery` lifts a trailing year out and uses it to RANK
rather than to filter — somebody misremembering a year by one should still see
the film, and a search that silently drops the right answer is worse than one
that ranks it second.

**Still open: One Piece shows no "+20" badge, and the cause is not the badge.**
`episodesLeft` returns nothing when `airedTotalOf` holds no aired total,
deliberately, so a caught-up show never displays a phantom remainder. For One
Piece that number is missing, so the badge is correctly suppressed for an
incorrect reason. The fix belongs where the aired total comes from.

**Also still open: the inner "+ Add show" and the outer "+" disagreeing.** The
outer one is fixed by the identity change below; the pair has never been tested
together, and a film marked watched without being added still leaves the two
saying different things.

**This is not three fixes.** It is one function that answers the question, called
from everywhere, keyed on identity and never on a display name. Exactly the shape
of the three publish-fingerprint bugs of 7 Aug: not three bugs that resembled
each other, one missing abstraction that produced three.

Worth a sweep afterwards for anywhere else comparing a title string to decide
what something IS.

### Where to find us — links the server owns, at the end of the release
Discord, Reddit, Instagram, TikTok and X, in Settings. The point is not the
rows, it is that **a link baked into a shipped build is a link that cannot be
fixed** — and a Discord invite expires after seven days by default, which would
be dead in every copy already on a phone.

So: `key`, `label`, `url`, `sort`, `enabled` in a `links` table, `GET /v1/links`
edge-cached with a long TTL. It is the same for everybody, which makes it the
one thing a shared cache is genuinely right about, unlike aggregates.

**Defaults ship in the app; the server may only override them.** That is forced
by the rule the community rests on — somebody who declined it never contacts the
server at all — so the list is refreshed only when the app is ALREADY talking to
the server, on a joined user's launch sync. A decliner keeps the bundled list
and reaches nothing. Releases are frequent and this changes rarely, so they lose
almost nothing.

Keyed, not positional, so an icon can be chosen per platform and a deleted row
disappears rather than shifting the rest. `https://` only: a URL the server
hands to `Linking.openURL` is a redirect that must stay safe if the table is
ever wrong.

Not onboarding and never a notification. A prompt to join a chat server on first
launch contradicts the thing the app just promised, and a push about it would
make every other notification read as marketing.

### Also planned
- **Sync** — a Plus feature, and NOT end-to-end encrypted. Decided 19 Aug 2026,
  against the recommendation on this page, and the reasoning is worth keeping
  because the trade was made with open eyes.

  E2E needs a recovery code, and a recovery code nobody saves is not security —
  it is an elegant way to lose somebody's data. The owner's words: "I literally
  don't save it at all." Weighed against that, the cost of plaintext is that the
  server can read a synced library.

  **Which is survivable ONLY because the door is double.** Sync needs Plus, and
  then needs turning on. Somebody who does neither — nearly everybody — is
  exactly where they were: the phone holds the history and the server has no
  table for it. So the general claim stays true for the general case, and there
  is no blanket caveat in the marketing about a feature almost nobody has.

  **The disclosure lives at the moment of switching it on**, and must be plain:
  "a copy of your library is stored on OpenTV's server", never "secure cloud
  sync". Same principle as the support bundle, where the banner IS the
  disclosure and ships with the upload. Honesty there is what makes silence
  before it legitimate.

  It also buys the WEB, which is the other half of what is being paid for: a
  browser cannot read a phone's SQLite, so a web client shows your own library
  only if a server has it.

  Still not a 1.5.0 item. The hard part is no longer key recovery — that is
  gone with the encryption — but conflict resolution remains: two devices
  editing the same library offline is its own release.
- ~~**A deleted account never signs the phone out**~~ — **already fixed, and
  this entry was stale.** It is caught in two places now: `refreshSession()`
  runs first on launch and signs out on `not_found`, and `(tabs)/profile.tsx`
  catches the same code — but only for the owner's OWN handle, because a 404 for
  somebody else means they blocked you, you blocked them, or they are gone, and
  none of that says anything about your session.
- ~~**The comments screen freezes** at 800+ comments: `ScrollView` with `.map()`,
  no virtualisation.~~ **Fixed, and the diagnosis was wrong.** `CommentsList`
  had been virtualised for a while. The freeze came from filtering and mapping
  the whole archive on every render BEFORE the list saw it — ~25,000 iterations
  plus 8,534 allocations and 8,534 file lookups on the heaviest account, for
  state changes that could not alter the result. A `FlatList` governs what gets
  DRAWN; it cannot help with work done before it is handed anything.

---

## 1.4.2 — opening a profile crashed

**Every public profile crashed the moment it finished loading**, on both
platforms, in the build that went out yesterday.

`profile/[handle].tsx` reads the owner's published widget arrangement through a
`useMemo`, and that memo sat **below** the screen's early returns. A profile
starts in `loading`, which returns before reaching it, then flips to `ready`,
which runs it. One extra hook on the second render, every time, so React threw
`Rendered more hooks than during the previous render` on literally every profile
anybody opened.

The memo now sits above the returns and reads `state` rather than `p`, because
`p` does not exist until the screen knows it is ready.

**Why nothing caught it.** Rules of hooks is a lint rule and it was firing, but
this repo has a standing baseline of 48 lint errors, and one more error in a
list of 48 is invisible. The rule is the useful part of that lint run and it was
buried in noise it was never meant to share a list with.

**And the shape of it is worth keeping.** Every early return in a component is a
line above which all hooks must live, and this file has two of them 30 lines
apart. Anything added to the bottom of a screen like this one is added below
that line by default.

---

## 1.4.1 — a backup Android actually has

### Google Drive backup — real parity with iCloud
iOS has had silent automatic iCloud backup since 1.1.x. Android has had an
export button and a banner asking people to press it, which is not a backup —
it is a chore, and the person who most needs one is the least likely to repeat
it. **Android was the platform that loses your decade**, and it is where most
OpenTV users are.

Same ZIP, same restore path, same trigger and the same skip logic as iCloud:
both clouds share `librarySignature()` and the content hash, so an unchanged
library is never built twice and the two copies cannot disagree about whether
there was anything to send. The only difference is where the file lands.

Three decisions worth keeping:

- **Signing in for backup is not joining the community.** The Drive permission
  is asked for on its own with `addScopes`, at the moment somebody turns backup
  on. If it rode on the community sign-in, "keep my library safe" would mean
  "publish a profile".
- **`drive.file` and nothing wider** — files this app created, nothing else in
  the user's Drive. And the backup stays VISIBLE rather than in `drive.appdata`,
  because a backup you cannot open is one you cannot trust. iCloud's copy sits
  in Files; this one sits in Drive the same way.
- **Not Android Auto Backup**, which caps at 25 MB *without telling anyone*. A
  1,105-watch library is already 20 MB, so the casual user is quietly protected
  and the person with ten years of history quietly is not — exactly backwards
  for the audience this app exists for.

Turning it off leaves the files alone.

### It could not sign in, for three reasons in a row
Each one presented as an unregistered signing certificate, which is where the
afternoon went. All three are the sort that hide behind a truthful-looking
error:

- **`signInSilently()` resolves with an object either way.** v13+ returns
  `{type:'success'}` or `{type:'noSavedCredentialFound'}` — both truthy — so
  `if (!current) await signIn()` never fired, nobody was ever signed in, and
  `addScopes()` failed against an account that did not exist. `accessToken()`
  had the identical bug, which would have stopped the *background* backup
  silently and for ever. `community-auth.ts` already documents this trap for
  `signIn()`'s cancellation response: it is the shape of this SDK, not an
  accident in one file.
- **`configure()` was only ever called from the community path.** Drive
  deliberately does not go through it, so on a phone that had never joined, the
  SDK was never configured — and an unconfigured SDK does not say so, it fails
  as `DEVELOPER_ERROR`. The feature was broken for precisely the user it was
  written for.
- **And the error said "check your connection" whatever had happened**, because
  `connectDrive()` returned a bare boolean behind an empty `catch`. Every retry
  confirmed the wrong diagnosis. It now returns a reason and prints the raw code
  under the generic message. Cancelling says nothing at all — backing out of the
  account sheet is an answer, not an error.

### The nudge knows about it
The "back up your library" banner no longer fires once Drive is connected: a
phone backing itself up nightly does not need to be told to keep a copy safe,
and a banner that is wrong is a banner people learn to dismiss. Its dialog now
leads with turning Drive on, with the manual export second, and deep-links to
Settings → Data rather than leaving somebody to hunt for it.

### Profile widgets — the whole feature, shipped inert
Fourteen widgets over data the phone already had, arranged the way a home screen
is arranged: hold anything, drag it where you want, minus to take it off, plus
to add. None of it fetches anything; they are queries over an archive that
existed — the oldest date in the import, the hour of the evening somebody
actually watches at, the character votes that have sat in SQLite since the first
import and appeared nowhere.

**Nobody will see it in 1.4.1.** The only entry point is a long press and that
asks `requirePlus('profile_widgets')`, which does nothing while
`PLUS_AVAILABLE` is false. Shipping it dormant is the point: the risky code
lands now, with a release's worth of time to find what it breaks, and 1.5.0
becomes a one-line flip rather than a launch.

**The default profile is unchanged**, deliberately and after getting it wrong
once. Every widget here is opt-in; a reset returns the page people arrived from
TV Time already knowing. Nobody who never opens the arranging mode sees a
different profile than they did yesterday.

**The gate is on building, never on seeing.** A visitor who is not Plus still
gets the profile its owner made — a thing to show off is worthless if only the
people who already pay can see it.

**The server half is in place too** (backend migration 0022): one `widgets`
column holding the arrangement as opaque JSON. It carries VALUES and not only
places, because this server has no watch-history table by design and cannot work
out "12 days in a row" for a visitor. Which makes what is absent from that
column the privacy decision: the widgets marked `private` — the hour somebody
watches at, their first ever episode, their watchlist — never leave the phone,
and a test exists whose only job is to fail if that changes.

Four classes of bug cost most of the time building it, and all four were the
same shape — something ABOVE the thing that looked broken:

- a transparent modal draws over whatever is pushed on top of it (three screens)
- `flex: 1` beats an explicit height when the parent is content-sized
- a `Pressable` claims the touch on START while a ScrollView only asks on MOVE,
  so any Pressable ancestor silently kills a pager
- a component that asks the WINDOW how wide it is, having been told, is right on
  the page it was written for and wrong in every card since



---

## 1.4.0 — Wrapped, filters, and private accounts

Named 1.4.0 rather than 1.3.2 because it is not a patch: three features, none
of which existed. Everything in the 1.3.2 list below shipped as part of it.

**Plus ships DARK.** Deep Stats, the profile themes and layouts, the activity
heatmap, the watch timeline, the advanced filter axes, list covers and the
supporter badge are all in this build behind `PLUS_AVAILABLE = false` — the code is here, the entry
points are not. They wait for the release that can actually take money: the
Paid Applications agreement, the store products and the RevenueCat keys all
live outside this repository.

Hidden rather than unlocked, deliberately. Shipping them free and charging
later takes something away from people who already had it, which is the most
reliable way there is to make users angry — Trakt did exactly that and it is
still the first thing anybody says about them.

### Wrapped — free, monthly and yearly
A tap-through recap of any month or any year, as 9:16 cards built for the
place they end up: Instagram Stories and TikTok crop anything else. Every
slide is its own shareable card, because the one somebody wants to post is
rarely the poster wall — "mostly comedy this month" starts more arguments.

Free on purpose, and it is the only Plus-era screen that is. Wrapped is the
one feature built to LEAVE the app: every card carries the app's name to
somebody who does not have it, and most of those people lost TV Time and are
still looking. Charging for it is charging for your own advertising. Plus
paints the cards in the owner's profile theme; everybody else gets OpenTV
yellow, which is what makes a hundred shared cards read as one brand.

A quiet month is the main case, not the edge: below three things watched it
says so kindly and offers another period, rather than printing a wall of
zeroes at somebody for using the app less.

The profile offers last month's recap from the 1st, and keeps offering until
it is answered — a prompt that lives for one day is missed by everyone who
does not open the app that day, and July is just as finished on the 4th.

### Advanced filtering
Stackable axes — progress, genre, network, decade, length, watched-in-year and
your own rating — OR within an axis, AND across them. The counts beside each
chip are FACETED: "Comedy 9" is what remains after your other choices, with
that axis excluded from its own count, so picking a second genre widens the
result instead of collapsing every number to zero.

**Sort and progress stay free; the seven new axes are Plus.** The line is
drawn where nothing is taken away — sorting and filtering by progress shipped
free long before this release and are untouched, so no control anybody already
had moves behind a price. Genre, network, decade, length, watched-in-year,
rating and saved presets are new capability, and that is what the tier is for.

The chips and their counts stay visible to non-supporters when Plus exists:
somebody has to see "Comedy 9" to want it, and a hidden feature sells nothing.
Only narrowing asks.

It also fixes a bug nobody reported: filters reset every time you left the
screen, so anyone who filters the same way daily re-did it daily.

### Reconnecting your TV Time friends — the screen that was promised
A pinned Reddit post said, four weeks before accounts existed, that old
friendships would reconnect once they did. Accounts arrived on 11 Aug; the
matching had been running the whole time — ids from the user's own export,
matched server-side, notifications written both ways — and there was nowhere to
look at it. It surfaced during the seed flow, which most people see once.

Now: **Find people → Reconnect**, and the `friend_found` notification opens it
rather than the actor's profile. Friends already here, each with a Follow chip;
friends who have not joined, each with an invite.

The empty state is the design case rather than the edge, because almost
everyone lands in it for now: *"You're early. Your friends list is checked
against every new account, so they'll appear here on their own the moment they
arrive — there's nothing to come back and check."*

Two things the build turned up. `maybeReconcileFriends` can never find a friend
who joins LATER on its own: its fingerprint is of your own library, so only a
re-import or the server's notification surfaces a late arrival — which is why
the pull-to-refresh here is the unconditional call. And the banner counts
matches rather than storing a flag, because dismissing at two would otherwise
silence the third and every one after it: the same shape as the three
publish-fingerprint bugs of 7 Aug.

### Wrapped, rewritten
The numbers were right and the sentences around them read like a report. The
rule applied throughout: the figure stays exactly as computed, the line stops
being an achievement. "412 hours watched / in front of the screen" became "412
hours / spent inside somebody else's story"; "Your biggest day / 17 things
watched" became "One day stands out / 17 things in one day. It happens."
Nothing says biggest, longest or most as praise, and no card implies that
watching more would have been better.

The quiet-period card got the most attention, because it is the one most people
will see: a slow month has to read as normal rather than as a consolation prize.

Arabic was rewritten rather than translated, and doing it found two strings in
Gulf dialect sitting in a file that is otherwise formal — now consistent. French
moved to `tu`, matching where the rest of that file already sat and suiting a
card addressed to one person.

### What an hour on a real phone found
Everything below was written, tested and green before any of it had run on
hardware. An hour of tapping produced eight bugs, two of which would have
shipped.

**The tick in "People also watched" was answering a file that is always empty.**
It read `seed.shows` — the bundled seed, which public builds ship with nothing
in it — so for every real user it never lit for a show they track, never cleared
when they removed one, and reflected only what had been added during that visit,
in memory. It reads the database now. Taking a show back out asks first when
there is history to lose, and names the number: removing a show deletes its
watches, its ratings and its votes with it, and one small badge cannot tell
"undo the tap I made ten seconds ago" from "throw away six years".

**The theme survived the subscription.** Turning the entitlement off left the
profile fully painted. That was this project's stated rule — cosmetics are not
stripped off people — and seeing it work proved the rule wrong: one paid month
bought the look for ever. The theme is nulled on the way out now, on the server
as well as in the app, and the chosen colour is *kept*, so resubscribing
restores the profile instead of asking somebody to pick it all again as a
penalty for having lapsed.

**And the theme was invisible anyway.** Ten per cent of a colour mixed into
black is not a colour: held up beside an unthemed profile you could not tell
which was which. The show's own artwork sits behind the whole page now, blurred,
the page ramps from strong at the top to black by the posters, and a second
colour is taken from the artwork — because one hue used for every accent reads
as a filter, and two in different roles is the difference between a tint and an
identity.

Also: the actor page built all 121 of Bob Odenkirk's credits before painting the
first one; the Wrapped card sat too low and had no edge against a black screen;
Appearance was unreachable because its door was hidden behind the same flag that
hides the features; a private profile said so nowhere on the profile itself; the
reconnection screen was five taps deep behind an unlabelled icon; and the share
card — the one image in this app built to be posted somewhere else — spent a
fifth of its line printing "0mo".

### Two dead taps on a show page, reported with a screenshot and an arrow
Both from one Discord message, and both real.

**"People also watched" did nothing, anywhere.** The cards resolved their
TheTVDB id through `tvdbIdForTmdb`, which reads a reverse index built from the
shows in your library — so it could only answer for a show you already track, in
the one section whose entire purpose is showing shows you do not. It returned
undefined for nearly every card and the handler's `tvdb && ` swallowed the press
in silence. The same line appeared in three places on that screen.

The `+` was worse: not a broken button but a `View` drawn over the poster, with
no handler ever attached. It looked like a control and was reported as one,
which is exactly right — if it draws as a button it has to behave like one.

Now `showTvdbIdForTmdb` asks the library map first, because it costs nothing and
is right when it answers, and TMDB's `/external_ids` second. The poster opens the
show; the `+` adds it and turns into a tick. A title TheTVDB genuinely does not
carry says so, rather than absorbing a second tap.

**The Cast row was not tappable and had nowhere to go.** No actor screen
existed, and the stored cast carried no person id to build one from — a name, a
character and two photographs, nothing to follow.

So `personId` now rides along from TheTVDB's character records, and there is an
actor page: photograph, years, birthplace, biography, and every series and film
they are credited in, newest first, each series opening in the app. The
biography is picked in the reader's own language before falling back to English,
because the app ships in six and TheTVDB returns all of them.

Cast cached before this has no id, and those cards stay flat rather than
responding to a tap by doing nothing — the exact bug being fixed. One forced
refetch per show fills them in, the same mechanism `charPhoto` used.

### The app is open source, and one thing had to go first
MPL-2.0, the licence Firefox for iOS ships under: modify a file and those
changes stay open, build something larger around it and the new files are yours.
The GPL was the other candidate and was rejected for a specific reason rather
than a vague one — it conflicts with the App Store terms, which is fine while
every line is ours and becomes a problem the day somebody else contributes one.

The server stays closed. It holds other people's accounts, and "openness looks
good" is not a reason to publish the thing standing between somebody's handle
and a stranger.

**The support-bundle upload is gone, from the app, the server and the git
history.** The developer could flag an account and the phone would then upload
its preserved TV Time import — the whole library — behind a banner that informed
rather than asked. It was carefully built, and it was still the one path by
which somebody's history could leave their phone without them pressing anything.
An app whose promise is that the library stays on the device should not have
that path, least of all in a repository anybody can read, and no consent screen
fixes it: the fix is not asking better, it is not being able to.

The R2 prefix it wrote to was checked before deleting the code, and held **zero
objects**. The capability existed and was never once used, which is the cheapest
possible moment to lose it.

### Private accounts, and choosing what shows
`is_private` shipped in 1.3.0 as a switch that reached nothing — it moved, it
looked like a setting, and it wrote to no server and no storage. Anyone who
turned it on believed they were private and was fully public. That is the
worst way a privacy control can fail, and it is now real: follow requests,
accept and deny, and pending requests that never count as followers.

Eight switches decide what a visitor sees — stats, activity, lists, favourites,
shows, films, comments. The server OMITS the data rather than flagging it;
hidden enforced only in the app is a lie to anyone reading the API. Free, and
never Plus: paywalling privacy is indefensible.

## 1.3.2 — folded into 1.4.0

What 1.3.0 and 1.3.1 leave standing. Most of it was found the same way as
everything in 1.3.1 — by a user hitting it and saying so — and three of these
were promised out loud to somebody who is waiting.

### Nobody can see anybody else's comment photos
120 pictures from 4 people are in R2 right now, uploaded, indexed in
`comment_images`, and unreachable. `backend/src/routes/images.ts` has one
endpoint and it is a `POST`; there is no route that reads an image back out, so
[comment-thread.tsx:228](src/components/comment-thread.tsx#L228) falls through to
`null` for everyone but the picture's own owner, whose copy is on their disk from
import. That was deliberate — serving other people's photographs means owning
what is in them — and 1.3.0 said so out loud. It is also why the rescue only half
worked: the files survived TV Time's CDN dying and then nobody could look at them.

At this size the blocker is a decision, not an algorithm. 120 images from four
named people is one sitting:

- `GET /v1/comments/image/:id`, serving `scan_status = 'clean'` only, 404 otherwise
- the key carried in the comments feed so the app knows there is one to fetch
- a way to mark the backlog — a screen in the admin dashboard, or one statement
  once the bucket has been looked through

An automated scan is the right answer at ten thousand images and overkill at
120. What is not optional is that somebody has looked before anything is served;
`clean` must mean a person said so.

### The app says "Something went wrong" for any error it has not met before
Email sign-up was closed on 11 Aug (`EMAIL_SIGNUP: "off"`) so that no more
accounts could be created while the handle bug was in review. The server answers
that honestly — 503 `unavailable`, "Email sign-up is temporarily unavailable. Use
Apple or Google." 1.3.0 shipped before that code existed, so it matched none of
its known cases and fell through to the generic alert. The person who hit it got
*"Could not sign in / Something went wrong. Try again."* and reasonably read it
as a broken app.

*Fixed.* The bug was not the missing case, it was the fallback: any code added
to the server after a build ships is invisible to that build, for ever. The
server already sends a human sentence in `error.message` and the app threw it
away — deliberately, because `message` is English and the app has six
languages. So the sentence is carried as `serverMessage`, set only when the
envelope really contained one and never a slice of an edge error page, and
`communityErrorText` reaches for it only when the code maps to the generic
string. A known code's translation always wins; the English appears only where
the alternative was a shrug.

Email sign-up itself reopened on 13 Aug, the day 1.3.1 went live — `EMAIL_SIGNUP`
back to `"on"`, deployed. The fallback is the part still outstanding.

### There was no way to sign up that anybody could find
*Fixed.* "How do you sign up? It only has sign in" — asked on Reddit, and fair.
The email screen hard-defaulted to sign-in mode for everyone, so a phone that
had never had an account opened a page titled **Sign in** with the only route to
registering as a link at the very bottom. The reasoning in the comment above it
— an address we remember is one that has an account — is right, and only applies
when there *is* a remembered address. Now: remembered address → sign in, nothing
remembered → Create account. Someone who turns out to have an account already
gets told so by `account_exists`, which already worked.

### Seasons draw on top of each other on a show with many of them
*Fixed.* Reported with a SmackDown screenshot and answered with "I'm fixing it",
so this one was owed to somebody. The cause was one prop: `layout={CurvedTransition}`
on each season. A layout transition animates a view from where it was to where
it now belongs, and opening a season inserts up to 120 episode rows — so every
season below it is handed a new position and, for the length of that animation,
drawn at the old one, on top of the episodes that just appeared. Three seasons
settle before the eye catches it. Twenty-eight do not, and a mid-flight
re-measure can leave them there. The rows are plain views now; the expanding
block keeps its fade, which animates opacity in place and moves nothing.

### Nobody could follow anybody from a list
*Fixed.* Seventeen accounts, 8,719 comments, 16,407 ratings — and **zero
follows**. Not apathy: following required opening somebody's profile and coming
back, from every screen that could name a person. The reconnection list was the
worst case, because it exists to say "your friends are here" and then offered
nothing to do about it.

`POST /v1/me/friends/reconcile` already selected `id` and dropped it from the
reply, so the app had a handle it could not follow. It is returned now, and both
lists that name people — the matched-friends list and the Users tab of search —
carry a Follow chip. Optimistic, rolls back if the server refuses, and does not
fetch per-row follow state: a second follow is a no-op server-side, so the worst
case is a chip that says Follow for somebody already followed. That is cheaper
than one request per row to be right about a rare case.

### Old TV Time friends still have nowhere of their own to reconnect
The matching runs, the matches are stored, and they surface in two places: the
seed screen during joining, and merged into the follow list afterwards. What is
missing is a screen of their own — somewhere to go later and see who has arrived
since. `maybeReconcileFriends` only re-runs when the friend list itself changes,
which is right for the server and means a friend who joins next year is found
quietly, by their notification rather than by looking. The Follow chip above
makes the list act; a home for it is still owed.

### A sweep for "is it in my library?" used as "do I have data for it?"
Five instances of one bug turned up in a single evening, all in the show and
episode screens: every screen was written when the only titles on it were the
user's own, so the library row was a safe proxy for having any data at all. The
community broke that proxy — most titles a person now sees belong to somebody
else — and the two questions have to be asked separately: the library row for
*your* watch state, the catalogue for *what the thing is*. 1.3.1 fixed the five
that were found by screenshot. The rest should be found deliberately, starting
where they're most likely: the movie screen reached from a film comment, the
season list on a show you don't track, and anything on a public profile that
draws a poster — public-profile list collages already fall back to name cards,
because the server's list rows carry no poster at all.

### Private profiles
Announced as absent in 1.3.0, and worth doing with follow requests rather than
alone — a private profile without them is just a hidden one. The risk it leaves
standing is somebody publishing shelves believing they're private.

### A deleted account never signs the phone out
Moderation can delete a profile server-side and the device is never told. The
sign-out only fires from the `write()` wrappers, every read swallows its error
(see the empty catch in `(tabs)/profile.tsx`), and a deleted profile answers
`not_found` — which is not `unauthenticated`, so it never reads as `needsSignIn`.
The device shows itself signed in for ever. The comment in `community-session.ts`
claiming the mismatch "resolves itself" is wrong, and should go with the fix.

### Also standing, smaller
- Lists can't be reordered — asked for on Discord, twice; TV Time had it
- Public profile Stats row has no `›` though it navigates
- `agg:title:1917|` cache keys written before the year settles
- A deliberate Arabic pass over the community screens — they were translated,
  never read end to end by someone reading Arabic

## 1.3.1 — the community's first day

Everything here was found by using 1.3.0 on the day it shipped.

### Nobody who signed up with an email could get a username
`POST /v1/me/handle` refuses an unverified session, and the claim ran the
instant the account was made — before the address was confirmed. The 403 was
caught, `false` returned, and the user kept `user_p_…` for ever: the claim only
ran at sign-in, and 1.3.0 removed the ability to sign out. Since search matches
handles, those people were unfindable by the people looking for them. Retried
now after confirmation and on every launch, which repairs accounts made before
the fix without asking anything of their owners.

### A handle had to resemble the name it came from
The slug rule kept `[a-z0-9_]` and turned everything else into an underscore —
right for spaces, wrong for whole writing systems. "محمود" reduced to nothing;
"محمود123" reduced to "123", a valid handle claimed silently on somebody's
behalf. A suggestion now needs at least one latin letter, and anything else goes
to the handle screen where the person chooses. The rule for a handle somebody
types themselves is unchanged.

### The name people chose never left their phone
`Profile → Edit` wrote to local meta and stopped. The server had accepted
`display_name` since the beginning and nothing sent it, so every public profile
showed a bare `@handle` whatever its owner had called themselves. Sent now on
edit, when the TV Time name is claimed, and as a catch-up on launch. Search
reads it too — a handle is a slug, so typing the name you know found nobody.

### Signing in with an email skipped everything that runs once per sign-in
Apple and Google reach `afterJoin()` from the join screen; the email path
reached nothing. The notification permission ask and the display-name catch-up
silently never ran for anybody who used an address.

## 1.3.0 — in development

The community layer (sign-in, profiles, comments, ratings, follows, publishing),
**OpenTV Plus**, and personalisation asked for on Reddit.

### OpenTV Plus ($2.99/mo or $19.99/yr) — launch batch

Per the decided plan in `../opentv-plus-features.md` (the whole app stays free;
Plus funds the server):

- Deep Stats & Personality dashboard (Taste DNA, binge report, rating
  personality, watch clock)
- You vs The Crowd — your ratings vs TMDB averages, shareable Contrarian Score
- Custom app icons + themes (accent colours, OLED black)
- Unlimited custom lists + cover art (free tier caps at ~3)
- Supporter badge & flair on profile and share cards

### Personalisation

- **Choose which tab the app opens on.** Settings → App → "Opening tab":
  Profile (default), Shows, Movies or Explore. A Reddit user who mostly tracks
  shows asked to land there instead of Profile.
- **The Shows tab remembers the grid/list choice** across launches instead of
  resetting to list.

---

## 1.2.1 — released 7 Aug 2026, both stores

Five languages, plus a run of bugs found by the owner and a tester using the
app rather than reading the code.

### Languages

English, Arabic, French, Italian, Spanish and Portuguese (Brazil). 777 keys
across six files, with real plural forms — Arabic needs six CLDR categories
and the type generator had to learn them, and French puts 0 in `one` where
English does not. The layout mirrors for Arabic.

French was added late: a user left an App Store review titled "FR Language
please" and had been told publicly it was on the roadmap. Shipping four new
languages while omitting the one that was promised in public would have been
worse than shipping none.

### Fixes found on a device

- **Arabic text rendered in a left-to-right layout.** `initI18n()` resolved the
  language at startup but never applied the direction — only the Settings
  picker did. So anyone whose phone was already in Arabic got Arabic words in
  an English layout, permanently, and had no reason to open the picker that
  would have fixed it. This was the root cause of most of what looked like
  separate RTL bugs.
- **The popcorn game ran backwards in Arabic.** The pan gesture reports a
  physical left-to-right offset while the bucket is positioned with `left:`,
  which RTL mirrors — so the bucket chased the finger the wrong way.
- **Two films sharing a title were treated as one.** Adding "Amado" (2022)
  ticked "Amado" (2011) as well, and the second could never be added at all:
  `movies.name` is a primary key and the insert was silently ignored. Opening
  either one opened whichever was found first. Four places had to agree on
  "is this the same film" and none of them did — the search tick, the add, the
  route resolver and the match banner all asked "do we have a TMDB id?" when
  the question was "do we know which film this is".
- **A film matched via TheTVDB was labelled unidentified.** The match banner
  read "not matched to the movie database" above a screen showing a poster,
  genres, runtime and release date TheTVDB had just supplied.
- **Copy named the catalogue.** Messages still told users about "the movie
  database" — an implementation detail 1.2.0 deliberately stopped surfacing.
- **A tap that resolved no TheTVDB id did nothing, silently.** Six call sites
  across Search, Explore and Discover. New titles reach TMDB before TheTVDB,
  so a just-aired show cannot be tracked yet — the app now says so instead of
  ignoring the tap.
- **Movie detail came only from TMDB.** TheTVDB became the primary catalogue
  in 1.2.0 but this screen was never updated, so a TheTVDB-only film opened
  blank. It now reads runtime, genres, release date and artwork from TheTVDB.
- **Search asked one catalogue or the other, never both.** If TheTVDB returned
  anything at all, TMDB was never queried. Now the fallback runs per kind: if
  TheTVDB returned no series for a query, TMDB is asked for series.

### Known limitations

- **Search relevance, not coverage.** TheTVDB's fuzzy matching can return four
  loosely-related series for a query and none of them the right one. The app
  reads that as "covered" and does not consult TMDB. This is why a specific
  mini-series a tester wanted still does not appear. Fixing it means judging
  relevance rather than presence, which is a design change, not a patch.
- **The reorderable poster grid does not mirror under RTL.** `gridGeometry`
  computes column 0 at physical pixel 0, so the grid reads left-to-right in
  Arabic. Presentation only; it degrades to a usable grid.
- **TheTVDB-only shows still cannot be added.** The library keys shows by
  TheTVDB id. There is nothing to key on until TheTVDB lists the title.

---

## 1.2.1 — original plan: languages

The app is English-only. Every string is written inline in the component that
shows it — there is no translation layer, no locale files, and no RTL handling
anywhere in `src/`. That is the work.

### Scope

- **A translation layer first.** Strings move out of the components into locale
  files behind a lookup. Nothing user-visible changes in this step, and it is
  the majority of the effort — the app has screens dense with copy (import,
  settings, the "why some shows look empty" explainer).
- **Arabic, and therefore RTL.** Arabic is not a translation job with a
  dictionary attached; it flips the entire layout. `I18nManager` mirrors the
  system automatically, but every hand-placed `marginLeft`, every absolutely
  positioned badge, every chevron pointing forward, and the swipe-to-dismiss
  direction all need checking by eye. Budget more time for the mirror pass than
  for the words.
- **Dates and numbers.** `toLocaleDateString('en-US', …)` is hardcoded in at
  least the movie and show screens. Episode counts, runtimes and the stats
  screen all format numbers as English.
- **Store listings.** Each language needs its own listing text and screenshots
  in App Store Connect and Play Console, or the localisation is invisible to
  anyone browsing.

### Open questions

- **Which languages?** Arabic is the obvious first (the author's, and an
  underserved audience), but every added language is a permanent maintenance
  cost — each new feature needs its strings translated before release.
- **Who translates?** Machine translation of a privacy explainer is a real risk:
  the app's whole argument is trust, and stilted or wrong copy undermines it.
- **What about imported data?** Show and film titles come from TheTVDB, which
  has per-language translations (`/series/{id}/translations/{lang}` is already
  used, hardcoded to English in `tvdb.ts`). Switching that to the user's locale
  is a small change with a large effect — and a decision, because a user may
  well prefer the English titles they logged.

Nothing here is started.

---

## 1.2.0 — released (30 July 2026, both stores)

The biggest release since 1.1.8 — bug fixes, a full lists overhaul, TV Time-style
sharing, and TheTVDB replacing TMDB as the database the app runs on.

### Shipped

**Fixes**
- **Anime seasons are right again (critical).** TV Time numbers episodes the way
  TheTVDB does — that is what your export contains — but OpenTV built its episode
  lists from TMDB, which numbers them differently. TMDB files Detective Conan as
  a single 1208-episode season and Jujutsu Kaisen as one season of 59; TheTVDB,
  and your export, has 34 and 3. So anime rendered with collapsed seasons and
  watches landed on the wrong episodes.

  Shows now take their seasons, episode numbers, titles and air dates from
  TheTVDB, matching what TV Time showed you. Checked against a real export:
  388 of 389 watch rows line up exactly.

  This also removes the code that used to shuffle watch rows around to fit
  TMDB's layout — the only thing in the app that could quietly drop an episode
  rating or a character vote. Existing libraries are repaired automatically on
  update, behind a progress screen; nothing to re-import.
- **Everything else comes from TheTVDB too** — names, descriptions, artwork,
  genres and cast. Anime finally gets real characters instead of a list of voice
  actors, because TheTVDB carries character art directly (the old TVmaze and
  AniList workarounds are gone). TMDB is now called only for the three things
  TheTVDB has no equivalent for: streaming providers, similar shows, and the star
  rating. A show TMDB has never heard of now looks complete.
- **A dead key can't break your library.** Every show's data is stored on your
  device, so if the shared TheTVDB key ever stops working, nothing you already
  have changes. New imports fall back to TMDB for display only — clearly labelled
  on the show screen — and never rewrite what's stored.
- **Refresh all metadata** (Settings → Metadata) re-downloads every show's
  episodes, artwork and cast, for when something looks stale or wrong.
- **Unreleased episodes show the wait, not a checkbox.** A future episode used
  to render a mark-watched circle you could tick by accident; it now reads
  "Tomorrow" / "in 5 days" / "in 3 months", like TV Time. Episodes you've
  already watched keep their control whatever the air date says.
- **A film can't be "watched" inside and "not watched" outside.** An import
  could leave two rows for one film — the watched "Dune (2021)" and a bare
  "Dune" from the watchlist — so the grid showed one and opening it showed the
  other. They're folded into a single row now, keeping whichever holds your
  history. Genuine remakes with different years stay separate.
- **Upcoming movies actually works.** The tab was empty by design — it was
  never finished. Films you've added that aren't out yet now live there with a
  countdown, sorted by release date, and stop cluttering the Watch List.
- **Smaller download.** The metadata shipped inside the app dropped from 3.9 MB
  to 0.37 MB, since episode data now always comes from TheTVDB.
- **Episodes you never watched are gone (critical).** TV Time's per-show counter
  is unreliable — it claimed 84 watched episodes of a show whose own records
  listed one, logged seconds after following it in 2021 and dropped from TV
  Time's current data entirely. OpenTV believed the counter and invented the
  other 83. On the reference library that was 136 fabricated episodes across two
  shows. The importer now checks the counter against what the export actually
  lists and refuses to invent, and existing libraries are cleaned up
  automatically on update — episode counts may drop, and that drop is the fix.
- **Movies match far better.** The export gives a film's name and nothing else,
  so "Superman" or "Ghostbusters" matched several real films and OpenTV gave up
  on all of them — roughly a quarter of a library. The date you watched it now
  settles which one it is (you can't watch a film before it exists), taking a
  measured sample from 73% matched to 100%. Anything decided by inference rather
  than certainty is listed under Settings → **Review matched movies**, so a
  library of unmatched films is a short confirmation list instead of hundreds of
  manual searches.
- **Two films with the same name no longer overwrite each other.** "Ghostbusters"
  (1984) and "Ghostbusters" (2016) are different films; only one survived the
  import. Five were missing from a real 546-film library because of it.
- **Browser-extension exports import properly.** That format states each film's
  database id and year outright — OpenTV was ignoring both and guessing from the
  title instead. Those libraries now match exactly, with nothing to review.
- **"Stop watching" now leaves the Watch List.** Selecting "Stop watching" on a
  show archives and unfollows it, but the Watch List still queued any show with
  watch history, so a stopped show stayed put (reported by a user). The Watch
  List now excludes archived shows — they drop out immediately and live in the
  Stopped filter with their history intact, matching Up Next, the widgets, and
  the Upcoming tab, which already skipped them. Movies were unaffected (no
  archive concept — marking watched or removing already moves them out).
- **Same-named remakes no longer swallow each other (critical).** The duplicate-
  cleaner that runs after every import merged year-suffixed remakes into their
  same-named sibling whenever database identities weren't cached yet — e.g.
  "Avatar: The Last Airbender (2024)" was folded into the 2005 animated show,
  its watches dropped and its row deleted. It now refuses to fold any entry
  with real watch history unless both shows' TMDB identities are known and
  equal, and the importer persists every resolved TMDB id so that evidence
  exists from the very first import. REPAIR_REV 11 silently re-imports every
  user's preserved export on update, restoring anything the old logic ate —
  no user action, no re-upload.
- **TV Time's announced-year placeholders fold away.** An empty "(2021)"-style
  entry (0 watches, no database match) with a watched same-name sibling merges
  into it silently instead of nagging in "Needs attention" forever.
- **Real history can't be skipped by a stale deletion.** A show flagged deleted
  that still has watch rows in the export is revived at import instead of its
  history being silently dropped.
- **Fix match actually fixes.** Matching a show now re-keys it to the current
  TheTVDB id (TV Time exports often carry deprecated ids), creates the library
  row if missing, restores its watches straight from the preserved export, and
  splits candidates into Shows/Movies tabs (defaulting to Shows) so a show
  can't be mismatched to a movie by accident. Search terms strip trailing
  "(YYYY)" so the initial lookup isn't sabotaged.
- **Library search.** Shows and Movies grids have a search box — type to filter
  your own library instead of scrolling.
- **Bring-your-own TheTVDB key (optional).** OpenTV ships a shared key for show/
  movie matching; if it ever stops working, Settings → Metadata lets you add your
  own free TheTVDB key for reliable matching. Ignore it and everything still works
  via TMDB. A dismissible profile nudge appears only if the shared key fails.
- **Imports fail loudly instead of "0".** A ZIP we can't read now shows a real
  error naming the files it contained, rather than a cheerful "Import completed"
  with an empty library. Also automatically unwraps double-zipped exports (.zip containing a .zip) and matches CSV filenames case-insensitively so no valid export is dropped.
- **No more lag after switching apps.** The iCloud auto-backup was rebuilding the
  whole library ZIP on every backgrounding; it now skips instantly when nothing
  changed (exact change-detection via a row-change counter).
- **Favorites & search refresh live.** Removing a favorite, or adding/removing
  from a detail screen, now updates the grid / the ＋/✓ state immediately.
- **Movie watch-time no longer undercounts** (runtime fallback, matching the
  1.1.8 show-side fix). **Rewatches no longer inflate the episode count**
  (counted distinct; time still counts rewatches).
- **The ↻ button on a show** jumps to your next episode to watch (was a silent
  metadata refresh that looked broken).
- **Startup repair no longer freezes the splash** — it runs after first paint
  with a progress overlay.
- **iPad rotates.** The app was locked to portrait everywhere. iPad now supports
  all four orientations while iPhone stays portrait — done with the
  iPad-specific `UISupportedInterfaceOrientations~ipad` key rather than
  unlocking `orientation` globally, which would have put phones into landscape
  too. Eleven screens read the window width at module load and kept portrait
  proportions after a rotation; they now derive their geometry per render from
  the live width. Share cards are deliberately excluded — they are captured as
  an image, so a fixed size is correct, and they are clamped so a tablet no
  longer renders an enormous card.

**Lists** — create, rename, delete; add via a real "Add shows & movies" search or
a show/movie's ⋯ → "Add to list"; remove items; **drag to reorder** (with
drag-to-edge auto-scroll for long lists). All merge-safe, so re-importing never
undoes your edits. Private lists TV Time exported without a name are kept with a
dated placeholder instead of being dropped.

**Notifications** — new-episode reminders now come with season and series
finale alerts (🔥 / 🎬), an "almost done" nudge when you're an episode or two
from finishing a season, a Friday movie-night reminder when your watchlist
isn't empty, and a come-back reminder after a week away — but only if episodes
are actually waiting. Each is separately switchable in Settings, so one you
don't like doesn't cost you the rest. All scheduled on-device; no server.

**Sharing** — TV Time-style share cards (yellow TRACKED/WATCHED card, poster,
S×E, star rating) for shows, episodes and movies, saved as a real image.

**Favorites** — a red heart badge on a favorited show/movie's banner.

**TheTVDB is the metadata source** — TV Time was built on TheTVDB and its export
keys everything on the TheTVDB id, so matching is a direct hit rather than a
fuzzy name guess, and the episode numbering is the same one your history already
uses. Shows, movies and anime all resolve there; Fix-match shows both databases;
titles say honestly how they matched. Uses our own free-tier key (attribution in
About). TMDB remains only for streaming providers, similar shows and star
ratings — everything else, Discover included, now comes from TheTVDB.

**Safety net** — the episode-numbering update keeps a verbatim copy of every
watch, rating, emotion and character vote it touches, taken before it changes
anything. It's never deleted automatically. Settings → "Undo the
episode-numbering update" puts your history back exactly as it was.

**Offline** — every tracked show's full metadata (episode names, air dates,
seasons) is pre-cached locally so the library is browsable without a connection
(staggered 25 shows/launch). You still need internet to add new titles.

**Under the hood** — extracted the tricky logic (version compare, list merge,
movie matching, import diagnostics) into a tested module (12 unit tests).


**Tablet + late fixes** — added after the 1.2.0 branch was cut, shipping in
the same release.

- **An iPad gets a proper layout, not a stretched phone one.** Poster grids
  pick up more columns at a bigger poster size on a wider screen — five or six
  in portrait, eight or nine in landscape — rather than the same three
  posters blown up to fill the width. Poster shelves, season lists and settings
  rows use the whole screen, so a tablet shows more at once instead of the same
  handful with black bars either side. Only prose stops at a readable width —
  a show's description doesn't become one enormous line on a 13" screen, while
  the rows beneath it still span the display. An iPad in Split View, which is
  genuinely phone-width, correctly gets the phone layout rather than a cramped
  tablet one.
- **The comments screen opens on a big library.** Every comment rendered at
  once, images and GIFs included, so a library with thousands of them locked
  up — the same failure as the 1207-episode crash fixed in 1.1.8. The list is
  virtualized now, and reads the table once instead of on every render.
- **Nothing in "Needs attention" is out of reach.** The list stopped at 60 and
  showed the rest as plain text, so on a large import hundreds of entries could
  not be opened or fixed at all. It expands now. Entries with no title — which
  rendered as blank rows with a FIND button that searched for nothing — are
  rejected outright.
- **The app opens on Profile** rather than Movies.
- **Hold a show to manage it.** Long-press any poster in the Shows grid for
  follow, favourite, mark finished and stop watching, without opening the show
  first — the sheet already existed, the gesture didn't.
- **Rewatch counts.** The episode list showed a bare ↻ whether you watched
  something twice or nine times; it now shows the number.

**Checked and found already correct** — no change needed: character voting saves
properly (the report was that the section never appeared, which the move to
TheTVDB fixed by giving 110 of 115 shows real character data), replies are
already marked in the comments list, and the comment-image backfill past the
first 100 is unbounded and resumable.

- **Lists fill a rotated screen.** The reorder grid was the last screen still
  sized at module load, so on a landscape iPad it drew three portrait-width
  columns with empty space beside them. It now reads the live viewport and
  picks its column count from it — three on every phone in portrait, as before,
  and up to nine on a landscape iPad, at the same poster size rather than
  three stretched ones. This was deferred because the slot geometry is read
  inside Reanimated worklets that compute drop targets, and getting it wrong
  drops a tile in the wrong slot and silently reorders a list; the drag maths
  moved to `src/pure.ts` and is now covered by tests, including a round-trip
  over every slot under both a phone and a tablet geometry.
- **A film you added by hand can't be deleted by the next import.** The
  duplicate-cleaner that runs after every import merged rows sharing a title.
  Shows got a guard for this in 1.2.0 — a Discover-added show with no watches
  yet was being folded away — but movies never did, so a film added from search
  could vanish the same way. Films holding history (watched, rated, favourited)
  or added in-app now fold only on proven identity, tracked by a new
  `movies.userAdded` column.
- **"Erase everything" now erases everything.** The pre-TheTVDB snapshot — a
  verbatim copy of every watch, rating, emotion and character vote, kept so the
  1.2.0 numbering migration could be undone — lived in its own table, which the
  erase walked straight past. A user who asked for a clean start kept their
  entire old history on disk.
- **A fix-match no longer costs a show its episode ids.** Re-keying a show to
  its current TheTVDB id deleted the `tvdbRowIds` map behind it — the TheTVDB
  episode id for every watch row, which only an import can produce and which the
  export round-trip writes back. Those ids now move with the watches.
- **An import that finished in the background tells you what it found.** An
  import cut short resumes on the next launch, but with no screen in front of it
  its summary was discarded — including the "Needs attention" list, so shows
  that failed to match were never reported. Settings now offers that summary
  until it has been read.
- **Your screen reader can read your library.** A poster is artwork with no
  text, so every tile came back to VoiceOver as an unlabelled element — the
  whole grid was unnavigable. Tiles now read out the title and how far through
  you are, spoken as a percentage, with "not started" and "finished" for the
  two ends.
- **Popcorn challenges.** The game keeps a best score; it can now dare you to
  beat it on a Saturday afternoon. Only if you have actually played, and it is
  the one reminder that starts switched off — it is an easter egg, not the
  reason you installed a TV tracker.
- **The app works in a window on iPad.** It declared itself full-screen-only,
  so Split View, Stage Manager and the window tiling controls could not resize
  it at all — iPadOS scaled it instead and clipped the edges. It resizes
  properly now, and the back button no longer hides beneath the system's own
  window controls.
- **Reordering a list no longer disturbs the items you didn't move.** On a
  tablet a list short enough to fit one row let the dragged poster travel below
  that row, into a row that doesn't exist. The app read that as "the last slot",
  and as the finger wandered the target flipped back and forth — each flip
  shuffling the posters it passed. Moving one film could quietly swap two
  others. The dragged poster now stays inside the grid, so it only ever aims at
  a real slot. Phones were never affected: their grids are tall enough that
  there is always a row under your finger.
- **A show missed by a metadata fetch is retried.** The background pre-cache
  stamped itself complete after processing its last batch even when fetches had
  failed, so a show left without episode structure by a dropped connection was
  never picked up again in the background (it still healed when opened). It now
  measures whether the shows actually got their structure, matching the check
  its sibling already used.

- **Fix match looked like a dead button.** Picking a TheTVDB entry saved
  correctly, but the yellow bar it came from was unchanged afterwards, so the
  tap read as having failed. The bar decided whether to appear from a sentinel
  value (`tmdbId = 0`) that is deliberately falsy, and took its wording from
  whether the movie had a poster — which the automatic artwork backfill had
  already supplied. Both states therefore rendered the identical bar. The bar
  now appears only while a title is genuinely unmatched, and re-matching moved
  to the ⋯ menu.
- **Matching could erase the artwork it was meant to improve.** A TMDB entry
  with no poster wrote NULL over the poster column, so a film with a perfectly
  good TheTVDB poster came back from Fix match blank. Both writers now leave an
  existing poster alone when the new record has none.
- **Two seasons can stay open at once.** Opening one closed the last, so
  comparing seasons — or glancing at the next — cost your place and a scroll
  back. The row cap moved with them and had to: shared, one "Show more" would
  have lifted it on every open season at once and mounted the thousands of rows
  it exists to prevent.
- **Pull-to-dismiss triggers on overscroll, not on arrival.** Earlier it armed
  the moment the list reached the top, which is a different event — the finger
  is still travelling downwards then, so scrolling up read as "go back".

### Background / detail on the fixes above

### P0 — critical

**Import silently reports success but adds nothing (all counts "0").**
Reported on the App Store (v1.1.7, US): a user submits their TV Time ZIP, the
importer finishes and says done, but every counter stays 0 — the whole library
fails to import with no error surfaced. This is the single most damaging bug
possible for a "bring your TV Time history" app. Root cause not yet diagnosed;
most likely an unhandled ZIP/CSV layout the parser skips silently.
*Fix: reproduce with the user's export, add per-file diagnostics in `importer.ts`,
and surface a real error instead of a silent 0. Highest priority.*

**Startup repair freezes the splash screen.**
Bumping `REPAIR_REV` makes every updating user silently re-import their whole
export at launch. The importer runs ~66 synchronous SQLite calls plus a
`withTransactionSync` block, which monopolises the JS thread — React Native
cannot render, so the app sits on the splash screen until it finishes. On a
large library that is minutes with no progress indicator. One tester assumed it
had hung, reinstalled, and lost all the matches they had fixed by hand.
*Fix: a real progress screen, defer the repair until after first render, or
chunk the work so the thread yields.*

**Movie watch time undercounts.**
`getMovieTotals()` still sums `runtime` with no fallback. The same bug was fixed
for shows in 1.1.8 but never applied to movies, because the reference library
had only 2 of 154 movies missing a runtime. A tester whose library is mostly
missing them reports movie time roughly five months short.
*Fix: fall back to `movieMeta` runtime, mirroring the show-side fix.*

**Full Local Notifications Engine & Settings UI.**
Expand on-device notifications beyond the basic backend logic:
- Add UI Toggle controls in Settings to enable/disable notifications.
- New Episode Reminders (8:00 PM on air dates).
- Season & Series Finale Alerts ("🔥 Season Finale tonight!").
- Inactivity / Re-engagement Reminders (scheduled 7 days out, auto-pushed on each app open).
- Friday Night Movie Watchlist Reminders ("Movie Night 🍿").
- Catch-Up / Almost Done Alerts ("Only 2 episodes left in Season 4!").
- High Score Popcorn Game challenges.

### P1 — correctness

**Episode count treats rewatches as separate episodes.**
`COUNT(*) FROM watches` counts every row, so an episode watched 8 times counts
as 8 episodes, and the total drifts further from TV Time the more you rewatch.
Time *should* count rewatches; the episode count should not — currently both do.
*Fix: `COUNT(DISTINCT showId, season, episode)` for the episode statistic.*

**Most custom lists are dropped on import.**
Root cause confirmed from a tester's `lists-prod-lists.csv`: every row is
`type: 'list'`, so the type filter was a red herring. The real cause is the
`(r.name || '').trim()` requirement — **TV Time only exports a name for *public*
lists**; private lists arrive with an empty `name` (the name was held
server-side and is gone). Her one public list imported; all 15 private ones were
dropped for having no name.

Crucially the **contents are intact** — the dropped lists carry 619 items
(371 series with resolvable TVDB ids, 248 movie-UUIDs that resolve only where
the movie was also tracked). So the items are recoverable; only the names are
lost.
*Fix: keep nameless lists and give them a placeholder — the `created_at` date is
the most identifiable ("Untitled · Dec 2024"), helped by the cover art of the
first items. Do NOT gate on name. Series items populate fully; movies follow the
existing UUID limitation.*

### Tester feedback — 24 Jul 2026 (on 1.1.9)

- **Share should produce an image card, not a text file (likely 1.1.9
  regression).** Tester got a text/`.json` file where they expected a shareable
  picture. The share must generate a TV Time-style card image (the classic
  yellow card — "TRACKED · S03 | E11 · I VOTED ★★★★★", show-rating card, etc.).
  Reference designs to match: `design/referance/cards/…/000_*.jpg` (episode
  TRACKED + vote), `001_*.jpg` (show TRACKED), `541AB627-*.jpg` (show rating card
  with added/reviews). *Fix: the share action must render + share the card PNG
  (via `captureRef` → `expo-sharing`, `image/png`), never `shareLibraryExport()`
  or the JSON export. Verify a real image reaches the share sheet on both
  platforms.*
- **↻ button: repurpose to "jump to next episode" (not a metadata refresh).**
  Decided with the tester: on the show screen, when you scroll ahead through the
  episode list without checking anything, tapping ↻ should **snap back to the
  next episode to watch** = (last checked episode) + 1; if fully caught up, the
  latest aired episode. Today the button silently force-refreshes TMDB metadata
  and gives no visible feedback, so it reads as broken. *Fix: rewire ↻ to scroll
  to the next-to-watch episode; drop the manual metadata refresh (background sync
  already keeps metadata fresh). The `refreshing` spinner is no longer needed.*
- **Lists section doesn't work properly.** Can't edit list details or delete
  items — lists CRUD is incomplete. Related to the P1 "lists dropped on import"
  work; the editing/deleting path needs to be built or repaired end to end.
- **Favorites don't update live.** Removing a favorite only shows after leaving
  the homepage and returning — the favorites view isn't re-querying on focus.
  *Fix: `useFocusEffect` re-read (the cross-screen reactivity pattern), or
  invalidate on the mutation.*
- **Input lag after returning from background (new regression). ROOT CAUSE
  CONFIRMED.** Backgrounding then reopening leaves the bottom nav unresponsive
  for several taps, then queued taps all fire at once ("wakes up"). Confirmed
  from a 63s tester video: the JS thread is briefly blocked on resume — not low
  FPS, not a crash. Trigger is the `background` transition, but the work bleeds
  into the resume window. `initAutoBackup` (`backup.ts`) fires `backupNow()` on
  *every* background; `backupNow()` runs synchronous JS — `buildTvTimeZip()`
  (reads ~15 tables, embeds every image file, zips) + `hashBytes()` + base64 —
  and only *then* checks the hash to decide whether to skip the iCloud write. So
  the whole library+images ZIP is rebuilt on the JS thread on every app switch,
  even when nothing changed; switch back quickly and taps queue behind it.
  (On iOS only — on Android `backupNow()` early-returns `unavailable`, so the
  Android equivalent, if any, is `syncWidgets()`/`syncEpisodeNotifications()` in
  `_layout.tsx`.)
  *Fix: gate `backupNow()` on the cheap `librarySig()` signature BEFORE building
  the ZIP (early-out when unchanged), and defer the real backup off the
  background handler so it never collides with an immediate resume. Verify on the
  iPhone simulator: background→foreground with no edits should have zero lag.*

### TheTVDB as the single metadata source (shows + movies + anime) — MAJOR (own release, ~1.2.0)

**Move matching + metadata to TheTVDB, using our own bundled key.** TV Time was
built on TheTVDB — the export keys *everything* on `tvdbId` — so TheTVDB is a
1:1 match with no missing titles and no fuzzy-guessing, which is what fills the
"Needs attention" pile under TMDB. Verified live against the v4 API:
`/search`, `/series/{id}`, `/series/{id}/episodes`, **and `/movies/{id}` +
movie search all work** — TheTVDB v4 covers **shows, movies AND anime** (anime
via absolute ordering), so it can be the *single* source, keyed on `tvdbId`
throughout. (Earlier note said "TV-only, keep TMDB for movies" — that was the
old TheTVDB; corrected after testing v4.)

Decisions locked in:
- **Bundle OUR OWN key** (like the existing TMDB token) — NOT per-user (that
  needs a paid TheTVDB subscription + onboarding friction, rejected).
- **Single source: shows + movies + anime all via TheTVDB.** TMDB can remain a
  fallback where TheTVDB artwork is thin — decide per-field after eyeballing a
  real library. Do NOT rip TMDB out in one pass.
- Later (Phase 6) this moves server-side so the key isn't bundled.

**Done already (safe foundation, inert — nothing in the app imports it yet):**
- `src/tvdb.ts` — v4 client: token login (+ 401 re-login), `tvdbSeries`,
  `tvdbEpisodes` (paginated), `tvdbSearch`. Typechecked; API proven live.
- `src/tvdb-key.ts` — key wired like the TMDB token (gitignored; `.example.ts`
  template). Env vars aren't available at RN runtime, hence a source module.

**Remaining (the risky migration — its own release):**
- **Episode/season renumbering.** Show + anime watch history hangs off
  season/episode numbers; TVDB and TMDB order differently (specials, absolute
  anime order, split seasons). Existing libraries need a `REPAIR_REV`-guarded
  remap (the 1.3-era TVDB→TMDB remap, in reverse) — and it must land *after* the
  splash-freeze fix, with the progress overlay.
- **Movies are keyed by `name`** today (PK), with an optional `tmdbId`. Using
  TheTVDB for movies means carrying a tvdb movie id and rewiring movie
  match/artwork.
- **Artwork QA** — confirm TheTVDB poster/still coverage on a real library
  before switching; keep TMDB fallback where thin.
- **Licence** — confirm the key's terms permit bundling in a distributed app
  (stricter than TMDB). Hard gate before shipping.

---

## 1.1.9 — released (24 July 2026)

Emergency release — rescue TV Time photos before TheTVDB's own CDN can die too.
Shipped on iOS (App Store) and Android (Google Play).

**Profile cover rescued from TheTVDB (time-sensitive).** TV Time's CloudFront
CDNs were deleted with the shutdown (hosts no longer resolve), so any import
run after ~15 Jul 2026 gets no avatar, no cover, and no comment images — the
GDPR ZIP holds only URLs, not files. Avatars and comment images pointed at TV
Time's own CDN and are gone for good, but covers are TheTVDB fanart, and the
same file still exists on `artworks.thetvdb.com` under the legacy banners path.
Added `tvdbRescueUrl()` (dead `dg31sz3gwrwan.cloudfront.net/fanart/…` →
`artworks.thetvdb.com/banners/fanart/original/…`), used as a fallback during
import and as a one-shot startup repair (`recoverProfileCover()`, wired in
`_layout.tsx`) that backfills existing libraries. Urgent because TheTVDB is
owned by the same company that shut TV Time down — covers should be saved
on-device before that CDN can die too. Verified end-to-end on emulator.

**Orphaned comment images re-linked.** An in-app erase → re-import keeps the
Documents folder but rebuilds every comment row; with the CDN dead the
re-download can't refill them, so images that were sitting on the device
showed as black boxes. `relinkOrphanedCommentImages()` (runs inside
`downloadPendingCommentImages`, i.e. on every launch and after every import)
matches rows back to their files: `comment-img-bg-<id>.<ext>` exactly, else
`comment-img-<stamp>-<i>.<ext>` by the row's position among image-bearing
comments (stable for the same export), newest stamp first. Verified on
simulator: two dead-CDN comment images restored. Third-party-hosted images
(e.g. Tenor GIFs) still download normally — only TV Time-hosted ones are gone.

**Backups and exports now carry the images themselves.** The export ZIP (and
therefore the iCloud backup, which is the same ZIP) stored only image URLs —
all dead now — so a restore or new phone silently lost every picture even when
this device still had the files. The exporter now bundles the actual files
(avatar, cover, comment images, friends' avatars) under `_opentv_images/` with
an exact url→file map in `_opentv_extras.json`; the importer restores them to
Documents up front and prefers a bundled copy over re-fetching a dead URL
(live URLs still download fresh). Images are stored zip-level 0 — they're
already-compressed media. This closes the last "it only lived on a URL" gap:
once a user's images are on any device, they survive backup → restore → new
phone forever.

**Data export was broken on Android (silent).** Settings → "Export my data"
built the ZIP then shared it with `Share.share({ url })` — but RN only attaches
a file `url` on iOS, so on Android the share sheet opened empty and the backup
never left the phone (the same trap already fixed for the profile card). Since
manual export is Android's only backup path, this meant Android users had *no*
working backup at all. Fixed by routing both the ZIP and JSON exports through
`expo-sharing` (`shareLibraryExport()` in `manual-backup.ts`). Verified on
emulator: the share sheet now shows the real `opentv-export-*.zip` with Drive
as a target, and the ZIP contains the bundled images.

**Android backup nudge.** Android has no iCloud auto-backup, so the profile now
shows a "Back up your library — export a copy to keep it safe" banner (mirrors
the iOS iCloud banner) that walks the user through exporting to Drive/Files.
Fires only when there's new, un-exported data (`manualBackupOverdue()` compares
a cheap row-count signature), so it clears right after an export and never
nags. A proper Google Drive auto-backup module — real parity with iCloud, no
25 MB Android Auto Backup cap — is planned as its own later release.

**Profile fields now editable on Android** — the `Alert.prompt` bug below,
fixed via cross-platform `PromptModal`.

---

## Backlog — not scheduled to a release

> Lower-priority usability, requested, and platform items. `1.2.1` was only
> ever a branch name — everything built on it ships inside 1.2.0 above.

### Deferred

- Nothing outstanding — the deferred list was cleared.

### P1 — user-reported (beta feedback, 26 Jul)

All six issues from this report **shipped in 1.2.0** — the anime season collapse
and phantom watched episodes (fixed at source by moving episode data to
TheTVDB), refresh-all metadata, unaired-episode countdowns, the duplicate-movie
mismatch, and the Upcoming movies tab.

### P1 — correctness

- **Comments screen freezes.** Every comment renders into a `ScrollView` via
  `.map()` with no cap or virtualization. At 800+ comments with GIFs it locks
  up — the same failure as the 1207-episode crash fixed in 1.1.8. Promoted from
  P2: a hard lock-up on a real user's library is not a polish item.
- **Character voting reported as non-functional** (external reviewer). Unverified
  — needs the save path in `app/episode/[id].tsx` checked end to end.

### P2 — usability

- **"…and N more" is a dead end.** The Needs attention list caps at 60 and
  renders the remainder as inert text, leaving hundreds of entries unreachable.
- **Nameless rows in Needs attention.** Entries push `m.name` with no empty
  guard, producing blank rows with a FIND button that has nothing to search.
- **Comment-image cap.** The in-import download stops at the first 100
  (`importer.ts` `slice(0, 100)`); `downloadPendingCommentImages()` backfills the
  rest afterward, but a tester with ~5,000 comments needs that background fill
  confirmed unbounded so none stay pointed at TV Time's dying CDN.

### P3 — requested

- Show how many times an episode was rewatched, not just that it was
- Open on Profile rather than Movies
- Mark replies consistently in the comments list
- Long-press a show to open its manage menu (TV Time muscle memory; the ⋯ sheet
  exists, the long-press gesture doesn't)
- **Landscape on iPadOS** (external reviewer liked the local-first concept, asked
  for this). The app is `supportsTablet: true` but locked to
  `orientation: "portrait"` in app.json. Unlocking it is a one-line config change,
  but every screen's layout needs checking in landscape first — several use
  fixed widths and portrait-tuned card sizes, so this is a layout pass, not just
  a flag flip.

### Notes from external review (already addressed or by-design)

- **Compare Stats** was flagged as out of place; 1.1.8 already hides it
  (`stats.tsx` `compare: { display: 'none' }`) until accounts exist.
- **Creating new comments / seeing others' comments** requires the community
  server — intentionally deferred, not a bug.

### P4 — platform and infrastructure

- Android cloud backup (needs Google OAuth) — the headline feature
- R8 shrinking: the AAB is 75 MB
- Edge-to-edge for Android 16
- A permanent Ruby ≥ 2.7 and JDK install (see 1.1.8 build notes)

---

## 1.1.8 — in review (20 July 2026)

The largest release so far. Shipped as **iOS build 20 / Android versionCode 20**
with identical code on both platforms.

### Features

- **Custom lists** import from the export and appear in Lists and on the profile,
  preserving unresolved entries so the true list size is shown
- **Poster & backdrop picker** — choose any artwork for a show; survives backup
  and restore
- **Mark a show as finished**, which also marks every aired non-special episode
- **Catch-up time** — how long is left to finish a series
- **Character voting on every show**, with real character art for anime from
  AniList instead of TMDB's voice actors, fetched automatically
- **Live import counters** — shows, episodes and movies animate as they land
- Rewatch dates listed under the first-watch date

### Fixes

- **Much faster imports.** Every phase parallelised, 15s timeouts added so one
  stuck request can no longer stall the run
- **Watch time was reading far short of the truth.** TV Time's export only
  carries a per-episode runtime for some rows — roughly 40% arrive empty — and
  those counted as *zero* minutes. On the reference library this read 448 hours
  instead of 645, about 8 days of history missing. Gaps now fall back to the
  show's runtime (metadata stores minutes, the column stores seconds), then to a
  24-minute average
- **Tapping a show opened the wrong episode.** The watch-list card displayed the
  next episode via a season-aware helper but took its metadata, artwork and tap
  target from a raw `maxEp + 1` counter with no season bound. Finish a season and
  the two disagreed: the card read "S06 | E01" while the tap opened a phantom
  "S05 | E25" of a 24-episode season. The missing metadata also made the subtitle
  fall back to "Last watched <date>" on an unwatched episode. All coordinates now
  resolve through one helper
- **TV movies can be matched.** TV Time tracked TV movies as shows back when it
  was TV-only, so those entries exist in TMDB only as movies and the match screen
  could never surface them. It now searches both and stores a movie pick as the
  one-episode season a TV movie actually is
- **Fix match silently did nothing** on any show that already had metadata: the
  fetch returned the cached copy while it was fresh, discarding the hand-picked
  id. Picks now force the re-fetch, persist even if a season request fails, and
  are detected by cached metadata rather than by the presence of a poster
- **Sharing the profile card sent an empty payload on Android.** React Native's
  `Share` only honours `url` on iOS, so the image was dropped and apps received
  nothing — WhatsApp reported it as a blank message. Now shares the real file via
  `expo-sharing`, which is also where the missing "Save Image" option comes from
- **Profile card** — the brand bar no longer covers the bottom stats, and type is
  sized against the card so long usernames stop truncating and clock values stop
  wrapping
- **Duplicate shows.** TV Time keeps deprecated duplicate entries; watched shows
  could appear unwatched. Empty ghosts are dropped and split watches merged
- **Crash on mega-seasons** (Detective Conan, 1207 episodes) — episode rows are
  capped with a "Show more" control
- Show menu rebuilt as a bottom sheet of icon rows
- Fix match searches as you type, with out-of-order responses guarded
- Popcorn arena sizes to the space left rather than a fixed height, and the
  bucket's rim sits flush against its body

### Build notes

- CocoaPods runs on macOS system Ruby 2.6, which predates `Enumerable#filter_map`
  (added in 2.7). `expo-modules-autolinking` uses it to read precompiled-module
  configs; on 2.6 every read fails, the React Native xcframeworks are skipped, and
  `ExpoModulesCore` links without them — surfacing as
  `Undefined symbols: facebook::react::Sealable::Sealable()`. Worked around with a
  polyfill at the top of `ios/Podfile`, which must use `module ::Enumerable` —
  CocoaPods evaluates the Podfile in its own scope, so an unqualified name defines
  a nested module and changes nothing. `ios/` is gitignored and `expo prebuild`
  regenerates the Podfile, so building via Xcode avoids losing it
- EAS free-tier Android build quota was exhausted; `eas build --local` produces the
  AAB without consuming cloud quota while still using the correct upload keystore

---

## 1.1.7 — 18 July 2026

- Delete shows and movies from the library, zombie-proof (deletion covers
  `episode_watched_on`, and a deleted show cannot reappear)
- Stop following a show
- Episode notifications
- Upcoming and Trending
- Filters
- The popcorn mini-game

## 1.1.6 — 17 July 2026

- Home-screen widgets on both platforms: **Up Next** (shows) and
  **Movies to Watch**
- Large Up Next widget also lists movies — episodes above, watchlist below
- A third combined widget: Up Next + Movies side by side
- iOS widget extension target added by hand (`ios/OpenTVWidgets`), force-tracked
  because `ios/` is gitignored
- Fixed blank Android widgets: `'use no memo'` — React Compiler's transform breaks
  `react-native-android-widget`'s tree builder

## 1.1.5 — 17 July 2026

- Fixed the season-unmark counter
- Imports are resumable — an import cut short by a backgrounded or killed app
  finishes on next launch instead of being lost
- Show first-watch and rewatch dates; absolute episode numbers only for anime

## 1.1.4

- Favourite characters, with character art for every show
- Recover mismatched shows

## 1.1.3

- Retract phantom episodes invented by the ≤1.1.2 bulk fill from TV Time's
  inflated `nb_episodes_seen` counter
- TVDB → TMDB episode remap, putting imported rows onto their true episodes
- Self-updating metadata

## 1.1.2

- Movie and episode rewatches
- TV Time legacy vote formats
- Watched-on sources
- Versioned self-repair (`REPAIR_REV`): bumping it re-runs a silent merge
  re-import from the preserved original export, so libraries heal as the importer
  improves without anyone re-importing by hand
- Optional iCloud backup
- Ghost-episode fix
- Rating labels matched to TV Time (GREAT → SUPER)
- Progress colours: purple only for genuinely ended shows

## 1.1.0 — 13 July 2026

First public release. Import a TV Time GDPR export into on-device SQLite: shows,
episodes, movies, ratings, emotions, comments and profile. Watch list, episode
tracking, stats and profile screens.

## 1.0.0

Initial build.
