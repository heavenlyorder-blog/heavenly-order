import { Router, type IRouter } from "express";
import {
  fetchSurahVerses,
  fetchSurahChapterMetadata,
  searchQuranContent,
  type LiveAyahText,
} from "../lib/quran-foundation";
import { listAvailableSurahs, loadSurahData } from "../lib/surah-loader";

const router: IRouter = Router();

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

export interface SearchLocalHit {
  surah: number;
  ayah: number;
  surahName: string;
  ref: string;
  sectionLabel: string;
  sectionPair: string;
  sectionTitle: string;
  isArabic: boolean;
  segments: HighlightSegment[];
  translation?: string;
}

export interface SearchExternalHit {
  surah: number;
  ayah: number;
  verseKey: string;
  href: string;
  isArabic: boolean;
  segments: HighlightSegment[];
}

// Short in-memory cache of live Sahih International verses for on-site sūrahs
// (refreshed every 30 minutes, never persisted to disk or database).
const VERSE_CACHE_TTL_MS = 1000 * 60 * 30;
const surahVerseCache = new Map<
  number,
  { ayahs: LiveAyahText[]; fetchedAt: number }
>();

async function getOnSiteSurahVerses(
  surahNumber: number,
): Promise<LiveAyahText[]> {
  const cached = surahVerseCache.get(surahNumber);
  if (cached && Date.now() - cached.fetchedAt < VERSE_CACHE_TTL_MS) {
    return cached.ayahs;
  }
  const ayahs = await fetchSurahVerses(surahNumber);
  surahVerseCache.set(surahNumber, { ayahs, fetchedAt: Date.now() });
  return ayahs;
}

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

// Strip Arabic tashkīl / diacritics and normalize alif/hamza/yāʾ variants for matching
function normalizeArabic(raw: string): string {
  return raw
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

function highlightArabicInText(
  arabicText: string,
  query: string,
): HighlightSegment[] {
  const normQuery = normalizeArabic(query);
  if (!normQuery) return [{ text: arabicText, highlight: false }];

  // Walk the original string building a map from normalized char index -> original char index
  const normChars: string[] = [];
  const origStartIdx: number[] = [];
  const diacriticRe = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;

  for (let i = 0; i < arabicText.length; i++) {
    const ch = arabicText[i];
    if (diacriticRe.test(ch)) continue;
    let normCh = ch;
    if ("أإآٱ".includes(ch)) normCh = "ا";
    else if (ch === "ى") normCh = "ي";
    else if (ch === "ة") normCh = "ه";
    normChars.push(normCh);
    origStartIdx.push(i);
  }

  const normText = normChars.join("");
  const matchIdx = normText.indexOf(normQuery);
  if (matchIdx === -1) {
    return [{ text: arabicText, highlight: false }];
  }

  const startOrig = origStartIdx[matchIdx];
  const lastNormIdx = matchIdx + normQuery.length - 1;
  let endOrig = origStartIdx[lastNormIdx] + 1;
  // Include trailing diacritics attached to the last matched letter
  while (endOrig < arabicText.length && diacriticRe.test(arabicText[endOrig])) {
    endOrig++;
  }

  const segments: HighlightSegment[] = [];
  if (startOrig > 0) {
    segments.push({ text: arabicText.slice(0, startOrig), highlight: false });
  }
  segments.push({ text: arabicText.slice(startOrig, endOrig), highlight: true });
  if (endOrig < arabicText.length) {
    segments.push({ text: arabicText.slice(endOrig), highlight: false });
  }
  return segments;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ");
}

function parseEmHighlightedText(raw: string): HighlightSegment[] {
  // Strip footnotes / non-em tags safely while preserving <em>...</em>
  const cleaned = raw
    .replace(/<sup[^>]*>.*?<\/sup>/gi, "")
    .replace(/<(?!\/?em\b)[^>]+>/gi, "");

  const segments: HighlightSegment[] = [];
  const regex = /<em>([\s\S]*?)<\/em>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      const pre = decodeHtmlEntities(cleaned.slice(lastIndex, match.index));
      if (pre) segments.push({ text: pre, highlight: false });
    }
    const mid = decodeHtmlEntities(match[1]);
    if (mid) segments.push({ text: mid, highlight: true });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < cleaned.length) {
    const tail = decodeHtmlEntities(cleaned.slice(lastIndex));
    if (tail) segments.push({ text: tail, highlight: false });
  }

  return segments.length > 0
    ? segments
    : [{ text: decodeHtmlEntities(cleaned).trim(), highlight: false }];
}

function highlightQueryInText(
  text: string,
  query: string,
): HighlightSegment[] {
  const q = query.trim();
  if (!q) return [{ text, highlight: false }];

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const fullRegex = new RegExp(`(${escaped})`, "gi");
  if (fullRegex.test(text)) {
    fullRegex.lastIndex = 0;
    const parts = text.split(fullRegex).filter((p) => p.length > 0);
    return parts.map((p) => ({
      text: p,
      highlight: p.toLowerCase() === q.toLowerCase(),
    }));
  }

  // Multi-word fallback: highlight individual query words >= 2 chars
  const words = q
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((w) => w.length >= 2);
  if (words.length === 0) return [{ text, highlight: false }];

  const wordRegex = new RegExp(
    `(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "gi",
  );
  const parts = text.split(wordRegex).filter((p) => p.length > 0);
  const lowerWords = new Set(words.map((w) => w.toLowerCase()));
  return parts.map((p) => ({
    text: p,
    highlight: lowerWords.has(p.toLowerCase()),
  }));
}

// Lightweight catalog of on-site sūrahs & their section ranges (no Quran text)
// so client-side āyah reference navigation works instantaneously on every page.
router.get("/search/catalog", async (req, res): Promise<void> => {
  try {
    const metadata = await fetchSurahChapterMetadata();
    const surahs = listAvailableSurahs(metadata).map((summary) => {
      const data = loadSurahData(summary.surah);
      return {
        surah: summary.surah,
        name: summary.name,
        englishName: summary.englishName,
        ayahCount: summary.ayahCount,
        readings: (data?.readings ?? []).map((reading) => ({
          id: reading.id,
          label: reading.label,
          sections: reading.sections.map((section) => ({
            label: section.label,
            pair: section.pair,
            title: section.title,
            from: section.from,
            to: section.to,
          })),
        })),
      };
    });
    res.json({ surahs });
  } catch (err) {
    req.log.error({ err }, "Failed to load sūrah search catalog");
    res.status(502).json({
      error: "Could not load the sūrah list right now. Please try again shortly.",
    });
  }
});

// POST /api/search — uses POST body so search terms never appear in URLs or logs.
router.post("/search", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");

  const rawQuery =
    typeof req.body?.query === "string" ? req.body.query.trim() : "";
  if (rawQuery.length < 2 || rawQuery.length > 200) {
    res.json({ local: [], external: [] });
    return;
  }

  const readingBySurah: Record<string, string> =
    req.body?.readingBySurah && typeof req.body.readingBySurah === "object"
      ? (req.body.readingBySurah as Record<string, string>)
      : {};

  const isArabicQuery = containsArabic(rawQuery);
  const normArabicQuery = isArabicQuery ? normalizeArabic(rawQuery) : "";
  const lowerQuery = rawQuery.toLowerCase();

  try {
    const metadata = await fetchSurahChapterMetadata();
    const available = listAvailableSurahs(metadata);
    const availableByNumber = new Map(available.map((item) => [item.surah, item]));
    const onSiteNumbers = new Set(availableByNumber.keys());
    const rawQfHits = await searchQuranContent(rawQuery, 30);

    // Filter out Quran Foundation's unhighlighted semantic fallback guesses
    // (e.g. unrelated English verses appended after Arabic keyword matches).
    const qfHits = rawQfHits.filter((hit) => {
      if (isArabicQuery) {
        return hit.isArabic && hit.hasHighlight;
      }
      return hit.hasHighlight;
    });

    const candidateNumbers = [
      ...new Set(
        qfHits
          .filter((hit) => onSiteNumbers.has(hit.surah))
          .map((hit) => hit.surah),
      ),
    ];
    const onSiteVerseLists = await Promise.all(
      candidateNumbers.map((surah) =>
        getOnSiteSurahVerses(surah).then((ayahs) => ({ surah, ayahs })),
      ),
    );

    const qfHitByKey = new Map(qfHits.map((h) => [h.verseKey, h]));

    const onSiteVerseMap = new Map<number, Map<number, LiveAyahText>>();
    for (const entry of onSiteVerseLists) {
      const m = new Map<number, LiveAyahText>();
      for (const a of entry.ayahs) m.set(a.number, a);
      onSiteVerseMap.set(entry.surah, m);
    }

    // Build On Heavenly Order hits
    const localSeen = new Set<string>();
    const local: SearchLocalHit[] = [];

    const addLocalHit = (surahNum: number, ayahNum: number) => {
      const key = `${surahNum}:${ayahNum}`;
      if (localSeen.has(key)) return;
      const surahData = loadSurahData(surahNum);
      const surahMeta = availableByNumber.get(surahNum);
      const ayahObj = onSiteVerseMap.get(surahNum)?.get(ayahNum);
      if (!surahMeta || !ayahObj) return;

      const selectedReadingId = readingBySurah[String(surahNum)];
      const reading = surahData?.readings.find(
        (r) => r.id === selectedReadingId,
      ) ?? surahData?.readings[0];
      const sec = reading?.sections.find(
        (s) => ayahNum >= s.from && ayahNum <= s.to,
      );
      const isPreface =
        !sec && surahData?.preface && surahData.preface.ayah === ayahNum;
      if (!sec && !isPreface && surahData) return;

      const sectionLabel = sec
        ? sec.label
        : isPreface
          ? surahData?.preface?.label || "Preface"
          : "";
      const sectionPair = sec
        ? (sec.pair ?? sec.label)
        : isPreface
          ? "A"
          : "";
      const sectionTitle = sec
        ? sec.title
        : isPreface
          ? surahData?.preface?.label || "Basmalah"
          : "";

      localSeen.add(key);

      if (isArabicQuery) {
        const qfHit = qfHitByKey.get(key);
        const arabicSegments =
          qfHit && qfHit.isArabic && qfHit.hasHighlight
            ? parseEmHighlightedText(qfHit.highlightedText)
            : highlightArabicInText(ayahObj.arabic, rawQuery);

        local.push({
          surah: surahNum,
          ayah: ayahNum,
          surahName: surahMeta.name,
          ref: `${surahMeta.name} ${surahNum}:${ayahNum}`,
          sectionLabel,
          sectionPair,
          sectionTitle,
          isArabic: true,
          segments: arabicSegments,
          translation: ayahObj.translation,
        });
      } else {
        local.push({
          surah: surahNum,
          ayah: ayahNum,
          surahName: surahMeta.name,
          ref: `${surahMeta.name} ${surahNum}:${ayahNum}`,
          sectionLabel,
          sectionPair,
          sectionTitle,
          isArabic: false,
          segments: highlightQueryInText(ayahObj.translation, rawQuery),
        });
      }
    };

    // 1) Direct matches in live verses for on-site sūrahs
    for (const entry of onSiteVerseLists) {
      for (const ayah of entry.ayahs) {
        if (isArabicQuery) {
          if (
            normArabicQuery.length >= 2 &&
            normalizeArabic(ayah.arabic).includes(normArabicQuery)
          ) {
            addLocalHit(entry.surah, ayah.number);
          }
        } else if (ayah.translation.toLowerCase().includes(lowerQuery)) {
          addLocalHit(entry.surah, ayah.number);
        }
      }
    }

    // 2) Also include any stemmed / morphological on-site matches returned by QF Search API
    for (const hit of qfHits) {
      if (onSiteNumbers.has(hit.surah)) {
        addLocalHit(hit.surah, hit.ayah);
      }
    }

    local.sort((a, b) => a.surah - b.surah || a.ayah - b.ayah);

    // 3) Elsewhere in the Quran — live verified matches from Quran Foundation Search API
    const externalSeen = new Set<string>();
    const external: SearchExternalHit[] = [];
    for (const hit of qfHits) {
      if (onSiteNumbers.has(hit.surah)) continue;
      if (externalSeen.has(hit.verseKey)) continue;
      externalSeen.add(hit.verseKey);

      const segments = parseEmHighlightedText(hit.highlightedText);

      external.push({
        surah: hit.surah,
        ayah: hit.ayah,
        verseKey: hit.verseKey,
        href: `https://quran.com/${hit.surah}/${hit.ayah}`,
        isArabic: hit.isArabic,
        segments,
      });

      if (external.length >= 25) break;
    }

    res.json({ local, external });
  } catch (err) {
    // Log only the error type/status — never the search query!
    req.log.error(
      { errMessage: (err as Error)?.message ?? "Search error" },
      "Failed to execute Quran Foundation search",
    );
    res.status(502).json({
      error: "Could not complete search right now.",
    });
  }
});

export default router;
