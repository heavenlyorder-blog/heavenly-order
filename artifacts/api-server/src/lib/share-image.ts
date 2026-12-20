import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { create as createFont } from "fontkit";
import { Resvg } from "@resvg/resvg-js";
import type { Font } from "fontkit";
import type { SurahReadingData, SurahSectionData } from "./surah-loader";
import type {
  ResolvedShareLevel,
  ResolvedShareSection,
  ResolvedShareView,
} from "./structure-level-resolver";

const IMAGE_WIDTH = 1080;
const STANDARD_IMAGE_HEIGHT = 1350;
const TALL_IMAGE_HEIGHT = 1920;
const CONTENT_X = 124;
const CONTENT_WIDTH = 832;
const INK = "#23201B";
const MUTED = "#6B6253";
const PAPER = "#F4EEE2";
const MIN_SECTION_FONT_SIZE = 25;
const MAX_SECTION_FONT_SIZE = 36;

const PAIR_COLORS: Record<string, { color: string; tint: string }> = {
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

const NEUTRAL_COLORS = { color: INK, tint: "#EDE6D8" };

function resolveFontsDirectory(): string {
  const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), "assets/fonts"),
    path.resolve(process.cwd(), "artifacts/api-server/assets/fonts"),
    path.resolve(moduleDirectory, "../assets/fonts"),
    path.resolve(moduleDirectory, "../../assets/fonts"),
  ];
  const directory = candidates.find((candidate) => fs.existsSync(candidate));
  if (!directory) {
    throw new Error("Share-image font assets could not be found.");
  }
  return directory;
}

const FONTS_DIRECTORY = resolveFontsDirectory();
const FONT_PATHS = {
  cormorantMedium: path.join(FONTS_DIRECTORY, "CormorantGaramond-Medium.ttf"),
  cormorantSemiBold: path.join(
    FONTS_DIRECTORY,
    "CormorantGaramond-SemiBold.ttf",
  ),
  cormorantItalicMedium: path.join(
    FONTS_DIRECTORY,
    "CormorantGaramond-Italic-Medium.ttf",
  ),
  interRegular: path.join(FONTS_DIRECTORY, "Inter-Regular.ttf"),
  interSemiBold: path.join(FONTS_DIRECTORY, "Inter-SemiBold.ttf"),
  amiri: path.join(FONTS_DIRECTORY, "Amiri-Regular.ttf"),
};
const FONT_FILES = Object.values(FONT_PATHS);

function loadFont(filePath: string): Font {
  const parsed = createFont(fs.readFileSync(filePath));
  if (!("layout" in parsed)) {
    throw new Error(`The share-image font is not a single font: ${filePath}`);
  }
  return parsed;
}

const FONTS = {
  cormorantMedium: loadFont(FONT_PATHS.cormorantMedium),
  cormorantSemiBold: loadFont(FONT_PATHS.cormorantSemiBold),
  cormorantItalicMedium: loadFont(FONT_PATHS.cormorantItalicMedium),
  interRegular: loadFont(FONT_PATHS.interRegular),
  interSemiBold: loadFont(FONT_PATHS.interSemiBold),
  amiri: loadFont(FONT_PATHS.amiri),
};

function measureText(font: Font, text: string, fontSize: number): number {
  return (font.layout(text).advanceWidth / font.unitsPerEm) * fontSize;
}

const ARABIC_MARKS = new Set(["ﷻ", "ﷺ"]);

function measureShareText(
  text: string,
  latinFont: Font,
  fontSize: number,
): number {
  return text
    .split(/(\*[^*]+\*|ﷻ|ﷺ)/u)
    .reduce((width, part) => {
      if (!part) return width;
      if (ARABIC_MARKS.has(part)) {
        return width + measureText(FONTS.amiri, part, fontSize);
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return (
          width +
          measureText(FONTS.cormorantItalicMedium, part.slice(1, -1), fontSize)
        );
      }
      return width + measureText(latinFont, part, fontSize);
    }, 0);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderShareText(text: string): string {
  return text
    .split(/(\*[^*]+\*|ﷻ|ﷺ)/u)
    .map((part) => {
      if (!part) return "";
      if (ARABIC_MARKS.has(part)) {
        return `<tspan font-family="Amiri" font-weight="400" direction="rtl" unicode-bidi="isolate">${escapeXml(part)}</tspan>`;
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return `<tspan font-style="italic" font-weight="500">${escapeXml(part.slice(1, -1))}</tspan>`;
      }
      return escapeXml(part);
    })
    .join("");
}

function getShareImageLabels(sections: SurahSectionData[]): string[] {
  const displayedPairs = new Map<string, string>();
  return sections.map((section) => {
    if (section.role === "opening") return "Opening";
    if (!section.pair) return section.label;

    const pairKey = section.pair.trim();
    let displayedPair = displayedPairs.get(pairKey);
    if (!displayedPair) {
      displayedPair = String.fromCharCode(65 + displayedPairs.size);
      displayedPairs.set(pairKey, displayedPair);
    }

    const suffix = section.label.trim().replace(/^[A-Z]/iu, "");
    return `${displayedPair}${suffix}`;
  });
}

function sectionColor(section: SurahSectionData, displayLabel: string) {
  if (section.role === "opening" || !section.pair) {
    return NEUTRAL_COLORS;
  }
  const firstLetter = displayLabel.trim().match(/[A-Z]/iu)?.[0]?.toUpperCase();
  if (!firstLetter) return NEUTRAL_COLORS;
  const pairIndex = firstLetter.charCodeAt(0) - 65;
  const repeatingPair = String.fromCharCode(65 + (pairIndex % 10));
  return PAIR_COLORS[repeatingPair] ?? NEUTRAL_COLORS;
}

function getParallelRound(label: string): number {
  const suffix = label.trim().replace(/^[A-Z]/iu, "");
  if (suffix.includes("″") || suffix.includes('"')) return 2;
  if (/[′’']/.test(suffix)) return 1;
  return 0;
}

function getDepthSteps(reading: SurahReadingData): Map<number, number> {
  const sections = reading.sections;
  const openingIndices = new Set(
    sections.flatMap((section, index) =>
      section.role === "opening" ? [index] : [],
    ),
  );
  const structuralSections = sections
    .map((section, index) => ({ section, index }))
    .filter(({ index }) => !openingIndices.has(index));
  const steps = new Map<number, number>();

  if (reading.shape.toLowerCase() === "parallel") {
    const hasThirdRound = structuralSections.some(
      ({ section }) => getParallelRound(section.label) >= 2,
    );
    if (hasThirdRound) {
      for (const { section, index } of structuralSections) {
        steps.set(index, getParallelRound(section.label));
      }
    } else {
      let unprimedStep = 0;
      let primedStep = 0;
      for (const { section, index } of structuralSections) {
        const isPrimed = /[′'’]/u.test(section.label);
        steps.set(index, isPrimed ? primedStep++ : unprimedStep++);
      }
    }
  } else {
    structuralSections.forEach(({ index }, structuralIndex) => {
      steps.set(
        index,
        Math.min(
          structuralIndex,
          structuralSections.length - 1 - structuralIndex,
        ),
      );
    });
  }

  for (const index of openingIndices) {
    steps.set(index, 0);
  }
  return steps;
}

function getPartialAyahLetters(
  sections: SurahSectionData[],
): Map<string, string> {
  const splitSectionsByAyah = new Map<number, number[]>();
  sections.forEach((section, index) => {
    if (section.endWord) {
      const current = splitSectionsByAyah.get(section.to) ?? [];
      current.push(index);
      splitSectionsByAyah.set(section.to, current);
    }
    if (section.startWord) {
      const current = splitSectionsByAyah.get(section.from) ?? [];
      current.push(index);
      splitSectionsByAyah.set(section.from, current);
    }
    if (section.words && section.from === section.to) {
      const current = splitSectionsByAyah.get(section.from) ?? [];
      current.push(index);
      splitSectionsByAyah.set(section.from, current);
    }
  });

  const letters = new Map<string, string>();
  for (const [ayah, indexes] of splitSectionsByAyah) {
    const orderedIndexes = [...new Set(indexes)].sort((left, right) => left - right);
    orderedIndexes.forEach((sectionIndex, partIndex) => {
      letters.set(`${sectionIndex}:${ayah}`, String.fromCharCode(97 + partIndex));
    });
  }
  return letters;
}

function getSectionRange(
  section: SurahSectionData,
  sectionIndex: number,
  partialLetters: Map<string, string>,
): string {
  const startSuffix = section.startWord
    ? (partialLetters.get(`${sectionIndex}:${section.from}`) ?? "a")
    : "";
  if (section.from === section.to) {
    const suffix = partialLetters.get(`${sectionIndex}:${section.to}`) ?? "";
    return `${section.from}${suffix}`;
  }

  const endSuffix = section.endWord
    ? (partialLetters.get(`${sectionIndex}:${section.to}`) ?? "a")
    : "";
  return `${section.from}${startSuffix}–${section.to}${endSuffix}`;
}

interface TextLine {
  title: string;
  range?: string;
  rangeOnly?: boolean;
}

function wrapTitleAndRange(
  title: string,
  range: string,
  maxWidth: number,
  fontSize: number,
): TextLine[] {
  const lines: TextLine[] = [];
  let current = "";
  for (const word of title.trim().split(/\s+/u)) {
    const candidate = current ? `${current} ${word}` : word;
    if (
      current &&
      measureShareText(candidate, FONTS.cormorantSemiBold, fontSize) > maxWidth
    ) {
      lines.push({ title: current });
      current = word;
    } else {
      current = candidate;
    }
  }

  if (
    current &&
    measureShareText(current, FONTS.cormorantSemiBold, fontSize) +
      measureShareText(` ${range}`, FONTS.cormorantMedium, fontSize) <=
      maxWidth
  ) {
    lines.push({ title: current, range: ` ${range}` });
  } else {
    if (current) lines.push({ title: current });
    lines.push({ title: "", range, rangeOnly: true });
  }

  return lines;
}

function renderFrame(imageHeight: number): string {
  const bottom = imageHeight - 42;
  const outerFrameHeight = imageHeight - 68;
  const innerFrameHeight = imageHeight - 100;
  const sideDiamondY = imageHeight / 2;
  return `
    <rect x="34" y="34" width="1012" height="${outerFrameHeight}" fill="none" stroke="#B8A47C" stroke-width="2.5" />
    <rect x="50" y="50" width="980" height="${innerFrameHeight}" fill="none" stroke="#B8A47C" stroke-width="1" />
    <g stroke="#B8A47C" stroke-width="2" fill="${PAPER}">
      <g transform="translate(42 42)">
        <rect x="-17" y="-17" width="34" height="34" />
        <rect x="-17" y="-17" width="34" height="34" transform="rotate(45)" />
        <circle r="5" fill="#B8A47C" />
      </g>
      <g transform="translate(1038 42)">
        <rect x="-17" y="-17" width="34" height="34" />
        <rect x="-17" y="-17" width="34" height="34" transform="rotate(45)" />
        <circle r="5" fill="#B8A47C" />
      </g>
      <g transform="translate(42 ${bottom})">
        <rect x="-17" y="-17" width="34" height="34" />
        <rect x="-17" y="-17" width="34" height="34" transform="rotate(45)" />
        <circle r="5" fill="#B8A47C" />
      </g>
      <g transform="translate(1038 ${bottom})">
        <rect x="-17" y="-17" width="34" height="34" />
        <rect x="-17" y="-17" width="34" height="34" transform="rotate(45)" />
        <circle r="5" fill="#B8A47C" />
      </g>
      <g transform="translate(540 42)">
        <rect x="-9" y="-9" width="18" height="18" transform="rotate(45)" />
      </g>
      <g transform="translate(540 ${bottom})">
        <rect x="-9" y="-9" width="18" height="18" transform="rotate(45)" />
      </g>
      <g transform="translate(42 ${sideDiamondY})">
        <rect x="-9" y="-9" width="18" height="18" transform="rotate(45)" />
      </g>
      <g transform="translate(1038 ${sideDiamondY})">
        <rect x="-9" y="-9" width="18" height="18" transform="rotate(45)" />
      </g>
    </g>`;
}

function renderDivider(y: number): string {
  return `
    <line x1="${CONTENT_X}" y1="${y}" x2="531" y2="${y}" stroke="#C9B994" stroke-width="1" />
    <rect x="534" y="${y - 6}" width="12" height="12" transform="rotate(45 540 ${y})" fill="#B8A47C" />
    <line x1="549" y1="${y}" x2="${CONTENT_X + CONTENT_WIDTH}" y2="${y}" stroke="#C9B994" stroke-width="1" />`;
}

function renderHeader(
  surah: {
    surah: number;
    name: string;
    englishName: string;
    arabicName: string;
    ayahCount: number;
  },
  compact: boolean,
  top: number,
  dividerY: number,
): string {
  let titleSize = compact ? 72 : 92;
  const englishSize = compact ? 34 : 40;
  let arabicSize = compact ? 68 : 84;
  const latinTitle = `Sūrat ${surah.name}`;
  const minGap = 28;
  while (
    titleSize > 52 &&
    measureText(FONTS.cormorantSemiBold, latinTitle, titleSize) +
      minGap +
      measureText(FONTS.amiri, surah.arabicName, arabicSize) >
      CONTENT_WIDTH
  ) {
    titleSize -= 4;
    arabicSize = Math.max(54, Math.round(titleSize * 0.91));
  }
  const eyebrowBaseline = top + 22;
  const titleBaseline = top + (compact ? 97 : 126);
  const englishBaseline = top + (compact ? 143 : 180);
  const arabicBaseline = titleBaseline;

  return `
    <text x="${CONTENT_X}" y="${eyebrowBaseline}" font-family="Inter" font-weight="600" font-size="22" letter-spacing="4.84" fill="#8A7A5C">${escapeXml(`Sūrah ${surah.surah} · ${surah.ayahCount} āyāt`.toUpperCase())}</text>
    <text x="${CONTENT_X}" y="${titleBaseline}" font-family="Cormorant Garamond" font-weight="600" font-size="${titleSize}" fill="${INK}">${escapeXml(latinTitle)}</text>
    <text x="${CONTENT_X}" y="${englishBaseline}" font-family="Cormorant Garamond" font-style="italic" font-weight="500" font-size="${englishSize}" fill="${MUTED}">${escapeXml(surah.englishName)}</text>
    <text x="${CONTENT_X + CONTENT_WIDTH}" y="${arabicBaseline}" text-anchor="end" direction="rtl" font-family="Amiri" font-weight="400" font-size="${arabicSize}" fill="${INK}">${escapeXml(surah.arabicName)}</text>
    ${renderDivider(dividerY)}`;
}

function renderSectionRow(
  section: SurahSectionData,
  displayLabel: string,
  indent: number,
  y: number,
  rowHeight: number,
  textLines: TextLine[],
  compact: boolean,
  fontSize: number,
): string {
  const colors = sectionColor(section, displayLabel);
  const label = displayLabel;
  const rowX = CONTENT_X + indent;
  const rowWidth = CONTENT_WIDTH - indent;
  const leftPadding = compact ? 8 : 18;
  const rightPadding = compact ? 16 : 26;
  const gap = compact ? 14 : 22;
  const chipFontSize = compact ? 19 : 30;
  const chipWidth = compact
    ? Math.max(50, measureText(FONTS.interSemiBold, label, chipFontSize) + 12)
    : Math.max(62, measureText(FONTS.interSemiBold, label, chipFontSize) + 20);
  const chipHeight = compact ? chipFontSize * 1.2 + 4 : chipFontSize * 1.2 + 12;
  const chipX = rowX + leftPadding;
  const chipY = y + (rowHeight - chipHeight) / 2;
  const textX = chipX + chipWidth + gap;
  const lineHeight = fontSize * 1.15;
  const textBlockHeight = textLines.length * lineHeight;
  const firstBaseline = y + (rowHeight - textBlockHeight) / 2 + fontSize * 0.86;

  const textElements = textLines
    .map((line, lineIndex) => {
      const baseline = firstBaseline + lineIndex * lineHeight;
      const titleSpan = line.title
        ? `<tspan font-weight="600" fill="${INK}">${renderShareText(line.title)}</tspan>`
        : "";
      const rangeSpan = line.range
        ? `<tspan font-weight="500" fill="${MUTED}">${renderShareText(line.range)}</tspan>`
        : "";
      const lineColor = line.rangeOnly ? MUTED : INK;
      const lineWeight = line.rangeOnly ? 500 : 600;
      return `<text x="${textX}" y="${baseline}" font-family="Cormorant Garamond" font-size="${fontSize}" font-weight="${lineWeight}" fill="${lineColor}">${titleSpan}${rangeSpan}</text>`;
    })
    .join("");

  return `
    <rect x="${rowX}" y="${y}" width="${rowWidth}" height="${rowHeight}" rx="${compact ? 8 : 14}" fill="${colors.tint}" />
    <rect x="${chipX}" y="${chipY}" width="${chipWidth}" height="${chipHeight}" rx="${compact ? 6 : 8}" fill="${colors.color}" />
    <text x="${chipX + chipWidth / 2}" y="${chipY + chipHeight / 2 + chipFontSize * 0.35}" text-anchor="middle" font-family="Inter" font-weight="600" font-size="${chipFontSize}" fill="#FFFFFF">${escapeXml(label)}</text>
    ${textElements}`;
}

function getCreditLine(reading: SurahReadingData): string | null {
  if (!reading.credit?.trim()) return null;
  const credit = reading.credit.trim().replace(/\.+$/u, "");
  if (/^(?:proposed by|based on a proposal by)\b/iu.test(credit)) {
    return credit;
  }

  const note = reading.note?.trim();
  if (note && note.length <= 90) {
    return note.replace(/\.+$/u, "");
  }
  return `Proposed by ${credit}`;
}

function wrapCreditLine(
  credit: string,
  maxWidth: number,
  fontSize: number,
): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of credit.trim().split(/\s+/u)) {
    const candidate = current ? `${current} ${word}` : word;
    if (
      current &&
      measureText(FONTS.cormorantItalicMedium, candidate, fontSize) > maxWidth
    ) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function getFooterLayout(
  compact: boolean,
  credit: string | null,
  surahNumber: number,
  imageHeight: number,
) {
  const bottomPadding = compact ? 96 : 110;
  const creditFontSize = compact ? 20 : 24;
  const rightColumnWidth = Math.max(
    measureText(FONTS.interRegular, "Read the connections at", 24),
    measureText(FONTS.interSemiBold, `heavenlyorder.app/${surahNumber}`, 24),
  );
  const creditLines = credit
    ? wrapCreditLine(credit, CONTENT_WIDTH - rightColumnWidth - 24, creditFontSize)
    : [];
  const creditHeight = creditLines.length * creditFontSize * 1.2;
  const creditSpacing = creditLines.length ? (compact ? 6 : 8) : 0;
  const structureHeight = 26;
  const brandSpacing = 8;
  const brandHeight = 48;
  const contentHeight =
    structureHeight +
    creditSpacing +
    creditHeight +
    brandSpacing +
    brandHeight;
  const top = imageHeight - bottomPadding - contentHeight;
  const lineY = top - (compact ? 20 : 24);
  return { top, lineY, creditLines };
}

function renderFooter(
  reading: SurahReadingData,
  surahNumber: number,
  compact: boolean,
  credit: string | null,
  creditLines: string[],
  top: number,
  lineY: number,
): string {
  const structureName =
    reading.shape.toLowerCase() === "mirror"
      ? "Mirror structure"
      : reading.shape.toLowerCase() === "parallel"
        ? "Parallel structure"
        : "Ring structure";
  const structureFontSize = 22;
  const creditFontSize = compact ? 20 : 24;
  const brandFontSize = 40;
  const rightFontSize = 24;
  const structureBaseline = top + 22;
  const creditFirstBaseline = top + 26 + (compact ? 6 : 8) + creditFontSize * 0.9;
  const creditLineHeight = creditFontSize * 1.2;
  const brandBaseline = creditLines.length
    ? creditFirstBaseline +
      (creditLines.length - 1) * creditLineHeight +
      creditLineHeight +
      8 +
      brandFontSize * 0.8
    : top + 26 + 8 + brandFontSize * 0.8;
  const rightTopBaseline = top + 24;
  const rightLinkBaseline = rightTopBaseline + 32;
  const creditElements = creditLines
    .map(
      (line, index) =>
        `<text x="${CONTENT_X}" y="${creditFirstBaseline + index * creditLineHeight}" font-family="Cormorant Garamond" font-style="italic" font-weight="500" font-size="${creditFontSize}" fill="${MUTED}">${escapeXml(line)}</text>`,
    )
    .join("");

  return `
    <line x1="${CONTENT_X}" y1="${lineY}" x2="${CONTENT_X + CONTENT_WIDTH}" y2="${lineY}" stroke="#D6C9AC" stroke-width="1" />
    <text x="${CONTENT_X}" y="${structureBaseline}" font-family="Inter" font-weight="600" font-size="${structureFontSize}" letter-spacing="${structureFontSize * 0.2}" fill="#8A7A5C">${escapeXml(structureName.toUpperCase())}</text>
    ${credit ? creditElements : ""}
    <text x="${CONTENT_X}" y="${brandBaseline}" font-family="Cormorant Garamond" font-weight="600" font-size="${brandFontSize}" fill="${INK}">Heavenly Order</text>
    <text x="${CONTENT_X + CONTENT_WIDTH}" y="${rightTopBaseline}" text-anchor="end" font-family="Inter" font-weight="400" font-size="${rightFontSize}" fill="${MUTED}">Read the connections at</text>
    <text x="${CONTENT_X + CONTENT_WIDTH}" y="${rightLinkBaseline}" text-anchor="end" font-family="Inter" font-weight="600" font-size="${rightFontSize}" fill="${INK}">heavenlyorder.app/${surahNumber}</text>`;
}

type ShareImageSurah = {
  surah: number;
  name: string;
  englishName: string;
  arabicName: string;
  ayahCount: number;
};

interface ShareImageRowLayout {
  indent: number;
  contentHeight: number;
  rowHeight: number;
  lines: TextLine[];
}

interface ShareImageLayout {
  compact: boolean;
  imageHeight: number;
  fontSize: number;
  topPadding: number;
  dividerY: number;
  rowsStartY: number;
  rowGap: number;
  labels: string[];
  rows: ShareImageRowLayout[];
  credit: string | null;
  footer: ReturnType<typeof getFooterLayout>;
  fits: boolean;
}

function buildRowLayouts(
  sections: SurahSectionData[],
  labels: string[],
  ranges: string[],
  steps: Map<number, number>,
  compact: boolean,
  fontSize: number,
  indentStep: number,
  verticalPadding: number,
): { rows: ShareImageRowLayout[]; fitsWidth: boolean } {
  let fitsWidth = true;
  const gap = compact ? 14 : 22;
  const chipFontSize = compact ? 19 : 30;
  const leftPadding = compact ? 8 : 18;
  const rightPadding = compact ? 16 : 26;
  const rows = sections.map((section, index) => {
    const indent = (steps.get(index) ?? 0) * indentStep;
    const rowWidth = CONTENT_WIDTH - indent;
    const label = labels[index];
    const chipWidth = compact
      ? Math.max(50, measureText(FONTS.interSemiBold, label, chipFontSize) + 12)
      : Math.max(62, measureText(FONTS.interSemiBold, label, chipFontSize) + 20);
    const maxTextWidth =
      rowWidth - leftPadding - chipWidth - gap - rightPadding;
    const lines = wrapTitleAndRange(
      section.title,
      `(${ranges[index]})`,
      maxTextWidth,
      fontSize,
    );
    if (
      maxTextWidth <= 0 ||
      lines.some(
        (line) =>
          measureShareText(line.title, FONTS.cormorantSemiBold, fontSize) +
            measureShareText(
              line.range ?? "",
              FONTS.cormorantMedium,
              fontSize,
            ) >
          maxTextWidth
      )
    ) {
      fitsWidth = false;
    }

    const textHeight = lines.length * fontSize * 1.15;
    const chipHeight = compact
      ? chipFontSize * 1.2 + 4
      : chipFontSize * 1.2 + 12;
    const contentHeight = Math.max(textHeight, chipHeight);
    return {
      indent,
      contentHeight,
      rowHeight: verticalPadding * 2 + contentHeight,
      lines,
    };
  });
  return { rows, fitsWidth };
}

function createShareImageLayout(
  surah: ShareImageSurah,
  reading: SurahReadingData,
): ShareImageLayout {
  const sections = reading.sections;
  const steps = getDepthSteps(reading);
  const partialLetters = getPartialAyahLetters(sections);
  const ranges = sections.map((section, index) =>
    getSectionRange(section, index, partialLetters),
  );
  const labels = getShareImageLabels(sections);
  const credit = getCreditLine(reading);
  const deepestStep = Math.max(0, ...steps.values());

  const tryLayout = (
    compact: boolean,
    imageHeight: number,
    fontSize: number,
    indentStep: number,
  ): ShareImageLayout => {
    const topPadding = compact ? 112 : 128;
    const titleGroupHeight = compact ? 157 : 190;
    const dividerTopMargin = compact ? 20 : 46;
    const dividerBottomMargin = compact ? 22 : 50;
    const dividerY = topPadding + titleGroupHeight + dividerTopMargin;
    const baseRowsStartY = dividerY + 1 + dividerBottomMargin;
    const footer = getFooterLayout(
      compact,
      credit,
      surah.surah,
      imageHeight,
    );
    let verticalPadding = compact ? 2 : 18;
    const builtRows = buildRowLayouts(
      sections,
      labels,
      ranges,
      steps,
      compact,
      fontSize,
      indentStep,
      verticalPadding,
    );
    const rows = builtRows.rows;
    const contentHeight = rows.reduce((sum, row) => sum + row.contentHeight, 0);
    let rowGap = compact ? 3 : 30;
    const availableRowsHeight = footer.lineY - baseRowsStartY - 40;
    let totalRowsHeight =
      contentHeight +
      verticalPadding * 2 * rows.length +
      Math.max(0, rows.length - 1) * rowGap;

    if (
      !compact &&
      totalRowsHeight > availableRowsHeight &&
      rows.length > 1
    ) {
      const paddingAtNormalGap = Math.floor(
        (availableRowsHeight -
          contentHeight -
          rowGap * (rows.length - 1)) /
          (rows.length * 2),
      );
      verticalPadding = Math.max(4, Math.min(18, paddingAtNormalGap));
      totalRowsHeight =
        contentHeight +
        verticalPadding * 2 * rows.length +
        (rows.length - 1) * rowGap;

      if (totalRowsHeight > availableRowsHeight) {
        const maximumGap = Math.floor(
          (availableRowsHeight -
            contentHeight -
            verticalPadding * 2 * rows.length) /
            (rows.length - 1),
        );
        rowGap = Math.max(8, Math.min(30, maximumGap));
        totalRowsHeight =
          contentHeight +
          verticalPadding * 2 * rows.length +
          (rows.length - 1) * rowGap;
      }
    }

    const fittedRows = rows.map((row) => ({
      ...row,
      rowHeight: row.contentHeight + verticalPadding * 2,
    }));
    const centeredSpaceHeight = footer.lineY - dividerY - 80;
    const rowsStartY =
      totalRowsHeight < availableRowsHeight &&
      totalRowsHeight < centeredSpaceHeight
        ? dividerY + 40 + (centeredSpaceHeight - totalRowsHeight) / 2
        : baseRowsStartY;
    return {
      compact,
      imageHeight,
      fontSize,
      topPadding,
      dividerY,
      rowsStartY,
      rowGap,
      labels,
      rows: fittedRows,
      credit,
      footer,
      fits: builtRows.fitsWidth && totalRowsHeight <= availableRowsHeight,
    };
  };

  for (let fontSize = MAX_SECTION_FONT_SIZE; fontSize >= MIN_SECTION_FONT_SIZE; fontSize -= 1) {
    const normal = tryLayout(false, STANDARD_IMAGE_HEIGHT, fontSize, 56);
    if (normal.fits) return normal;
  }

  for (let fontSize = MAX_SECTION_FONT_SIZE; fontSize >= MIN_SECTION_FONT_SIZE; fontSize -= 1) {
    const compact = tryLayout(true, STANDARD_IMAGE_HEIGHT, fontSize, 12);
    if (compact.fits) return compact;
  }

  const tallIndentStep =
    deepestStep > 0 ? Math.min(12, 96 / deepestStep) : 12;
  for (let fontSize = MAX_SECTION_FONT_SIZE; fontSize >= MIN_SECTION_FONT_SIZE; fontSize -= 1) {
    const tall = tryLayout(true, TALL_IMAGE_HEIGHT, fontSize, tallIndentStep);
    if (tall.fits) return tall;
  }

  return tryLayout(true, TALL_IMAGE_HEIGHT, MIN_SECTION_FONT_SIZE, tallIndentStep);
}

export function getShareImageDimensions(
  surah: ShareImageSurah,
  reading: SurahReadingData,
): { width: number; height: number } {
  const layout = createShareImageLayout(surah, reading);
  return { width: IMAGE_WIDTH, height: layout.imageHeight };
}

export function renderShareImage(
  surah: ShareImageSurah,
  reading: SurahReadingData,
): Buffer {
  const layout = createShareImageLayout(surah, reading);
  let currentY = layout.rowsStartY;
  const rowsSvg = layout.rows
    .map((row, index) => {
      const rendered = renderSectionRow(
        reading.sections[index],
        layout.labels[index],
        row.indent,
        currentY,
        row.rowHeight,
        row.lines,
        layout.compact,
        layout.fontSize,
      );
      currentY += row.rowHeight + layout.rowGap;
      return rendered;
    })
    .join("");

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_WIDTH}" height="${layout.imageHeight}" viewBox="0 0 ${IMAGE_WIDTH} ${layout.imageHeight}">
  <rect width="${IMAGE_WIDTH}" height="${layout.imageHeight}" fill="${PAPER}" />
  ${renderFrame(layout.imageHeight)}
  ${renderHeader(surah, layout.compact, layout.topPadding, layout.dividerY)}
  ${rowsSvg}
  ${renderFooter(reading, surah.surah, layout.compact, layout.credit, layout.footer.creditLines, layout.footer.top, layout.footer.lineY)}
</svg>`;

  const rendered = new Resvg(svg, {
    font: {
      fontFiles: FONT_FILES,
      loadSystemFonts: false,
      defaultFontFamily: "Inter",
      serifFamily: "Cormorant Garamond",
      sansSerifFamily: "Inter",
    },
    textRendering: 2,
    shapeRendering: 2,
  }).render();

  if (
    rendered.width !== IMAGE_WIDTH ||
    rendered.height !== layout.imageHeight
  ) {
    throw new Error("Share image renderer returned an unexpected image size.");
  }
  return rendered.asPng();
}

// ---------------------------------------------------------------------------
// Per-level framed-bands share image (used by /preview/N for any level & tab)
// ---------------------------------------------------------------------------

function getLevelDepthSteps(view: ResolvedShareView): Map<number, number> {
  const sections = view.sections;
  const openingIndices = new Set(
    sections.flatMap((section, index) =>
      section.role === "opening" ? [index] : [],
    ),
  );
  const structural = sections
    .map((section, index) => ({ section, index }))
    .filter(({ index }) => !openingIndices.has(index));
  const steps = new Map<number, number>();

  if (view.shape.toLowerCase() === "parallel") {
    // Step in for each round (0, 1, 2...) and restart at 0 for each new round
    const roundCounters = new Map<number, number>();
    for (const { section, index } of structural) {
      const round = getParallelRound(section.label);
      const step = roundCounters.get(round) ?? 0;
      roundCounters.set(round, step + 1);
      steps.set(index, step);
    }
  } else {
    structural.forEach(({ index }, structuralIndex) => {
      steps.set(
        index,
        Math.min(structuralIndex, structural.length - 1 - structuralIndex),
      );
    });
  }

  for (const index of openingIndices) {
    steps.set(index, 0);
  }
  return steps;
}

function wrapInnerHeaderTitle(
  title: string,
  maxWidth: number,
  fontSize: number,
): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of title.trim().split(/\s+/u)) {
    const candidate = current ? `${current} ${word}` : word;
    if (
      current &&
      measureShareText(candidate, FONTS.cormorantSemiBold, fontSize) > maxWidth
    ) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function measureInnerHeader(
  sectionTitle: string,
  compact: boolean,
): {
  titleSize: number;
  titleLines: string[];
  subtitleSize: number;
  headerHeight: number;
} {
  let titleSize = compact ? 54 : 66;
  let titleLines = wrapInnerHeaderTitle(sectionTitle, CONTENT_WIDTH, titleSize);
  if (titleLines.length > 2) {
    titleSize = compact ? 44 : 52;
    titleLines = wrapInnerHeaderTitle(sectionTitle, CONTENT_WIDTH, titleSize);
  }
  const subtitleSize = compact ? 30 : 36;
  const lineHeight = titleSize * 1.12;
  const headerHeight =
    26 +
    (compact ? 14 : 20) +
    titleLines.length * lineHeight +
    (compact ? 10 : 14) +
    subtitleSize;
  return { titleSize, titleLines, subtitleSize, headerHeight };
}

function renderInnerHeader(
  surah: ShareImageSurah,
  level: ResolvedShareLevel,
  compact: boolean,
  top: number,
  dividerY: number,
): string {
  const { titleSize, titleLines, subtitleSize } = measureInnerHeader(
    level.sectionTitle,
    compact,
  );
  const eyebrowBaseline = top + 22;
  const lineHeight = titleSize * 1.12;
  const firstTitleBaseline = top + 26 + (compact ? 14 : 20) + titleSize * 0.84;
  const subtitleBaseline =
    firstTitleBaseline +
    (titleLines.length - 1) * lineHeight +
    (compact ? 14 : 18) +
    subtitleSize * 0.85;

  const eyebrow = `Sūrah ${surah.surah} · Inside ${level.crumbLabel}`.toUpperCase();
  const subtitle = `Sūrat ${surah.name} · ${level.rangeText}`;

  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="${CONTENT_X}" y="${firstTitleBaseline + i * lineHeight}" font-family="Cormorant Garamond" font-weight="600" font-size="${titleSize}" fill="${INK}">${renderShareText(line)}</text>`,
    )
    .join("");

  return `
    <text x="${CONTENT_X}" y="${eyebrowBaseline}" font-family="Inter" font-weight="600" font-size="22" letter-spacing="4.84" fill="#8A7A5C">${escapeXml(eyebrow)}</text>
    ${titleSvg}
    <text x="${CONTENT_X}" y="${subtitleBaseline}" font-family="Cormorant Garamond" font-style="italic" font-weight="500" font-size="${subtitleSize}" fill="${MUTED}">${escapeXml(subtitle)}</text>
    ${renderDivider(dividerY)}`;
}

function renderLevelSectionRow(
  section: ResolvedShareSection,
  indent: number,
  y: number,
  rowHeight: number,
  textLines: TextLine[],
  compact: boolean,
  fontSize: number,
): string {
  const colors =
    section.role === "opening" || !section.colorKey
      ? NEUTRAL_COLORS
      : (PAIR_COLORS[section.colorKey] ?? NEUTRAL_COLORS);
  const label = section.role === "opening" ? "Opening" : section.label;
  const rowX = CONTENT_X + indent;
  const rowWidth = CONTENT_WIDTH - indent;
  const leftPadding = compact ? 8 : 18;
  const gap = compact ? 14 : 22;
  const chipFontSize = compact ? 19 : 28;
  const chipWidth = compact
    ? Math.max(50, measureText(FONTS.interSemiBold, label, chipFontSize) + 14)
    : Math.max(62, measureText(FONTS.interSemiBold, label, chipFontSize) + 22);
  const chipHeight = compact ? chipFontSize * 1.2 + 4 : chipFontSize * 1.2 + 12;
  const chipX = rowX + leftPadding;
  const chipY = y + (rowHeight - chipHeight) / 2;
  const textX = chipX + chipWidth + gap;
  const lineHeight = fontSize * 1.15;
  const textBlockHeight = textLines.length * lineHeight;
  const firstBaseline = y + (rowHeight - textBlockHeight) / 2 + fontSize * 0.86;

  const textElements = textLines
    .map((line, lineIndex) => {
      const baseline = firstBaseline + lineIndex * lineHeight;
      const titleSpan = line.title
        ? `<tspan font-weight="600" fill="${INK}">${renderShareText(line.title)}</tspan>`
        : "";
      const rangeSpan = line.range
        ? `<tspan font-weight="500" fill="${MUTED}">${renderShareText(line.range)}</tspan>`
        : "";
      const lineColor = line.rangeOnly ? MUTED : INK;
      const lineWeight = line.rangeOnly ? 500 : 600;
      return `<text x="${textX}" y="${baseline}" font-family="Cormorant Garamond" font-size="${fontSize}" font-weight="${lineWeight}" fill="${lineColor}">${titleSpan}${rangeSpan}</text>`;
    })
    .join("");

  return `
    <rect x="${rowX}" y="${y}" width="${rowWidth}" height="${rowHeight}" rx="${compact ? 8 : 14}" fill="${colors.tint}" />
    <rect x="${chipX}" y="${chipY}" width="${chipWidth}" height="${chipHeight}" rx="${compact ? 6 : 8}" fill="${colors.color}" />
    <text x="${chipX + chipWidth / 2}" y="${chipY + chipHeight / 2 + chipFontSize * 0.35}" text-anchor="middle" font-family="Inter" font-weight="600" font-size="${chipFontSize}" fill="#FFFFFF">${escapeXml(label)}</text>
    ${textElements}`;
}

function renderLevelFooter(
  level: ResolvedShareLevel,
  view: ResolvedShareView,
  surahNumber: number,
  compact: boolean,
  credit: string | null,
  creditLines: string[],
  top: number,
  lineY: number,
): string {
  const baseStructure =
    view.shape.toLowerCase() === "mirror"
      ? "Mirror"
      : view.shape.toLowerCase() === "parallel"
        ? "Parallel"
        : "Ring";
  const footerHeading = level.isTopLevel
    ? `${baseStructure} structure`
    : `${view.label} · ${baseStructure}`;
  const structureFontSize = 22;
  const creditFontSize = compact ? 20 : 24;
  const brandFontSize = 40;
  const rightFontSize = 24;
  const structureBaseline = top + 22;
  const creditFirstBaseline =
    top + 26 + (compact ? 6 : 8) + creditFontSize * 0.9;
  const creditLineHeight = creditFontSize * 1.2;
  const brandBaseline = creditLines.length
    ? creditFirstBaseline +
      (creditLines.length - 1) * creditLineHeight +
      creditLineHeight +
      8 +
      brandFontSize * 0.8
    : top + 26 + 8 + brandFontSize * 0.8;
  const rightTopBaseline = top + 24;
  const rightLinkBaseline = rightTopBaseline + 32;
  const creditElements = creditLines
    .map(
      (line, index) =>
        `<text x="${CONTENT_X}" y="${creditFirstBaseline + index * creditLineHeight}" font-family="Cormorant Garamond" font-style="italic" font-weight="500" font-size="${creditFontSize}" fill="${MUTED}">${escapeXml(line)}</text>`,
    )
    .join("");

  return `
    <line x1="${CONTENT_X}" y1="${lineY}" x2="${CONTENT_X + CONTENT_WIDTH}" y2="${lineY}" stroke="#D6C9AC" stroke-width="1" />
    <text x="${CONTENT_X}" y="${structureBaseline}" font-family="Inter" font-weight="600" font-size="${structureFontSize}" letter-spacing="${structureFontSize * 0.16}" fill="#8A7A5C">${escapeXml(footerHeading.toUpperCase())}</text>
    ${credit ? creditElements : ""}
    <text x="${CONTENT_X}" y="${brandBaseline}" font-family="Cormorant Garamond" font-weight="600" font-size="${brandFontSize}" fill="${INK}">Heavenly Order</text>
    <text x="${CONTENT_X + CONTENT_WIDTH}" y="${rightTopBaseline}" text-anchor="end" font-family="Inter" font-weight="400" font-size="${rightFontSize}" fill="${MUTED}">Read the connections at</text>
    <text x="${CONTENT_X + CONTENT_WIDTH}" y="${rightLinkBaseline}" text-anchor="end" font-family="Inter" font-weight="600" font-size="${rightFontSize}" fill="${INK}">heavenlyorder.app/${surahNumber}</text>`;
}

function createLevelShareImageLayout(
  surah: ShareImageSurah,
  level: ResolvedShareLevel,
  view: ResolvedShareView,
) {
  const sections = view.sections;
  const steps = getLevelDepthSteps(view);
  const denseTallLayout = sections.length >= 24;
  const credit = view.credit?.trim()
    ? /^(?:proposed by|based on a proposal by)\b/iu.test(view.credit.trim())
      ? view.credit.trim().replace(/\.+$/u, "")
      : `Proposed by ${view.credit.trim().replace(/\.+$/u, "")}`
    : null;
  const deepestStep = Math.max(0, ...steps.values());

  const tryLayout = (
    compact: boolean,
    imageHeight: number,
    fontSize: number,
    indentStep: number,
  ) => {
    const topPadding = compact ? 104 : 124;
    const titleGroupHeight = level.isTopLevel
      ? compact
        ? 157
        : 190
      : measureInnerHeader(level.sectionTitle, compact).headerHeight;
    const dividerTopMargin = compact ? 18 : 38;
    const dividerBottomMargin = compact ? 20 : 44;
    const dividerY = topPadding + titleGroupHeight + dividerTopMargin;
    const baseRowsStartY = dividerY + 1 + dividerBottomMargin;
    const footer = getFooterLayout(compact, credit, surah.surah, imageHeight);
    let verticalPadding = compact ? (denseTallLayout ? 1 : 4) : 18;

    let fitsWidth = true;
    const gap = compact ? 14 : 22;
    const chipFontSize = compact ? 19 : 28;
    const leftPadding = compact ? 8 : 18;
    const rightPadding = compact ? 16 : 26;

    const rows: ShareImageRowLayout[] = sections.map((section, index) => {
      const indent = (steps.get(index) ?? 0) * indentStep;
      const rowWidth = CONTENT_WIDTH - indent;
      const label = section.role === "opening" ? "Opening" : section.label;
      const chipWidth = compact
        ? Math.max(50, measureText(FONTS.interSemiBold, label, chipFontSize) + 14)
        : Math.max(62, measureText(FONTS.interSemiBold, label, chipFontSize) + 22);
      const maxTextWidth =
        rowWidth - leftPadding - chipWidth - gap - rightPadding;
      const lines = wrapTitleAndRange(
        section.title,
        `(${section.range})`,
        maxTextWidth,
        fontSize,
      );
      if (
        maxTextWidth <= 0 ||
        lines.some(
          (line) =>
            measureShareText(line.title, FONTS.cormorantSemiBold, fontSize) +
              measureShareText(
                line.range ?? "",
                FONTS.cormorantMedium,
                fontSize,
              ) >
            maxTextWidth,
        )
      ) {
        fitsWidth = false;
      }
      const textHeight = lines.length * fontSize * 1.15;
      const chipHeight = compact
        ? chipFontSize * 1.2 + 4
        : chipFontSize * 1.2 + 12;
      const contentHeight = Math.max(textHeight, chipHeight);
      return {
        indent,
        contentHeight,
        rowHeight: verticalPadding * 2 + contentHeight,
        lines,
      };
    });

    const contentHeight = rows.reduce((sum, row) => sum + row.contentHeight, 0);
    let rowGap = compact ? (denseTallLayout ? 2 : 6) : 26;
    const availableRowsHeight = footer.lineY - baseRowsStartY - 36;
    let totalRowsHeight =
      contentHeight +
      verticalPadding * 2 * rows.length +
      Math.max(0, rows.length - 1) * rowGap;

    if (totalRowsHeight > availableRowsHeight && rows.length > 1) {
      const paddingAtNormalGap = Math.floor(
        (availableRowsHeight -
          contentHeight -
          rowGap * (rows.length - 1)) /
          (rows.length * 2),
      );
      const minPadding = compact ? 0 : 4;
      verticalPadding = Math.max(
        minPadding,
        Math.min(compact ? (denseTallLayout ? 1 : 4) : 18, paddingAtNormalGap),
      );
      totalRowsHeight =
        contentHeight +
        verticalPadding * 2 * rows.length +
        (rows.length - 1) * rowGap;

      if (totalRowsHeight > availableRowsHeight) {
        const maximumGap = Math.floor(
          (availableRowsHeight -
            contentHeight -
            verticalPadding * 2 * rows.length) /
            (rows.length - 1),
        );
        rowGap = Math.max(
          compact ? 0 : 8,
          Math.min(compact ? (denseTallLayout ? 2 : 6) : 26, maximumGap),
        );
        totalRowsHeight =
          contentHeight +
          verticalPadding * 2 * rows.length +
          (rows.length - 1) * rowGap;
      }
    }

    const fittedRows = rows.map((row) => ({
      ...row,
      rowHeight: row.contentHeight + verticalPadding * 2,
    }));
    const centeredSpaceHeight = footer.lineY - dividerY - 72;
    const rowsStartY =
      totalRowsHeight < availableRowsHeight &&
      totalRowsHeight < centeredSpaceHeight
        ? dividerY + 36 + (centeredSpaceHeight - totalRowsHeight) / 2
        : baseRowsStartY;

    return {
      compact,
      imageHeight,
      fontSize,
      topPadding,
      dividerY,
      rowsStartY,
      rowGap,
      rows: fittedRows,
      credit,
      footer,
      fits: fitsWidth && totalRowsHeight <= availableRowsHeight,
    };
  };

  for (
    let fontSize = MAX_SECTION_FONT_SIZE;
    fontSize >= MIN_SECTION_FONT_SIZE;
    fontSize -= 1
  ) {
    const normal = tryLayout(false, STANDARD_IMAGE_HEIGHT, fontSize, 52);
    if (normal.fits) return normal;
  }

  for (
    let fontSize = MAX_SECTION_FONT_SIZE;
    fontSize >= MIN_SECTION_FONT_SIZE;
    fontSize -= 1
  ) {
    const compact = tryLayout(true, STANDARD_IMAGE_HEIGHT, fontSize, 16);
    if (compact.fits) return compact;
  }

  const tallIndentStep =
    deepestStep > 0
      ? denseTallLayout
        ? Math.min(4, 48 / deepestStep)
        : Math.min(20, 96 / deepestStep)
      : denseTallLayout
        ? 4
        : 16;
  const tallMinimumFontSize = denseTallLayout ? 16 : MIN_SECTION_FONT_SIZE;
  for (
    let fontSize = MAX_SECTION_FONT_SIZE;
    fontSize >= tallMinimumFontSize;
    fontSize -= 1
  ) {
    const tall = tryLayout(true, TALL_IMAGE_HEIGHT, fontSize, tallIndentStep);
    if (tall.fits) return tall;
  }

  const fallback = tryLayout(
    true,
    TALL_IMAGE_HEIGHT,
    tallMinimumFontSize,
    tallIndentStep,
  );
  if (!fallback.fits) {
    throw new Error("The share image sections do not fit without overlapping the footer.");
  }
  return fallback;
}

export function getLevelShareImageDimensions(
  surah: ShareImageSurah,
  level: ResolvedShareLevel,
  view: ResolvedShareView,
): { width: number; height: number } {
  const layout = createLevelShareImageLayout(surah, level, view);
  return { width: IMAGE_WIDTH, height: layout.imageHeight };
}

export function renderLevelShareImage(
  surah: ShareImageSurah,
  level: ResolvedShareLevel,
  view: ResolvedShareView,
): Buffer {
  const layout = createLevelShareImageLayout(surah, level, view);
  let currentY = layout.rowsStartY;
  const rowsSvg = layout.rows
    .map((row, index) => {
      const rendered = renderLevelSectionRow(
        view.sections[index],
        row.indent,
        currentY,
        row.rowHeight,
        row.lines,
        layout.compact,
        layout.fontSize,
      );
      currentY += row.rowHeight + layout.rowGap;
      return rendered;
    })
    .join("");

  const headerSvg = level.isTopLevel
    ? renderHeader(surah, layout.compact, layout.topPadding, layout.dividerY)
    : renderInnerHeader(
        surah,
        level,
        layout.compact,
        layout.topPadding,
        layout.dividerY,
      );

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_WIDTH}" height="${layout.imageHeight}" viewBox="0 0 ${IMAGE_WIDTH} ${layout.imageHeight}">
  <rect width="${IMAGE_WIDTH}" height="${layout.imageHeight}" fill="${PAPER}" />
  ${renderFrame(layout.imageHeight)}
  ${headerSvg}
  ${rowsSvg}
  ${renderLevelFooter(level, view, surah.surah, layout.compact, layout.credit, layout.footer.creditLines, layout.footer.top, layout.footer.lineY)}
</svg>`;

  const rendered = new Resvg(svg, {
    font: {
      fontFiles: FONT_FILES,
      loadSystemFonts: false,
      defaultFontFamily: "Inter",
      serifFamily: "Cormorant Garamond",
      sansSerifFamily: "Inter",
    },
    textRendering: 2,
    shapeRendering: 2,
  }).render();

  if (
    rendered.width !== IMAGE_WIDTH ||
    rendered.height !== layout.imageHeight
  ) {
    throw new Error("Share image renderer returned an unexpected image size.");
  }
  return rendered.asPng();
}
