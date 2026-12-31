# 80kanjis

A Japanese study site in Spanish: 80 kanji with their words and sentences, plus the counters, verbs, adjectives, adverbs, vocabulary and kana of a first course. It is a static site in **TypeScript + Vite**, with no UI framework, database or server of its own, published at [aknibit.github.io/80kanjis](https://aknibit.github.io/80kanjis/). An optional account with Google is built in, and still turned off.

| Document | What is in it |
| --- | --- |
| This file | What the site does, and how to run and publish it |
| [CONTENIDO.md](CONTENIDO.md) | The content: files, format, sources, level, and how to add or review entries (in Spanish) |
| [CONTENIDO-HISTORIAL.md](CONTENIDO-HISTORIAL.md) | Where the content comes from and what each review decided (in Spanish) |
| [docs/LOGIN.md](docs/LOGIN.md) | The account: how it works, how to try it locally and what is missing to turn it on (in Spanish) |
| [AGENTS.md](AGENTS.md) | The rules for changing the code (in Spanish) |

## Run it

Requires Node.js 22.13 or later, and OpenSSL for the local HTTPS certificate.

```sh
npm ci
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Local server with live reload, at `https://127.0.0.1:5173/` |
| `npm run dev:cert` | Create the certificate of the local server, or say where it is and how to trust it |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the production build, also over HTTPS |
| `npm run check:content` | Validate the content, its audio, its strokes and the characters in the fonts |
| `npm test` | Run the tests |
| `npm run check:build` | Validate `dist/`, after a build |
| `npm run test:e2e` | Build, and use the site and the account in Chrome, Safari and an iPhone (once: `npx playwright install chromium webkit`). Port 5173 has to be free |
| `npm run audio`, `strokes`, `fonts`, `icons` | Regenerate those files. `npm run audio:listen` listens to the recordings and redoes the unclear ones. Each script in `scripts/` explains in its header what it needs and how to correct its output |

## What it does

### Sections

- The kanji are the home page. Counters, verbs, and adjectives and adverbs follow in the menu, with vocabulary and kana apart at the end. Each section loads its own content file when it is needed.
- Changing section does not reload the page: the search bar stays and what is under it fades into the next section. Each one is kept as it was left, and Back and Forward work.
- **Kanji:** a row for each kanji, with its meanings and three words.
- **Counters, verbs, adjectives and adverbs:** rows that open. A counter goes on down with its notes and a table with the writing, an example and a sentence for each number, and how to ask for the number. A verb or an adjective shows its four polite forms; an adverb, two examples.
- **Vocabulary:** cards by topic, in random order under «Todo». «Flashcards» turns them into cards to flip, with the meaning on the back.
- **Kana:** hiragana and katakana side by side, in the order of a Japanese chart, from right to left.

### Search

- There is one search bar for the whole site, marked with 見 («ver, mirar»), which clicks like a button. It takes Spanish, with or without accents, kanji, kana and romaji. On the home page, while it is empty, it shows an introduction, except on phones: how many kanji and words the chosen level has, written in kanji.
- **The section** shows exactly what matches: every word typed has to be in the same entry.
- **The sheet under the box** shows what the whole site has: a list of results and, beside it, the one picked, with its related words and sentences. It forgives missing letters and typos, and goes through the Japanese, so «comer» finds 食べます and the sentences that say «comí».
- «Ver en…» goes to the result in its section, and «Ver todo» opens a full-screen view of the word, with its kanji, its words and all its sentences.

### Kanji

- In a word, green is the kanji of the row, blue is another of the 80 and red is a support kanji, outside the 80.
- A row of the home page opens its kanji full screen, wherever it is pressed, with steps to the previous and the next of the list on screen. Any other kanji opens a window, which can also go full screen.
- A full-screen view can open another: a kanji or a word, from a kanji or a word. «Volver a…» always names where it was opened from, a kanji, a word, the search or the section, and goes there, as Escape and Back do. Its arrows do not change that. The 八 of its bar goes straight to the page, however many views there are; phones have no room for it.
- Both show its meanings, its on and kun readings, the words of the collection that use it and, for the 80, six sentences.
- The large kanji, the introduction, the word picked in the search and the one of a touch window are written stroke by stroke. Pressing them writes them again, slowly.

### Words, sentences and audio

- Every word is written on squared practice paper, with the reading of each kanji over its squares. A sentence goes on a sheet of the same paper, with its reading and its meaning under it.
- «Mostrar ayudas», in the difficulty drop-down, is off until someone ticks it. With it, resting the pointer on a word, in a list or in a sentence, opens a small card beside it, which leaves with the pointer: everything that the word can mean, the form it has in that sentence, how else it is written or read, its kanji, each with a way to its window, and a link to everything about it. Its reading lights up under the sentence. It also shows when the keyboard reaches one of its kanji. The words that head the verbs, the adjectives and the adverbs have none.
- On a touch screen, with the same box ticked, pressing a word opens the same in a window, where it is written stroke by stroke. A kanji with a window of its own opens that one. The card and its data are only downloaded when the box is ticked or, on later visits, the first time they are needed.
- The translations of the sentences are hidden as sand, to guess them first. The eye shows them, and they hide again with the next kanji.
- The speaker plays the audio, one recording at a time. The words of the 80 kanji have it, and so do all the sentences except those of the notes. It is all generated speech, **not yet reviewed by a native speaker**; nothing downloads until it is played.

### Difficulty

- Every kanji, word, entry and sentence is easy, medium or hard: one green dot, two amber or three red. Kana has no levels.
- One drop-down filters every section, the sheet of the search and the sentences of each kanji. The four forms of a verb or an adjective are never split.
- A row of the home page takes the level of its hardest entry, and is only easy if all four are. «Sin completar» gathers the rows with something unrated and nothing medium or hard; it only shows when there are any.

### Themes, keyboard and accessibility

- The light and dark themes follow the system until the button in the header overrides it. The full-screen views have it too, except on phones.
- What is studied has a contrast of 7:1 (WCAG AAA) and the rest of the text, 4.5:1 (AA). A system that asks for more contrast gets it, and one that asks for less motion gets no animations.
- `/` goes to the search, ↑ and ↓ go through its results, Enter opens the one picked, ← and → step between kanji in full screen, and Escape clears the search or closes what is open.
- The «?» button opens a help window with all of this, the sources and the credits.

### Account

- «Acceder», in the header, opens a page of its own to sign up or in with Google, see the profile and sign out. The way back returns to the same view.
- It is optional: everything else works the same without it, and the code that signs in is only downloaded to use it. In production it is off (`src/auth/public-config.json`) until the list in [docs/LOGIN.md](docs/LOGIN.md) is complete.

### Addresses and storage

Everything that changes the view is in the address, so any view can be shared or bookmarked:

| Parameter | Example | What it sets |
| --- | --- | --- |
| `section` | `?section=verbs` | `counters`, `verbs`, `modifiers`, `vocabulary` or `kana`; without it, the kanji |
| `q` | `?q=agua` | The search |
| `difficulty` | `?difficulty=easy` | The level, which is also remembered |
| `group` | `?section=counters&group=objects` | The category of a section, from its drop-down |
| `mode` | `?section=vocabulary&mode=flashcards` | Flashcards, also remembered |
| `kanji` | `?kanji=水` | The kanji open in full screen |
| `word` | `?word=verb-tabemasu` | The view with everything about an entry. With `kanji` too, the last one is on top |

`?view=account` is the account, with the address to go back to in `returnTo`.

The browser stores only the theme, the difficulty, the flashcard mode and whether the help with the words is on; with an account, also its session, for up to seven days.

## How it is built

- The JSON files in `public/` are the only source of the content: `collection.json` for the 80 kanji and their words, and `content/` for the rest. The browser reads them as they are, and the bundle has no copy of them. `npm run check:content` rejects invalid content before it is published.
- Each kanji and word of the collection has a stable ID (`kanji:一`, `word:一年生`), whatever rows it is in, and so does every entry of the other sections (`verb-tabemasu`). They are meant for a future quiz, which does not exist yet; `src/lib/study-catalog.ts` lists those of the collection.
- The fonts are served by the site, and contain only the characters it uses.

## Publish it

Pushing to `main` runs every check and publishes the site on GitHub Pages ([deploy.yml](.github/workflows/deploy.yml)); it can also be run from the Actions tab. Pull requests run the same checks without publishing ([validate.yml](.github/workflows/validate.yml)). In a new repository, first select **GitHub Actions** as the source in **Settings → Pages**.

GitHub Pages caches files for 10 minutes, so a visitor may see the previous version for that long.

Any other static host works too, at the root of a domain or in a subdirectory, though the account only works at the address in `src/auth/public-config.json`: upload the contents of `dist/`, with no routes or rewrite rules. Serve `index.html`, `collection.json` and `content/` with `Cache-Control: no-cache`; the files in `assets/` have a hash in their name and can be cached forever.

## Credits

- **Kanji meanings and readings:** [KANJIDIC2](https://www.edrdg.org/wiki/KANJIDIC_Project.html), by EDRDG and Jim Breen (CC BY-SA 4.0). See [its credits](public/data/CREDITS.txt).
- **Stroke order:** [KanjiVG](https://kanjivg.tagaini.net/), by Ulrich Apel (CC BY-SA 3.0). See [its credits](public/strokes/CREDITS.txt).
- **Audio:** AivisSpeech: morioki (ACML 1.0). See [its credits](public/audio/CREDITS.txt).

Keep the credit files when publishing the site: the licenses require it.
