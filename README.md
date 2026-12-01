# Miteinander A1 · Wortschatz

Vocabulary web app built on **Miteinander! A1.1 + A1.2 (Lektion 1–16)** Lernwortschatz, with gap-filling A1 words (Goethe A1 list / other A1 coursebooks), Burmese meanings, English translation of every example sentence.

- **1,212 entries** — 969 from the Miteinander Lernwortschatz, 243 marked `Ergänzung`
- Grouped by Miteinander chapter (Start, L1–L16), sorted by corpus frequency (wordfreq) by default
- Each word: article (colour-coded der/die/das), plural / verb forms, full Präsens table + Perfekt, IPA (espeak-ng), 🔊 TTS, Burmese + English meaning, book example sentence, auto grammar rules, mnemonic, word family, associations
- Modes: **Liste**, **Karteikarten** (Leitner spaced repetition, progress in localStorage), **der · die · das** article drill

## Run
Static site — open via GitHub Pages or any static server (`python3 -m http.server`). `index.html` fetches `words.json`.

## Edit data
Source lines live in `data/chNN.txt` (`pos|de|forms|en|my|example|mnemonic|family|assoc`, `+` prefix = Ergänzung). Rebuild:
```
pip install wordfreq && apt install espeak-ng
python3 tools/build.py
```
