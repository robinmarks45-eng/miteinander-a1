# Miteinander A1 · Wortschatz

Vocabulary web app built on **Miteinander! A1.1 + A1.2 (Lektion 1–16)** Lernwortschatz, with gap-filling A1 words (Goethe A1 list / other A1 coursebooks), Burmese meanings, English translation of every example sentence.

- **1,212 entries** — 969 from the Miteinander Lernwortschatz, 243 marked `Ergänzung`
- Grouped by Miteinander chapter (Start, L1–L16), sorted by corpus frequency (wordfreq) by default
- Each word: article (colour-coded der/die/das), plural / verb forms, full Präsens table + Perfekt, IPA (espeak-ng), 🔊 TTS, Burmese + English meaning, book example sentence, auto grammar rules, mnemonic, word family, associations
- Modes: **Liste**, **Karteikarten** (Leitner spaced repetition, progress in localStorage), **der · die · das** article drill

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
