# OpenTV — Roadmap

What is being built, what is not, and why. Updated 31 Dec 2026.

Shipped work lives in [CHANGELOG.md](CHANGELOG.md). This file is only about
what is ahead.

**Now:** 2.8.1, live on both stores. Since 2.4.6: thirty languages, a year in
Wrapped told as a story and fifteen cards for every month, a page for your watch
streak and one for the puzzle's, awards to pick your winners in, following a
film's director, writer or producer, and an invite to a shared list that
survives installing the app.

**Without the app:** [OpenTV Wrapped](https://wrapped.theopentv.com) makes your
2026 from an export of TV Time, Trakt, Letterboxd, Simkl, Serializd, IMDb,
Bingers or Sofa Time. Free and no account. The file is never uploaded: only the
titles are looked up, to find posters and lengths, and nothing is stored. You
can also [host it yourself](https://github.com/theopentv/opentv-wrapped).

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

## Next — 2.8.2

On its way to both stores.

- **Lists with a picture.** A wide picture from the list's own titles, how much
  of each list you have watched, and a description. With Plus the picture can be
  your own photo.
- **Public or private lists**, shared ones too.
- **Your year in Stats.** Episodes, shows, films, hours and rewatches, against
  the same days of last year, with a picture to share. Free.

---

## The big ones

Planned for the first quarter of 2027. They are big, so they may slip to the
second.

### 1. OpenTV on the web, for Plus
Your library in the browser, signed in with Google, Apple or email, one more
device in your sync. Changes on the website reach your phone and the other way
round. The phone stays the master copy; the website never overwrites it.

Public profile pages already exist for everyone, free:
`theopentv.com/@yourname` shows your shelves, favourites and lists (a private
profile shows only its name).

### 2. OpenTV on your TV, for Plus
An app for Apple TV and Android TV. It comes after the web version.

---

## The smaller ones

- **The actors and directors you watched most**, in Stats.
- **Studio pages**, and director and writer pages for shows. Films already have
  the people.
- **More ways to make your profile your own.**
- **Holiday themes:** going back sometimes lands on the home screen. Known, not
  fixed yet.

## Ideas, not decided

- New OpenTV badges, for the puzzle for example.
- Yearly challenges in Wrapped.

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

Apart from the two big ones above, dates are deliberately absent. This is one
person, and a date is a guess, not a promise.
