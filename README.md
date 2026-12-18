# বাংলা সাহিত্য: বাংলাদেশ ব্যাংক প্রস্তুতি

A small, mobile-friendly static site for reading the literature part of Bangla for the
Bangladesh Bank preliminary exam. No build step: plain HTML, CSS and JavaScript.

- **অধ্যায়**: chapters grouped by era (প্রাচীন, মধ্যযুগ, আধুনিক, বাংলাদেশ, বিশেষ বিষয়), with notes, works, exam facts and practice MCQs.
- **খোঁজ**: search across writers, books, characters, pen names and the revision lists.
- **কুইজ**: pick chapters, timed MCQ practice with −0.25 negative marking.
- **রিভিশন**: quick one-page lists (ছদ্মনাম, প্রথম, পত্রিকা …), including **গ্রন্থ ও লেখক (কার লেখা?)**: important book–writer pairs. That list also becomes "কার লেখা?" MCQs in কুইজ (its own chip) and in আজকের পড়া.
- **আজকের পড়া**: daily revision that follows the 30-day plan. Each day gives 20 quick MCQs: up to 10 from that day's chapter, up to 5 you got wrong before, and the rest from earlier days (or ছদ্মনাম/উপাধি/প্রথম quick facts). Scores are kept per day.
- **গল্প (গল্পে মনে রাখা)**: one short story per chapter that weaves its writers, books, characters and years into a scene, with tap-to-reveal recall questions; also shown on each chapter page.
- **কৌশল**: মনে রাখার কৌশল, short memory sentences for hard lists; also shown on each chapter page.
- **দাগ (হাইলাইট)**: on chapter, story, কৌশল and রিভিশন pages, select any text with the mouse (or long-press on a phone) and pick red, yellow, green or blue. Tap a highlight to change its colour or delete it. The দাগ tab lists every highlight by page, with a colour filter and a link back to the spot. Marking the same text again in the same colour (tap it and pick the colour, or select it again) counts a repeat mistake: it shows ×২, ×৩ … and gets darker. ↺ resets one count; the দাগ tab sorts by count, has a বারবার ভুল filter and a two-tap সব গণনা রিসেট. Saved in the browser (`bl:hl` in localStorage).
- Read progress, theme and best score are kept in the browser. Works offline after the first visit.

## Content

All text lives in two JSON files, so content can be updated without touching code.

`content/chapters.json`: an array, in reading order:

```json
{
  "id": "rabindranath",
  "era": "ancient | medieval | modern | bangladesh | topic",
  "day": 11,
  "title": "রবীন্দ্রনাথ ঠাকুর",
  "writer": "optional",
  "summary": "optional one line",
  "notes": ["…"],
  "works": [{ "type": "উপন্যাস", "items": ["গোরা"] }],
  "facts": ["…"],
  "questions": [{ "q": "…", "options": ["", "", "", ""], "answer": 1, "source": "BB AD 2026", "disputed": false, "explain": "optional" }]
}
```

`content/revision.json`: `[{ "title": "ছদ্মনাম", "items": ["বীরবল: প্রমথ চৌধুরী"] }]`

`content/bank-questions.json`: past literature MCQs from সমন্বিত সরকারি ব্যাংক (Sonali, Janata, Agrani, Rupali …) and বেসরকারি ব্যাংক exams. Same shape as a chapter question plus `"id"`, `"chapter": "<chapter id>"`, `"exam": "combined | private"` and `"ref"` (where it was found). They are added to their chapter at load time, so they appear on chapter pages, in the quiz (filter by exam) and in the daily set (up to 3 a day).

`content/mnemonics.json`: `[{ "id": "panchapandab", "chapter": "<chapter id>", "title": "…", "trick": "memory sentence", "how": "how it maps", "list": ["…"] }]`

`content/stories.json`: `[{ "id": "nazrul", "chapter": "<chapter id>", "title": "…", "story": ["paragraph", …], "recall": [{ "q": "…", "a": "…" }] }]`

`**bold**` is the only formatting understood inside strings.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Publish on GitHub Pages

Settings → Pages → Source: *Deploy from a branch* → pick the branch and `/ (root)` → Save.
The site appears at `https://<user>.github.io/Bangla_literature/`.
