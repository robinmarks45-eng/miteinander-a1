# Miteinander A1 · Wortschatz

Vocabulary web app built on **Miteinander! A1.1 + A1.2 (Lektion 1–16)** Lernwortschatz, with gap-filling A1 words (Goethe A1 list / other A1 coursebooks), Burmese meanings, English translation of every example sentence.

- **1,251 entries** — 1,050 from the Miteinander Lernwortschatz, 201 marked `Ergänzung`
- Grouped by Miteinander chapter (Start, L1–L16), sorted by corpus frequency (wordfreq) by default
- Each word: article (colour-coded der/die/das), plural / verb forms, full Präsens table + Perfekt, IPA (espeak-ng), 🔊 TTS, Burmese + English meaning, book example sentence, auto grammar rules, mnemonic, word family, associations
- Modes: **Liste**, **Karteikarten** (Leitner spaced repetition, progress in localStorage), **der · die · das** article drill

### v3.9 — search finds the word
- Typing in the search box now looks in **every lesson**, even when a lesson is open (before, it searched only the open lesson, so *Haus* was not found from L3). Hits from other lessons carry their lesson tag (L11 …).
- Results are **ranked**: the German word itself → word starting with the query → part of a compound → exact English / Burmese meaning → word in a meaning → forms, word family, own note. Before, every word whose meaning or *word family* contained the query matched and the list stayed in frequency order, so *Haus* put *zu Hause, die Frau, hoch …* first.
- Example sentences (DE / EN / မြန်မာ) are searched only when nothing else matches; the count line says so.
- `ß` is kept: *essen* no longer finds *schließen* / *Schlüssel*, while *strasse* and *gross* still find *Straße* and *groß*. Leading *to / a / the* is ignored (*to eat*); Burmese *-တယ်/-သည်* endings are ignored when comparing meanings (*စား* → essen first).
- Smoke test: 13 new search checks (`tools/smoke_test.js`, 70 checks).

### v3.8 — Burmese example translations, IPA for all words
- Every one of the 1,713 example sentences now has a Burmese translation (`data/examples_my.tsv`, written for this app, not machine translation). Settings → *Beispiel ဘာသာပြန်*: မြန်မာ + English (default), မြန်မာ only, or English only. Shown in the list (Full view), word sheet, flashcards and the cloze / Satz drills.
- IPA for the 540 📖 words (espeak-ng). `build.py` now keeps every IPA already in `words.json` and writes German *a* (espeak's newer ɑ → a).

### v3.7 — example sentences for the 📖 words, re-check
- Every 📖 word now has an A1 example sentence with English translation (own sentences, many built on the exercise wording the book uses, e.g. „Ergänzen Sie die Sätze.“).
- Re-checked each 📖 word against its lesson's pages: 24 false hits from OCR/lemmatizing removed (e.g. die Kuh ← „kühlen“, der Brauch ← „braucht“, rudern ← „Bruder“, die Maus = a surname), statt → statt·finden, 7 words moved to the lesson where they first appear; now 540 📖 words.

### v3.6 — words from the lesson texts & exercises, per-lesson review
- **564 new words (📖)** (540 after the v3.7 re-check) that the lessons use in their texts, dialogues and exercise instructions but that are not in the Lernwortschatz (e.g. ergänzen, markieren, der Zettel, die Aussprache, nämlich, eigentlich). Each one sits in the lesson where it first appears; filter them with *Quelle → 📖 Lektion text / Übung*. They have German, plural/verb forms, English and Burmese.
- **↩ Earlier words in this lesson:** pick a lesson and press *↩ ရှေ့ Lektion က စကားလုံး N ခု* to list, after the lesson's own words, every word from earlier lessons that this lesson's pages use again, tagged with where it was first taught (↩ L3). Flashcards and drills use the same list.
- The word sheet shows every lesson whose pages use the word (📖 L1, L4, L9 …).
- `tools/book_index.py BOOKDIR` builds `data/book_tokens.json` (word list per lesson, no book text) from `pdftotext -layout` output of the chapter PDFs; `build.py` turns it into `seen`. Lines starting with `*` in `data/chNN.txt` are text/exercise words (`src: text`).
- Limits: L9–16 PDFs are OCR scans, so a few words there can be missed or mis-matched; proper names, city names and transparent number/day compounds (zweihundert, Montagabend) were left out on purpose.

### v3.5 — sentences, Goethe Schreiben, two-device sync
- **Üben → 🧩 Sätze** (built from the 1,250 book/example sentences, no new data needed):
  - **Satzbau** — tap the word tiles into the right order (Verb position 2, W-/Ja-Nein-Frage, Satzklammer); English + Burmese shown as the prompt; "my order is also right" override for valid alternatives
  - **Artikel + Kasus** — *Das ist ___ X* / *Ich finde ___ X gut* / *Was ist mit ___ X?* → der · die · das · den · dem, with the rule in Burmese; n-Deklination nouns use the declined form (*den Kollegen*)
  - **Satz-Diktat** — listen to the whole sentence and type it (punctuation not graded, Groß/klein + Umlaut follow the strict toggles), character diff on mistakes
- **📝 Goethe A1 Schreiben** (`schreiben.json`): Teil 1 — 6 Formular tasks with auto-check; Teil 2 — 8 short-message tasks (Arbeit/Arzt/Wohnung/Einladung …) with a checklist (Anrede, the 3 points, Gruß, ~30 words, Sie/du) and a model answer; drafts auto-save. The checklist only looks for keywords — grammar is compared with the model by yourself
- **Settings:** 📤 Share backup (Telegram/AirDrop/WhatsApp via the phone's share sheet), ♻ **Merge** restore (combine progress from two phones instead of overwriting), 📅 daily reminder as a calendar event (.ics, no server/push needed)

### v3.4 — checked against the book
- Every chapter's Lernwortschatz (Start, L1–16, KB pp. 204–222 of A1.1 and A1.2) compared with the app (`tools/check_book.py`): all chapter words were already in, all 538 checkable noun genders match
- **Start** is book vocabulary, not Ergänzung: greetings, Wie bitte?, danke, numbers 0–13, colours now count as Miteinander; added what was missing: *Mein Name ist …, Ich bin …, Ich komme aus …, Und du?, der Name*, the 11 countries (Spanien … die Slowakei, die USA) and 14–19
- Book spelling/forms: *Tschüs* (progress kept), *das Picknick, -e* → Picknicke, *der Stock, -* → Stock; *billig* moved to L11 (book) from L6 Ergänzung
- Burmese fix: *orange* — die Orange is လိမ္မော်သီး, not ဖရဲ

### v3.3 — fixes & study flow
- **Fixed data:** `war (sein)` / `hatte (haben)` showed a broken Präsens table (*du wast, er wat*) → now a proper Präteritum table; wrong grammar notes removed (*gehen/geben* are not "untrennbar ge-"; *werden, halten, (ein)laden, möchten* don't follow the "-ten/-den → du arbeitest" rule). `build.py` fixed so a rebuild keeps them right
- **Karten: New words / day** (Settings, default 20): due reviews first, then at most N new words per day in the list's sort order (Buch-Reihenfolge works); "+10 new words" when you want more. Stops reviews from piling up
- **Phone Back button** closes the word sheet / leaves a drill instead of closing the app
- **Search ignores umlauts:** `mude`, `muede` and `müde` all find *müde*
- **Days are local days:** streak and 14-day chart used UTC, so a review at 00:30 in Germany counted for the previous day
- **Backup safety:** last backup date in Settings, reminder (Fortschritt + one toast a day) if 30+ words have progress and no backup for 14 days; asks the browser for persistent storage; restore validates the file
- Older phones (iOS Safari < 17.5, Chrome < 123) lost all colours because of CSS `light-dark()` → fallback added
- Offline: service worker falls back to the cached copy after 3.5 s on a weak connection instead of hanging
- `build.py` runs without espeak-ng (keeps existing IPA); `tools/smoke_test.js` = jsdom smoke test

### v3 — Schreiben (spelling lab)
- **Üben → ✍ Schreiben**: Bedeutung → Schreiben, Diktat, Lückentext, Plural, Perfekt — all typed and **strict** (Groß/klein, ä/ö/ü/ß; `ae` for `ä` counts as a mistake). Toggles for strict case / umlaut / article / retry
- **Re-test:** a missed word comes back 4 questions later with the answer hidden (retrieval, not copying); summary shows first-try score and re-test score separately
- Character diff of your answer vs. the correct spelling; mistake type detected (article missing/wrong, Groß/klein, Umlaut/ß, ie↔ei, Doppelkonsonant — two types at once when both apply); **retry until correct**; 3-level hint; "my answer was right" override
- **Separate spelling SRS track** (`sb`/`sd`/`se` per word) — flashcards and der/die/das clicks no longer count as "can spell it"; article drill keeps its own score (`ae`/`aok`)
- Fortschritt: spelling KPIs, personal mistake-type chart, ✍ per chapter; Liste: ✍ tags + status filters *Schreiben due / Spelling weak / Artikel weak*; detail sheet: "✍ ရေးကြည့်မယ်"
- L15 p. 220 words added (Norden/Süden/Osten/Westen, Technik, Kursleiter/in, Leiter/in, herunterladen, Smartphone, installieren, selbst, Daten, sicher, speichern, perfekt, schneiden); `build.py` now keeps existing ids stable so saved progress survives rebuilds; IPA fix for /ʊɐ/; von, da, die Schweiz, Österreich, bezahlen, das Feuer moved from Ergänzung (L1/L6/L11) to L15 Lernwortschatz with S. 220 examples — ids kept
- Theme (Auto / Light / Dark), header pill shows Karten + ✍ due and opens Üben; keyboard: Enter = check/next, Ctrl+Space = replay (Diktat), Ctrl+H = hint, 1–3 der/die/das, 1–4 Hören

### v2 features
- **Liste** — 🔊 on every row, ★ star, Compact/Full view (Full shows example + English), A−/A+ text size, status tags (✓ known · … learning · weak)
- **Word detail sheet** — ← Back / Next →, swipe left/right, ←/→ keys, 🔊 Listen + 🐢 Slow, Präsens + Perfekt table, example with English, grammar, mnemonic, Wortfamilie, status buttons (New / Studied / Known / Weak), personal notes (auto-save)
- **Karten** — Leitner spaced repetition, DE→MY or MY→DE, Undo, ⓘ details, auto-play option
- **Üben** — 4 drills: Meaning → Deutsch (typing, umlaut keys, accepts ae/oe/ue), Hören → Bedeutung, Lückentext (cloze), der·die·das; weak/due words first; review list of mistakes
- **Fortschritt** — known/learning/due/weak/streak, 14-day activity, per-chapter bars
- **Settings** — German voice picker, speech rate, auto-play, IPA toggle, backup copy/download/restore, reset
- Filters: chapter, search (DE/EN/MY + your notes), frequency/book/A–Z sort, Wortart + der/die/das, source, status (new/learning/known/weak/★)
- **PWA** — installable to home screen, works offline after first visit (GitHub Pages)

## Run
Static site — GitHub Pages or any static server (`python3 -m http.server`). `index.html` loads `app.js`, `styles.css`, `words.json`.

## Edit data
Source lines live in `data/chNN.txt` (`pos|de|forms|en|my|example|mnemonic|family|assoc`, `+` prefix = Ergänzung); English example translations in `data/examples_en.tsv`. Rebuild:
```
pip install wordfreq && apt install espeak-ng
python3 tools/build.py
```
