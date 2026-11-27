# OpenTV — Roadmap

What is being built, what is not, and why. Updated 28 Nov 2026.

Shipped work lives in [CHANGELOG.md](CHANGELOG.md). This file is only about
what is ahead.

**Now:** 2.4.6, live on both stores. Since 2.4.2: shared lists that track
films and shows together, your top ratings in Stats, Discover filters and genres
to hide, your Plex or Jellyfin library on show and film pages, Letterboxd
imports that fix wrongly matched films, every actor in a cast opening their
page, European Portuguese as the tenth language, and a What's New window that
works with VoiceOver.

**From 1 December:** a free month of Plus for everyone, until 1 January. No
card, nothing renews. Say yes in your Profile or on the Plus page. If you
already pay for Plus, a month goes on top of your plan.

---

## The one rule everything here is measured against

> Your library lives on your phone. The server is a convenience, never a
> dependency.

There is no watch-history table on the server, by design. If it vanished
tomorrow every user would keep their complete history and lose only other
people's comments and ratings. Anyone who does not want the community layer
never contacts it at all.

Every item below either respects that or does not get built. It is also why
some obvious features are in [Not planned](#not-planned) rather than here.

---

## 2.4.7 — next

### About twenty more languages
Dutch first, then languages such as Japanese, Korean, Russian, Ukrainian,
Swedish, Danish, Norwegian, Finnish, Czech, Hungarian, Romanian, Greek, Hebrew,
Indonesian, Vietnamese, Thai, Hindi and Catalan. Each one written as that
language, not a word swap.

### Better with VoiceOver
- The reminder-time button says what it does and offers a list of choices.
- Create and Save stay above the keyboard when you make a list.
- In a list, the remove button names the show it removes and comes after it.

---

## After that

### Director, writer and studio pages
The people and studios behind a film or a show, on its About tab, each opening
a page of their work, like the actor page does today.

### OpenTV on the web, for Plus
Your library in the browser: the same app, signed in with Google, Apple or
email, one more device in your sync. Changes on the website reach your phone
and the other way round. The phone stays the master copy; the website never
overwrites it.

Public profile pages already exist for everyone, free:
`theopentv.com/@yourname` shows your shelves, favourites and lists (a private
profile shows only its name).

---

## OpenTV Plus

Optional. It pays for the shared server and adds extras for people who want
them: unlimited Watching together, Live rooms, Smart reminders, Deep Stats,
themes, unlimited lists, sync and backup through OpenTV's own server, and the
option to connect your own AI assistant to your library (see below).

Two commitments:

**Nothing that is free today becomes paid.** A limit added later takes
something away from people who already had it.

**Privacy is never paid.** Private accounts and per-section visibility are free
and will stay free.

The tracker itself is free: importing, history, stats, Wrapped, widgets,
notifications, comments, ratings and backup to your own iCloud or Google Drive.
No ads.

---

## Not planned

Listed so nobody has to ask twice.

- **Watch history on the server.** The entire point. See the rule at the top.
- **Automatic tracking / scrobbling.** Would mean a server watching what you
  watch.
- **Ads.** Not now, not at any size.
- **A native anime database (AniDB / Anilist).** TheTVDB is the metadata source
  and covers anime as Western seasons. A second source with a different episode
  numbering scheme is a large amount of work for a subset of one library, and
  it would fork every screen that counts episodes.
- **Selling or sharing your data.** There is nothing to sell: the library never
  arrives here, and nobody else is given it.

## Your own AI assistant (Plus)

Plus can connect an AI assistant to your library so you can ask it things like
"something like X and Y together" or keep your list by chatting. It is your
choice, never ours:

- **Off unless you set it up.** You get a code in the app, enter it in your
  assistant and confirm there. Without those steps nothing happens.
- **Any assistant.** Claude and ChatGPT are the best known, but it is an open
  standard (MCP), so an assistant running entirely on your own computer works
  too, and then no AI company receives anything.
- **Only your own backup, without private notes.** Nothing extra is stored.
- **Disconnect any time** in the app; access ends at once.

It is the same as downloading your export file and giving it to an assistant
yourself, without doing that again after every episode.

---

## How this gets decided

Most of what shipped came from people reporting things, and the ordering above
reflects that more than any plan did.

- **Discord:** [theopentv.com/discord](https://theopentv.com/discord)
- **Reddit:** [r/opentv_app](https://reddit.com/r/opentv_app)
- **Issues:** right here

Dates are deliberately absent. This is one person, and a date would be a guess
dressed as a promise.
