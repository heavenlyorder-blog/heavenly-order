---
name: Quran text typography
description: Typeface rules for transliteration and Quranic honorific symbols in English text.
---

Render marked transliteration words as a whole in Gentium Plus Italic so modifier letters and long vowels do not fall back character by character. Render ﷺ and ﷻ in isolated, reduced-size Amiri spans so they stay adjacent to the word they follow without increasing line height.

**Why:** Font fallback made ʿayn, hamza, and long-vowel glyphs look detached or doubled, while the Quranic honorific forms were too large in English lines.

**How to apply:** When adding English translation or connection-text renderers, preserve the source characters and reuse the shared text renderers and typography classes rather than substituting punctuation or applying a font to only individual letters.
