import type { SurahReading, SurahSection } from "@workspace/api-client-react";

export interface ShapeRow {
  sectionIndexes: number[];
  indentLevel: number;
  fullWidth?: boolean;
}

export function isParallelReading(
  reading: SurahReading | null | undefined,
): boolean {
  return reading?.shape?.toLowerCase() === "parallel";
}

/**
 * Matches twins by their `pair` letter (not by array position),
 * so mirror, ring, and parallel readings all find the right twin.
 */
export function findTwinIndex(
  sections: SurahSection[],
  index: number,
): number | null {
  const sec = sections[index];
  if (!sec || sec.role === "opening" || sec.pair == null) return null;
  const twinIdx = sections.findIndex(
    (s, i) => i !== index && s.role !== "opening" && s.pair === sec.pair,
  );
  return twinIdx >= 0 ? twinIdx : null;
}

export function sectionConnectionKey(
  section: Pick<SurahSection, "label" | "pair" | "role">,
): string | null {
  return section.role === "opening" ? "Opening" : section.pair;
}

export function parallelRound(label: string): number {
  const suffix = label.trim().replace(/^[A-Z]/iu, "");
  if (suffix.includes("″") || suffix.includes('"')) return 2;
  if (/[′’']/.test(suffix)) return 1;
  return 0;
}

/**
 * Builds visual rows for the shape map and share cards:
 * - Parallel: one row per pair in file order, with each parallel round in its
 *   own column and no inward indent.
 * - Mirror / Ring: paired from outside in with inward indent, plus optional
 *   centered solo row when there is an odd number of sections.
 */
export function buildShapeRows(
  reading: Pick<SurahReading, "shape" | "sections">,
): ShapeRow[] {
  const secs = reading.sections;
  const openingRows: ShapeRow[] = [];
  const ringSections = secs
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => {
      return section.role !== "opening";
    });
  secs.forEach((section, index) => {
    if (section.role === "opening") {
      openingRows.push({
        sectionIndexes: [index],
        indentLevel: 0,
        fullWidth: true,
      });
    }
  });

  if (reading.shape?.toLowerCase() === "parallel") {
    const pairRows = new Map<string, { indexes: number[] }>();
    for (const { section, index } of ringSections) {
      const pair = section.pair ?? section.label;
      const row = pairRows.get(pair) ?? {
        indexes: [],
      };
      row.indexes.push(index);
      pairRows.set(pair, row);
    }

    return [
      ...openingRows,
      ...[...pairRows.values()].map((row) => ({
        sectionIndexes: [...row.indexes].sort(
          (left, right) =>
            parallelRound(secs[left].label) - parallelRound(secs[right].label) ||
            left - right,
        ),
        indentLevel: 0,
      })),
    ];
  }

  const total = ringSections.length;
  const half = Math.floor(total / 2);
  const rows: ShapeRow[] = [...openingRows];
  for (let i = 0; i < half; i++) {
    rows.push({
      sectionIndexes: [
        ringSections[i].index,
        ringSections[total - 1 - i].index,
      ],
      indentLevel: i,
    });
  }
  if (total % 2 === 1) {
    rows.push({
      sectionIndexes: [ringSections[half].index],
      indentLevel: half,
    });
  }
  return rows;
}
