# Between Pages

A private reading log for phones and computers. **[Try it live at betweenpages.web.app](https://betweenpages.web.app/)**

Plain HTML, CSS and JavaScript. No ads, no tracking and no build step. Works fully without an account, and an optional free account adds online backup and a community of readers.

<p>
<img src="docs/home.png" width="200" alt="Home screen with the current book, a running timer, a reading streak and a release countdown">
<img src="docs/library.png" width="200" alt="Library grid of books with star ratings">
<img src="docs/mood.png" width="200" alt="Mood picker for choosing the next book">
<img src="docs/share.png" width="200" alt="Shareable image of a year in books">
</p>

*Screenshots use sample data.*

## Why I built it

Someone close to me tracks their reading across Goodreads, Fable, Kindle and Audible, and wanted one private place for all of it. I worked from their feedback: a book they searched for wasn't found, so I added a second catalog. Importing felt slow, so I added a guided, one-step-at-a-time import.

## What it does

- **Find books:** searches Open Library and Apple Books together, handles typos, and scans barcodes with the camera
- **Track:** status, source, pages and percent read, books you didn't finish, quarter-star ratings, tags, reviews, quotes and rereads
- **Series:** shows how much of a series is read and what comes next
- **Read:** a daily check-in, timer, streak, pages per day, and a finish estimate based on your own pace
- **Look ahead:** countdowns for upcoming books and a mood-based picker
- **Look back:** a yearly goal, a year in review and shareable images
- **Read with others:** post reviews, follow readers, approve followers on a private account, and find people whose ratings match yours
- **Talk about books:** likes and replies, buddy reads with notes that stay hidden until you reach that point, book clubs with voting, a favorite quote with your review, reading challenges, and lists anyone can open
- **Find your people:** compare taste with another reader, get picks from readers like you, and check content notes before you start
- **Make it yours:** four color themes, your own shelves, editing many books at once, private reading notes and a daily goal
- **Listen:** audiobook progress in hours and minutes
- **Decide:** a mood picker and a reading wheel, for one person or a whole club
- **Recommendations:** picks based on what you rated highly, worked out on the phone, each with a reason
- **New and popular books:** new releases, bestsellers and upcoming books by authors you read
- **Notification center:** likes, replies, follows, invites and club news in one place
- **Feedback:** a board for ideas, with votes, and private bug reports
- **Kept civil:** slurs, hate and personal attacks are refused, in the app and again by the database
- **Share:** make an image or caption for Instagram, Snapchat, Facebook, X and more
- **Own your data:** backup and restore, plus import from Goodreads and StoryGraph

## How it works

```
search ──► Open Library ──┐
       └─► Apple Books ───┴─► merge duplicates ──► score matches ──► results
                                                                       │
                  phone storage ◄── check and clean every field ◄──────┘
```

- **Two catalogs, one list.** Each has gaps: Open Library knows page counts and series order, and Apple Books covers more indie authors. Results are merged by title and author, then ranked by how well they match, allowing for typos.
- **Private by default.** Without an account, books, ratings and reviews stay in the browser's storage on the phone. Only search terms, plus titles, authors and barcodes for lookups, go to the catalogs. Nothing is posted unless someone turns it on for that book.
- **Rules enforced by the database, not the app.** Accounts run on Firebase. `firestore.rules` decides who can read and change what, so a modified app still can't read a private account. 239 checks try to break those rules, including impersonation, self-approved follows and reading someone else's library.
- **Nothing is trusted blindly.** Catalog results, imported files and backups are checked field by field, and text is escaped before it's shown.
- **Works offline.** A service worker keeps a copy of the app. Search needs a connection.

## Install

- **iPhone:** open the link in Safari, tap Share, then Add to Home Screen. Open it from the new icon before adding books.
- **Android:** open the link in Chrome and tap Install, or use the three-dot menu, then Add to Home screen.
- **Mac or Windows:** open the link in Chrome or Edge and click the install icon in the address bar. Or just use it in a tab.

## Run it yourself

```bash
git clone https://github.com/Chace02/verso.git
cd verso
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # runs the tests (needs Node 20 or newer)
```

## Publishing

The site runs on Firebase Hosting: the front page at `/`, the app at `/app/`. `site/build.sh` puts both together.

```bash
firebase deploy --only hosting --project your-project
```

## Files

| File | What it's for |
| --- | --- |
| `index.html`, `style.css` | The screens and the look |
| `search.js` | Finding, merging and ranking books |
| `app.js` | Saving, screens, check-ins, import and backup |
| `extras.js` | Timer, streak, scanner, countdowns, mood picker and share images |
| `social.js` | Accounts, online backup, reviews, following and matching |
| `circle.js` | Likes, replies, buddy reads, challenges, lists and invite links |
| `club.js` | Comparing readers, picks, content notes, book clubs and feedback |
| `recs.js` | Recommendations from your own ratings |
| `news.js` | New releases, bestsellers and books by your authors |
| `bell.js` | Notification center |
| `start.js` | Quick start, tour, themes, quote cards and the daily goal |
| `shelf.js` | Shelves, editing many books at once and reading notes |
| `wheel.js` | The reading wheel |
| `firestore.rules` | Who can read and change what |
| `firebase.js` | The parts of the Firebase SDK the app uses, bundled |
| `move.js` | Walks people from the old web address to the new one without losing books |
| `site/` | The website's front page and the script that builds the site |
| `sw.js` | Offline copy and calendar files |
| `tests/` | Tests for the search logic, each release and the privacy rules |
| `.github/` | Runs the tests on every change, then publishes the site |

## Known limits

- The app was first called Verso, so this project's address and some internal names still say so.
- Without an account, books live on one device, so switching means using a backup file.
- Accounts run on Firebase's free plan. If the daily limit is reached, community features pause until it resets.
- Some indie paperback barcodes aren't in either catalog.
- Moods come from catalog genres, so they're sometimes off.

## How it was made

I designed Between Pages and directed the build with Claude, an AI coding assistant: setting requirements, testing it with a real user and deciding what to change.

Barcode reading uses [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT). Fonts are Gloock and Instrument Sans (SIL Open Font License). Accounts use the [Firebase JS SDK](https://github.com/firebase/firebase-js-sdk) (Apache 2.0).
