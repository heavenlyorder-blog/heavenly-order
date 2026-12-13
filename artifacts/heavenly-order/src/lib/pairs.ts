export interface PairColors {
  color: string;
  tint: string;
}

const PAIRS_LIGHT: Record<string, PairColors> = {
  A: { color: "#2B6468", tint: "#E3EEEC" },
  B: { color: "#8A6420", tint: "#F3EBDA" },
  C: { color: "#6E4A73", tint: "#EEE6EF" },
  D: { color: "#33598C", tint: "#E4EAF3" },
  E: { color: "#97462F", tint: "#F4E6E1" },
  F: { color: "#4E6B2F", tint: "#E8EEDF" },
  G: { color: "#565B94", tint: "#E7E8F3" },
  H: { color: "#8C3B5E", tint: "#F4E4EB" },
  I: { color: "#2F6B57", tint: "#E0EDE7" },
  J: { color: "#7A5A1E", tint: "#F1E9D6" },
};

const PAIRS_DARK: Record<string, PairColors> = {
  A: { color: "#79B9BC", tint: "#1E3335" },
  B: { color: "#D6AC5E", tint: "#382E1B" },
  C: { color: "#BF95C5", tint: "#342837" },
  D: { color: "#88AADB", tint: "#1D2939" },
  E: { color: "#E0937A", tint: "#3B251F" },
  F: { color: "#A0BF79", tint: "#27301F" },
  G: { color: "#A7ACDB", tint: "#292B3D" },
  H: { color: "#D18AA8", tint: "#38232D" },
  I: { color: "#79B7A0", tint: "#20332C" },
  J: { color: "#D0AC65", tint: "#362A18" },
};

export function pairColor(pair: string | null, dark = false): PairColors {
  const firstLetter = (pair || "").trim().match(/[A-Z]/iu)?.[0]?.toUpperCase();
  const pairIndex = firstLetter ? firstLetter.charCodeAt(0) - 65 : -1;
  const key =
    pairIndex >= 0
      ? String.fromCharCode(65 + (pairIndex % 10))
      : "";
  const map = dark ? PAIRS_DARK : PAIRS_LIGHT;
  return (
    map[key] ??
    (dark
      ? { color: "#A89F8F", tint: "#2C2823" }
      : { color: "#5E574B", tint: "#EDE6D8" })
  );
}

export const HO_THEME = {
  light: {
    "--ho-bg": "#F6F2EA",
    "--ho-card": "#FFFDF8",
    "--ho-ink": "#23201B",
    "--ho-text": "#2E2A24",
    "--ho-muted": "#5E574B",
    "--ho-line": "#E4DCCB",
    "--ho-line2": "#D9D0BF",
    "--ho-well": "#EDE6D8",
    "--ho-on-accent": "#FFFFFF",
    "--ho-link": "#2B6468",
    "--ho-player": "#23201B",
    "--ho-player-ink": "#FFFDF8",
    "--ho-player-sub": "#D8C9A8",
  },
  dark: {
    "--ho-bg": "#161411",
    "--ho-card": "#211E1A",
    "--ho-ink": "#EDE6D8",
    "--ho-text": "#DDD5C6",
    "--ho-muted": "#A89F8F",
    "--ho-line": "#38332C",
    "--ho-line2": "#4A443B",
    "--ho-well": "#2C2823",
    "--ho-on-accent": "#161411",
    "--ho-link": "#8CC3C6",
    "--ho-player": "#2E2A24",
    "--ho-player-ink": "#EDE6D8",
    "--ho-player-sub": "#C2B38F",
  },
} as const;

export function formatAyahRange(from: number, to: number): string {
  return from === to ? `Āyah ${from}` : `Āyāt ${from}–${to}`;
}

interface SectionRangeParts {
  from: number;
  to: number;
  words?: number[];
  startWord?: number;
  endWord?: number;
}

export function formatSectionAyahRange(
  sections: SectionRangeParts[],
  sectionIndex: number,
): string {
  const section = sections[sectionIndex];
  if (!section) return "";

  const partsByAyah = new Map<number, Map<number, number>>();
  const addPart = (ayah: number, index: number, wordPosition: number) => {
    const parts = partsByAyah.get(ayah) ?? new Map<number, number>();
    const previousPosition = parts.get(index);
    parts.set(
      index,
      previousPosition === undefined
        ? wordPosition
        : Math.min(previousPosition, wordPosition),
    );
    partsByAyah.set(ayah, parts);
  };

  sections.forEach((part, index) => {
    if (part.words && part.from === part.to) {
      addPart(part.from, index, part.words[0]);
    }
    if (part.startWord !== undefined) {
      addPart(part.from, index, part.startWord);
    }
    if (part.endWord !== undefined) {
      addPart(
        part.to,
        index,
        part.from === part.to && part.startWord !== undefined
          ? part.startWord
          : 1,
      );
    }
  });

  const suffixAt = (ayah: number): string => {
    const parts = partsByAyah.get(ayah);
    if (!parts) return "";
    const orderedIndices = [...parts.entries()]
      .sort(
        ([leftIndex, leftPosition], [rightIndex, rightPosition]) =>
          leftPosition - rightPosition || leftIndex - rightIndex,
      )
      .map(([index]) => index);
    const partIndex = orderedIndices.indexOf(sectionIndex);
    return partIndex < 0 ? "" : String.fromCharCode(97 + partIndex);
  };

  const startSuffix = section.startWord !== undefined
    ? suffixAt(section.from)
    : "";
  const endSuffix =
    section.endWord !== undefined ||
    (section.words !== undefined && section.from === section.to)
      ? suffixAt(section.to)
      : "";

  if (section.from === section.to) {
    return `Āyah ${section.from}${endSuffix || startSuffix}`;
  }
  return `Āyāt ${section.from}${startSuffix}–${section.to}${endSuffix}`;
}
