import type { AyahText } from "@workspace/api-client-react";

export interface PartialAyahRangeItem {
  from: number;
  to: number;
  words?: number[];
  startWord?: number;
  endWord?: number;
  enStartsAt?: string | null;
}

export interface SlicedAyahText {
  arabic: string;
  translation: string;
  showEndMarker: boolean;
  /** True when an English boundary could not be matched to the translation. */
  isFallbackPart: boolean;
  /** True when showing the full English āyah because a non-default translation is active. */
  isFullAyahNote?: boolean;
}

function findPhraseIndexCaseInsensitive(haystack: string, needle: string): number {
  if (!needle) return 0;
  return haystack.toLowerCase().indexOf(needle.toLowerCase());
}

/**
 * Slices an āyah's Arabic (using Quran Foundation word-by-word positions) and
 * Sahih International English (using enStartsAt boundaries across sibling parts)
 * when a section or inner-structure part covers only part of an āyah.
 * A `startWord` item covers words startWord..end of its first āyah, then full
 * later āyāt through its `to` āyah.
 * An `endWord` item covers its full earlier āyāt, then words 1..endWord in
 * its final āyah.
 *
 * Rules:
 * - If the item has no `words` tuple, returns the full āyah with its end marker.
 * - The āyah end marker is shown ONLY on the last part of a split āyah.
 * - If an English boundary phrase cannot be found, omit English for that part
 *   and set `isFallbackPart: true` so the UI can explain why.
 */
export function sliceAyahForPart<T extends PartialAyahRangeItem>(
  allItems: T[],
  currentItem: T,
  ayah: AyahText,
  boundaryItems: PartialAyahRangeItem[] = [],
  options?: { fullAyahFallback?: boolean },
): SlicedAyahText {
  const getWordRangeForAyah = (
    item: PartialAyahRangeItem,
    ayahNumber: number,
  ): [number, number] | null => {
    if (
      item.from === ayahNumber &&
      item.to === ayahNumber &&
      Array.isArray(item.words) &&
      item.words.length >= 2
    ) {
      return [item.words[0], item.words[1]];
    }
    if (
      item.from === ayahNumber &&
      item.startWord !== undefined &&
      Number.isInteger(item.startWord) &&
      item.startWord > 0
    ) {
      return [item.startWord, Number.MAX_SAFE_INTEGER];
    }
    if (
      item.to === ayahNumber &&
      item.endWord !== undefined &&
      Number.isInteger(item.endWord) &&
      item.endWord > 0
    ) {
      return [1, item.endWord];
    }
    return null;
  };

  const wordsRange = getWordRangeForAyah(currentItem, ayah.number);
  if (!wordsRange) {
    return {
      arabic: ayah.arabic,
      translation: ayah.translation,
      showEndMarker: true,
      isFallbackPart: false,
    };
  }

  const [firstPos, lastPos] = wordsRange;

  // All items that split this āyah, including a multi-āyah item with endWord.
  const candidates: PartialAyahRangeItem[] = [...allItems, ...boundaryItems];
  const rangedCandidates = candidates.flatMap((item) => {
    const words = getWordRangeForAyah(item, ayah.number);
    return words ? [{ item, words }] : [];
  });
  const siblings = rangedCandidates
    .filter(
      (entry, index) =>
        rangedCandidates.findIndex(
          (candidate) =>
            candidate.words[0] === entry.words[0] &&
            candidate.words[1] === entry.words[1],
        ) === index,
    )
    .sort((a, b) => a.words[0] - b.words[0]);

  const currentIdx = siblings.findIndex((entry) => entry.item === currentItem);
  const nextSibling =
    currentIdx >= 0 && currentIdx < siblings.length - 1
      ? siblings[currentIdx + 1].item
      : null;

  // Arabic word-by-word slice
  let arabic = ayah.arabic;
  if (ayah.words && ayah.words.length > 0) {
    const matchedWords = ayah.words.filter(
      (w) => w.position >= firstPos && w.position <= lastPos,
    );
    if (matchedWords.length > 0) {
      arabic = matchedWords.map((w) => w.text).join(" ");
    }
  }

  // Show the āyah number marker ONLY after the last part of the āyah
  const showEndMarker = nextSibling === null;

  // When a non-Sahih translation is active, enStartsAt phrases won't match its
  // wording. Show the full āyah in the chosen translation with a brief note.
  if (options?.fullAyahFallback) {
    return {
      arabic,
      translation: ayah.translation,
      showEndMarker: true,
      isFallbackPart: false,
      isFullAyahNote: true,
    };
  }

  // Some Arabic word splits cannot be mirrored in English word order. Keep the
  // Arabic split, but show the full English translation only on the final part.
  if (currentItem.enStartsAt === null) {
    return {
      arabic,
      translation: nextSibling ? "" : ayah.translation,
      showEndMarker,
      isFallbackPart: false,
    };
  }

  // English slice using enStartsAt -> nextSibling.enStartsAt
  const fullEn = ayah.translation;
  const isFinalPartialAyah =
    currentItem.from < currentItem.to &&
    currentItem.to === ayah.number &&
    currentItem.endWord !== undefined;
  const startPhrase = isFinalPartialAyah ? "" : (currentItem.enStartsAt ?? "");
  const wordCount = ayah.words?.filter((word) => word.position > 0).length ?? 0;
  let translation = fullEn;
  let englishFallback = false;

  const startIdx =
    startPhrase === ""
      ? 0
      : findPhraseIndexCaseInsensitive(fullEn, startPhrase);

  if (startIdx === -1) {
    englishFallback = true;
  } else if (nextSibling) {
    const nextPhrase = nextSibling.enStartsAt ?? "";
    if (!nextPhrase) {
      englishFallback = true;
    } else {
      const searchFrom =
        startIdx + (startPhrase ? Math.max(1, startPhrase.length) : 0);
      const relEnd = findPhraseIndexCaseInsensitive(
        fullEn.slice(searchFrom),
        nextPhrase,
      );
      if (relEnd === -1) {
        englishFallback = true;
      } else {
        translation = fullEn.slice(startIdx, searchFrom + relEnd).trimEnd();
      }
    }
  } else if (
    startPhrase ||
    (firstPos === 1 && (wordCount === 0 || lastPos >= wordCount))
  ) {
    translation = fullEn.slice(startIdx).trim();
  } else {
    englishFallback = true;
  }

  if (englishFallback) {
    translation = "";
  }

  return {
    arabic,
    translation,
    showEndMarker,
    // This flag appears beside English, so only warn when the English fallback
    // returned the complete āyah instead of the configured segment.
    isFallbackPart: englishFallback,
  };
}
