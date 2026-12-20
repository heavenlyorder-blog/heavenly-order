import fs from "node:fs";
import path from "node:path";

export interface SurahNeighborData {
  surah: number;
  name: string;
}

export interface SurahPrefaceData {
  ayah: number;
  label?: string;
  note: string;
}

export interface SurahCoherenceItemData {
  ayat: number[];
  text: string;
}

export interface SurahCoherenceData {
  title: string;
  credit?: string | null;
  intro?: string | null;
  items: SurahCoherenceItemData[];
}

export interface SurahSectionData {
  label: string;
  pair: string | null;
  role?: "opening";
  title: string;
  from: number;
  to: number;
  words?: [number, number];
  startWord?: number;
  endWord?: number;
  enStartsAt?: string | null;
  innerStructure?: string | null;
}

export interface ConnectionNoteData {
  heading: string;
  paragraphs: string[];
  groups?: Array<{
    title: string;
    items: string[];
  }>;
}

export interface InnerStructurePartData {
  label: string;
  pair: string | null;
  role?: "opening";
  title?: string;
  from: number;
  to: number;
  words?: [number, number];
  startWord?: number;
  endWord?: number;
  enStartsAt?: string | null;
  innerStructure?: string | null;
}

export interface InnerStructureViewData {
  id: string;
  label: string;
  shape: string;
  credit: string | null;
  parts: InnerStructurePartData[];
  innerStructures?: Record<string, InnerStructureGroupData>;
}

export interface InnerStructureGroupData {
  appliesTo: string[];
  views: InnerStructureViewData[];
  innerStructures?: Record<string, InnerStructureGroupData>;
}

export interface SurahReadingData {
  id: string;
  label: string;
  shape: string;
  credit: string | null;
  note: string | null;
  sections: SurahSectionData[];
  connections?: Record<string, ConnectionNoteData>;
  innerStructures?: Record<string, InnerStructureGroupData>;
  innerConnections?: Record<string, ConnectionNoteData>;
}

export interface SurahFileData {
  surah: number;
  name: string;
  englishName: string;
  arabicName: string;
  ayahCount: number;
  revelation: string;
  preface?: SurahPrefaceData | null;
  coherence?: SurahCoherenceData | null;
  neighbors: {
    previous: SurahNeighborData | null;
    next: SurahNeighborData | null;
  };
  readings: SurahReadingData[];
}

function isConnectionNote(value: unknown): value is ConnectionNoteData {
  if (!value || typeof value !== "object") return false;
  const note = value as Partial<ConnectionNoteData>;
  return (
    typeof note.heading === "string" &&
    Array.isArray(note.paragraphs) &&
    note.paragraphs.every((paragraph) => typeof paragraph === "string")
  );
}

function normalizeInnerConnections(
  value: unknown,
): Record<string, ConnectionNoteData> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const normalized: Record<string, ConnectionNoteData> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (isConnectionNote(entry)) {
      normalized[key] = entry;
      continue;
    }
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;

    for (const [subKey, note] of Object.entries(entry)) {
      if (isConnectionNote(note)) {
        normalized[`${key}:${subKey}`] = note;
      }
    }
  }
  return normalized;
}

export interface SurahSummaryData {
  surah: number;
  name: string;
  englishName: string;
  arabicName: string;
  ayahCount: number;
  revelation: string;
  hasStructure: boolean;
}

type SurahCatalogSummary = Omit<SurahSummaryData, "hasStructure">;

function normalizeRevelationPlace(value: string, fallback?: string): string {
  const normalized = value.trim().toLowerCase();
  if (
    normalized.includes("makkan") ||
    normalized.includes("meccan") ||
    normalized.includes("makkah")
  ) {
    return "Makkan";
  }
  if (
    normalized.includes("madinan") ||
    normalized.includes("medinan") ||
    normalized.includes("madinah") ||
    normalized.includes("medina")
  ) {
    return "Madinan";
  }
  if (fallback && fallback !== value) {
    return normalizeRevelationPlace(fallback);
  }
  throw new Error(`Unrecognized revelation place: ${value}`);
}

function resolveSurahsDir(): string {
  const candidates = [
    path.resolve(process.cwd(), "data/surahs"),
    path.resolve(process.cwd(), "artifacts/api-server/data/surahs"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  return candidates[0];
}

function normalizeSurahData(data: SurahFileData): SurahFileData {
  return {
    ...data,
    name: data.name.normalize("NFC"),
    englishName: data.englishName.normalize("NFC"),
    readings: data.readings.map((reading) => {
      const innerConnections = normalizeInnerConnections(
        reading.innerConnections,
      );
      return {
        ...reading,
        ...(innerConnections ? { innerConnections } : {}),
      };
    }),
    neighbors: {
      previous: data.neighbors?.previous
        ? {
            ...data.neighbors.previous,
            name: data.neighbors.previous.name.normalize("NFC"),
          }
        : null,
      next: data.neighbors?.next
        ? {
            ...data.neighbors.next,
            name: data.neighbors.next.name.normalize("NFC"),
          }
        : null,
    },
  };
}

function readAllSurahFiles(): SurahFileData[] {
  const dir = resolveSurahsDir();
  if (!fs.existsSync(dir)) {
    return [];
  }

  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort();

  const surahs: SurahFileData[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), "utf-8");
    const parsed = JSON.parse(raw) as SurahFileData;
    if (typeof parsed.surah === "number") {
      surahs.push(normalizeSurahData(parsed));
    }
  }

  return surahs.sort((a, b) => a.surah - b.surah);
}

export function listAvailableSurahs(
  catalog: SurahCatalogSummary[] = [],
): SurahSummaryData[] {
  const bySurah = new Map<number, SurahSummaryData>(
    catalog.map((item) => [
      item.surah,
      {
        ...item,
        revelation: normalizeRevelationPlace(item.revelation),
        hasStructure: false,
      },
    ]),
  );
  for (const item of readAllSurahFiles()) {
    const catalogRevelation = bySurah.get(item.surah)?.revelation;
    bySurah.set(item.surah, {
      surah: item.surah,
      name: item.name,
      englishName: item.englishName,
      arabicName: item.arabicName,
      ayahCount: item.ayahCount,
      revelation: normalizeRevelationPlace(item.revelation, catalogRevelation),
      hasStructure: true,
    });
  }
  return [...bySurah.values()].sort((a, b) => a.surah - b.surah);
}

export function loadSurahData(surahNumber: number): SurahFileData | null {
  const all = readAllSurahFiles();
  const idx = all.findIndex((item) => item.surah === surahNumber);
  if (idx === -1) return null;

  const current = all[idx];
  const prevSurah = idx > 0 ? all[idx - 1] : null;
  const nextSurah = idx < all.length - 1 ? all[idx + 1] : null;

  return {
    ...current,
    neighbors: {
      previous: prevSurah
        ? { surah: prevSurah.surah, name: prevSurah.name }
        : null,
      next: nextSurah
        ? { surah: nextSurah.surah, name: nextSurah.name }
        : null,
    },
  };
}
