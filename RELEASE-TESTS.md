# Release tests

What has actually been run on a real device for the release being prepared, and
what has not. Kept because "did we test that?" is otherwise answered from memory
a week later, and memory says yes.

**Reset this file at the start of each release.** A tick is worthless if it might
be from the previous version.

Conventions: `[x]` run and passed, `[ ]` not run, `[~]` run and failed — with the
failure written next to it, not in a commit message.

---


## 2.4.3

Black Friday is the free month. Server deployed 15 Nov (Worker d826560f, migration 0075). Already run: 25 server tests on the window, count-in, auto-grant, offers and the three messages; 24 app rule tests; 2,206 app tests; the Arabic Plus card on a dev simulator (15 Nov).

The card
- [x] A Plus account sees "Black Friday: a free month on top of your Plus" (ar, dev simulator, 15 Nov)
- [ ] No account: "Black Friday: a free month of Plus", "Count me in" opens sign-in, and after sign-in the dashboard's "Said Count me in" goes up by one
- [ ] Signed in: "Count me in" → "You're in", and the dashboard count goes up
- [ ] A phone that said yes on 2.4.2 and updates: the count goes up at its first launch
- [ ] English, German and Arabic texts read right; nothing says "30 days" any more

News and offers
- [ ] Notifications → "News and offers": off on iPhone, on on Android at first launch
- [ ] Switching it saves on the server (dashboard broadcast count changes)

Reminders (no account)
- [ ] With the clock set to 27 Nov 09:59, the Black Friday notification arrives at 10:00 and opens the Profile
- [ ] After "Count me in" or "No thanks" neither reminder arrives

The day (1 Dec, on the live server)
- [ ] Switch on → everybody who said yes has Plus to 1 January without opening the app
- [ ] "1 Dec: Plus is here" reaches a phone that said yes; "last day" does not
- [ ] 2 Dec: an account that never said yes cannot take it

Shared lists gain tracking (branch `shared-tracking`; spec 2026-11-16). Needs backend `2.4.4` deployed and migration 0076 applied first. Two accounts: amanda (iPhone 17) and opentvtestamanda (iPhone 17 Pro Max); one of them on the **2.4.2 store build** for the old-phone rows. Agent-run: 2,239 app tests (2,222 pass, 17 skipped), tsc clean, lint 242/59 = baseline; no device run.

Migration and old phones (2.4.2)
- [ ] A former together shows on Lists → Shared with friends under the name its members saw ("Severance", "Severance +1"); its existing members already share their episode (no card, switch on)
- [ ] A new member who joins a former together on the new app is asked (card) and starts OFF
- [ ] A 2.4.2 member of a together keeps publishing: their face moves on the new phone after they tick an episode
- [ ] A 2.4.2 phone that joins a together publishes on its next tick (opts in) and the new phone sees it
- [ ] Adding a film to a former together on the new app: on the 2.4.2 phone it moves from Watching together to Lists as an ordinary list; nothing lost
- [ ] Turning tracking off on the new app: that member reads "Not started" on the 2.4.2 phone; their positions are gone
- [ ] 2.4.2 "Watch together" for somebody who already owns a list → paywall (plus_required), no crash

Opt-in
- [ ] An ordinary list with a show: the "Show which episode I'm on" card appears once; "Not now" → it never returns, also on the second device of the same account
- [ ] Turn on (both accounts) → the other phone's show-page strip appears, named after the list, with both faces and "who's ahead"
- [ ] Turn off → their face leaves the strip and the list; the strip disappears when only one sharer is left
- [ ] Opted in alone → the show tile says "Nobody else here shares their episode yet"; no strip, no Profile block
- [ ] While not opted in: show tiles have ticks and "N have seen it"; no positions anywhere; no Mark-for-both row
- [ ] While opted in: show tiles have no tick, a summary line, and the long-press sheet offers "Add to my shows" for a show not on this phone (or the dim "can't read" line for a re-keyed one)
- [ ] Faces: a one-show list shows S2E4 / Not started only between opted-in members; a list with films shows "1 of 2" over films only

Mark it for both of us
- [ ] Two lists holding the same show, both with Mark-for-both on, leads S1E3 and S1E5 → my library ends at S1E5; un-ticking E5 afterwards stays un-ticked until a partner moves
- [ ] Mark-for-both row only while I share my episode; turning tracking off turns my Mark-for-both off too

Watch together (show ⋯, 16 Nov)
- [ ] A show's ⋯ has both "Watch together" and "Add to shared list"; a film's ⋯ has only "Add to shared list"
- [ ] Watch together → picker titled "Watch together" with the hint line; picking a list that does not hold the show adds it, turns my "Show which episode I'm on" ON there (no card), and opens the list
- [ ] Picking a list that already holds the show (ticked) still turns tracking on and opens it
- [ ] "Create a shared list for it" → a list named after the show, with the show in it, my tracking on, opened on its invite card; "· Plus" only past the free one (a list handed to me does not count)
- [ ] The friend who joins that list by code starts OFF and sees the one-time card
- [ ] "Add to shared list" into a list never turns tracking on (the card still asks)

Adding and the band
- [ ] Show ⋯ → "Add to shared list" → ticks the lists already holding it; adding to another ticks it; "New shared list" pre-filled with the show's name creates it with the show inside
- [ ] Film ⋯ → "Add to shared list" does the same for a film
- [ ] "New shared list · Plus" on a free account that owns one; tapping → paywall
- [ ] "In your shared lists" band: on a film's About tab after the franchise band (Harry Potter: franchise band looks exactly as before) and first on a show's About tab; tap → the list
- [ ] Offline: a show page still draws the band and the strip from the cache

Lists, links, limits
- [ ] Lists → Shared with friends lists every shared list; no "Watch a show together ›" link
- [ ] `/together` (old What's New row, 2.4.1) lands on Lists; Profile ⋯ → "Join a shared list" opens the join box focused
- [ ] Owner ⋯ → Rename works; the 2.4.2 phone keeps showing the show title for a former together
- [ ] Invite link from any list opens the join page (theopentv.com/together/<code>) and joins
- [ ] A 6th person joining a free owner's list → "list is full"; with the owner on Plus it works
- [ ] A free account that owns one list cannot start a second (paywall)
- [ ] What's New 2.4.3 shows the Watch together / shared-lists row after Black Friday (and no 2.4.1 Watching together row), in English and Arabic (RTL, chevrons mirrored)
- [ ] Arabic, German, Polish: the card, the switch, the band heading and the ⋯ entry read right


## 2.4.1

Server deployed 12 Nov (Worker 37232f8d, migration 0074). iOS 2.4.1 (119) archived and uploaded 13 Nov; Android AAB built locally 13 Nov.
Already run: 29-case end-to-end against a local Worker (several shows, free count, owner's Plus, hand-over, created_by), live check that a private author's thread shows 0 to a stranger, 2,202 unit tests. Two-device features run on two Release simulators against a local Worker, 13 Nov (fixed on the way: the picker under the header, the strip not following a catch-up).

Watching together, several shows (two accounts)
- [x] "Add a show" inside a together lists your shows only, not ones already in it (two Release simulators vs local Worker, 13 Nov)
- [x] With two people: a second show is free; a third asks the owner for Plus (owner alone: paywall; member: "For more, Owner needs OpenTV Plus") (13 Nov)
- [x] Each show is a row with both people's episode and the ahead/behind line; long-press removes one, never the last (13 Nov)
- [x] "Mark it for both of us" catches up on every show in it, not only the first (Friend's phone marked MobLand 1-3 and VisionQuest 1; screen now follows the cache) (13 Nov)
- [x] The owner taps Leave while the other is in it: it stays for the other, who now owns it (sheet names them); the old owner starting another meets the paywall (13 Nov)

Library and sharing
- [ ] Explore → Feed: "Suggested from your library" under the puzzle, posters open the show; off in Settings hides it
- [ ] A list's ⋯ → "Share as picture": the list's order and name; "Numbers" puts 1, 2, 3 on the posters
- [ ] "Show my profile" on a share picture prints theopentv.com/@handle and that address opens your profile page

Privacy
- [ ] A private account's comment is gone from the episode thread for a stranger, visible to an accepted follower

Imports (Henrike)
- [ ] Letterboxd file with series: they land in Shows, not Films; "Black Mirror: Nosedive" marks that episode; "Glass Onion" matches
- [ ] Fix match "Suchen" right after a big import shows results

Screens
- [ ] Explore → Discover shows the trending lists directly (German pill "Empfehlungen")
- [ ] iOS 16–18 device: no empty band under the top bar on Lists / Shows / Settings
- [ ] Filters pill readable over dark posters (Shows, Movies, Everything), light and dark theme
- [ ] Empty Watch List (Shows and Movies): no grey card, nothing on the edges
- [ ] Snake on Android: the popcorn on the last row/column stays inside the board
- [x] What's New shows the five 2.4.1 rows once after updating (Mahmood, iPhone, TestFlight 119, 13 Nov)


## 2.4.0

Server 2.4.0 deployed 11 Nov (Worker 78ac4f21, migration 0073). Not built for the stores yet.

Back swipe and Lists
- [x] Swipe back on Lists / Favourite shows / Shows: no white corners or edges (Mahmood, 11 Nov)
- [x] Lists: "Imported from your TV Time export" sits under your own lists, not under Shared (Mahmood, 11 Nov)
- [x] Lists: Shared section centred, one START A SHARED LIST button, "Got a code? Join one" and "Watch a show together ›" links open the right screens (also in Arabic) (Mahmood, 11 Nov)

Watching together (needs two accounts)
- [x] A free account starts its first together: no paywall (simulator E2E vs local server, 11 Nov)
- [x] The same account starts a second together: paywall (simulator: '· Plus' label, server 403, paywall opened)
- [x] A list someone joined, then deleted: the next one still asks for Plus; a list nobody joined, deleted: the next one is free (19/19 HTTP checks vs local server)
- [x] "Mark it for both of us": on for one member only, nothing is marked; on for both, the phone behind marks up to the other's episode on open, dated by theirs (simulator: nothing at all=false; S1E1-4 marked on switch-on, partner's date)
- [x] Un-mark an episode after a catch-up: it is not re-marked on the next open (until the partner moves again) (simulator: S1E4 stayed off; partner to S1E6 -> caught up to S1E6)

Features
- [x] Profile ⋯ → "Share shows and films": starts empty with numbered slots, search, editable title, theme glow, username off by default (Mahmood, 11 Nov)
- [x] Show page Continue tracking: tick the next episode, the rail slides to the following one; un-mark does not move it (Mahmood, 11 Nov)

Found while testing (11 Nov)
- [x] Android (emulator, preview APK of 2.4.0): double tap opens one page from Explore, the Shows tab and search (11 Nov)
- [x] Search: a show in the library is listed once, not again as a + row (Mahmood + simulator, 11 Nov)
- [x] Double tap on a show/film/Wrapped opens ONE page, in every tab (Mahmood, 11 Nov; guard was being overwritten by expo-router)
- [x] Change the language: Language and Settings keep their title and back button (Mahmood, 11 Nov)
- [x] App in Arabic: Shadow and Bone's description is Arabic (Mahmood, 11 Nov)

AnonP-Alt fixes
- [x] Explore: a slow short scroll starting on a card does not open it; a tap does; rails still don't freeze (Mahmood, 11 Nov)
- [ ] Shows → Watch List empty: the empty card is visible
- [ ] Setup profile on a small phone: keyboard does not cover the name field or the button
- [x] Search → open a show from Recent that was a TMDB-only result: it loads (Mahmood, 11 Nov)
- [x] Search "Better": Better Call Saul above "Better" (Mahmood, 11 Nov); [x] search in Arabic still shows TheTVDB results first
- [x] A show not in the library: the last episode / About text is not under the Add Show bar (Mahmood, 11 Nov)
- [ ] iOS 16–18: no white band under the header on Settings / About / actor page
- [ ] Fresh install: About never flashes before Welcome
- [ ] Settings → profile layout on a 375 pt phone: Cards drawing stays in its box
- [x] Actor page: film and series years line up (Mahmood, 11 Nov)


## 2.3.2

iOS 117, Android 150. Fixes on top of 2.3.1.

- [ ] A library imported from Letterboxd / Trakt / extension CSVs (no TV Time export): no "Finish upgrading your library" banner on Shows
- [ ] A TV Time export import: no banner (the export is kept)
- [ ] A TV Time library whose export is gone (delete tvtime-original.zip on a dev build): the banner still shows and opens Import
- [ ] Puzzle archive: tap TODAY's row — it fades in like the past days
- [ ] Shows and Movies filters: every genre is listed, no "Show more"
- [ ] Shows: grid button → grid with WATCH NEXT + both buttons visible; again → list anchored at WATCH NEXT


## 2.3.1

iOS 115, Android 148. Fixes on top of 2.3.0.

- [ ] Profile, arrange mode: no minus on the empty block at the bottom; the bell and ⋯ stay after Done
- [ ] A layout saved without `extra` (L8X): bell and ⋯ back after updating
- [ ] iPhone, VoiceOver on: open a show from Shows, focus the back button — it says "Back" ("Retour" in French)
- [ ] iPhone Duo, VoiceOver: the pane's back says Back
- [ ] iPhone: someone's profile from Following — the back button is an arrow only, no word
- [ ] Puzzle archive: tap a played day — it fades in, no slide from the right, no odd background


## 2.3.0

iOS 112, Android 144. Simulator lines are marked; the rest wants a real iPhone and a real Android.

**Claude & ChatGPT (MCP)**
- [x] Claude (web + iPhone app): connect with a 6-digit code, ask, mark an episode; it reached the phone (4 Nov)
- [x] ChatGPT web: Add custom MCP server, connect, ask (4 Nov)
- [ ] Settings → Library → Claude & ChatGPT: the code disappears once used; Remove stops the connection at once
- [ ] Non-Plus account: tools answer the neutral "not included" line, no upgrade text

**Un-mark an episode**
- [x] iPhone (dev): asks first; Undo counts 5→1 on the button, sits low (4 Nov)
- [~] Undo sits ABOVE the tab bar on a tab screen: Android 143 release (emulator), it COVERS the tab bar for its 5 s (4 Nov)
- [x] Fixed (7af8f04): Android 144 release (emulator), Undo sits above the tab bar, tabs stay visible (4 Nov)
- [x] iPhone: Undo above the floating tab bar on Shows (Mahmood, 4 Nov)
- [ ] Undo brings back the rating, feelings and favourite character
- [x] Android 143 release (emulator): asks first, Undo 5→4 counts, Undo puts the episode back (4 Nov)

**Search**
- [x] iPhone (dev): watchlist film → bookmark; tap → removed in one tap (4 Nov)
- [x] iPhone (dev): tapping the field fades the page in, no slide from the right (4 Nov)
- [ ] Watched film → green tick; tap → asks before removing
- [x] Two series with one title: adding one ticks only that one — Android 143 release (emulator, "Casino") (4 Nov)
- [x] Android 143 release (emulator): film → bookmark, series → tick, both removed in one tap (4 Nov)

**Screens**
- [x] Android 143 release (emulator): Edit Profile has no empty band, close returns to the profile (4 Nov)
- [ ] iPhone: Edit Profile and avatar decoration: native sheet, Done/Save closes one screen only
- [ ] Seasonal banner page opens as a sheet and closes back to the profile
- [x] Profile tab: no white "index" bar — Android 143 release (emulator) (4 Nov)
- [ ] Profile tab: no white "index" bar — iPhone

**Other**
- [ ] Rating prompt only after a won puzzle on a 7-day streak
- [ ] iOS backup with pictures: pictures upload beside the ZIP, app stays smooth
- [x] What's New 2.3.0 in English: iPhone 16 simulator (dev) and Android 143 release (4 Nov)
- [ ] What's New in Arabic

---

## 2.2.0

iOS 107, Android 131. Simulator lines are marked; the rest wants a real iPhone and a real Android.

**Wrapped: Save all**
- [~] Android emulator, before the per-card fix: shared 6 images, some cards wrong or missing (fixed since, not re-run)
- [ ] iPhone (real): first tap asks to add to Photos; every card of the month lands, none twice, none blank
- [ ] Android release build: same, and nothing breaks after R8
- [ ] A month with one card shows no SAVE ALL

**Daily puzzle**
- [ ] Archive pages back through past months, squares match the profile block
- [ ] Finishing today's puzzle shows on the dashboard's Daily puzzle section (signed-in only)

**Film runtimes**
- [ ] Hidden Figures / The Station Agent read their real length in Wrapped after a launch (Mahmood's phone)

**iPhone Duo two panes (Device Hub, Mahmood only: tools cannot see the inner screen)**
- [x] Right half empty and the theme's background until something is tapped (Duo simulator)
- [x] Half open splits at the fold; flat gives the left 40% (Duo simulator)
- [x] Show, episode, puzzle open on the right; back and a pull down step back within it; no black screen (Duo simulator)
- [x] The profile cover stays in its half (Duo simulator)
- [ ] Settings → App → Full width when open: one page again, and back to two
- [ ] Closed: unchanged phone layout

**Everyone else**
- [ ] Fresh install, iPhone and Android: welcome, import, What's New not shown to a new install
- [ ] Update from 2.1.1: What's New shows the 2.2.0 rows (iPhone shows the Duo row, Android does not)

---

## 2.1.1

Simulator lines are marked. The rest wants a real iPhone and a real Android.

**Import (Henrike's real TV Time and Simkl files, iPhone simulator)**
- [x] TV Time, then Simkl merged: no film lost; 24 same-name films got their own row
- [x] Simkl, then TV Time merged: same films; bare films 19 → 8
- [x] Merging the same file twice adds nothing (15,786 rows both times)
- [x] Repeat viewings survive a merge
- [x] Opening a library from before the update folds its films once (11 folded)
- [~] क्‍वीन, २ स्टेट्स, కల్కి 2898-AD stay doubled: TMDB has no such title. Fix match only

**Emotion calendar**
- [x] Upright grid, tap a day, Earlier (Duo simulator)
- [x] Arabic, right to left (iPhone simulator)
- [x] Android release build 129, emulator: upright, no crash on launch (empty library)

**Henrike's other fixes**
- [x] Android: no blank band under the header on Emotion calendar (release 129, emulator)
- [ ] Closing card centred on a show, German text included
- [ ] Snake popcorn sits inside its cell
- [ ] Spam hint on the code screen

**Full pass, 31 Oct**
- [x] iPhone simulator, Metro: fresh TV Time import 361 / 21,621 / 528, four tabs, mark an episode, episode page, search
- [x] Android release 129, emulator: same import, same numbers, no crash
- [ ] Public profile lists and comments (no community account in this pass)
- [ ] Widgets on a home screen

**Carried over from 2.1.0**
- [x] Real iPhone: Cancel on a banner works, on the 2.1.0 store build (Mahmood, 31 Oct)
- [ ] Time the spinner after picking a cover
- [ ] Public profile: lists and comments open with a header, no remount
