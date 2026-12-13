import type { SurahReading, SurahSection } from "@workspace/api-client-react";

export interface ShapeRow {
  leftIndex: number;
  rightIndex: number | null;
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

/**
 * Builds visual rows for the shape map and share cards:
 * - Parallel: one row per pair in file order (unprimed left, primed right),
 *   no inward indent, no center row.
 * - Mirror / Ring: paired from outside in with inward indent, plus optional
 *   centered solo row when there is an odd number of sections.
 */
export function buildShapeRows(reading: SurahReading): ShapeRow[] {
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
        leftIndex: index,
        rightIndex: null,
        indentLevel: 0,
        fullWidth: true,
      });
    }
  });

  if (isParallelReading(reading)) {
    const pairRows = new Map<
      string,
      { firstIndex: number; unprimedIndex: number | null; primedIndex: number | null }
    >();
    for (const { section, index } of ringSections) {
      const pair = section.pair ?? section.label;
      const row = pairRows.get(pair) ?? {
        firstIndex: index,
        unprimedIndex: null,
        primedIndex: null,
      };
      if (/[′’']/.test(section.label)) {
        row.primedIndex = index;
      } else {
        row.unprimedIndex = index;
      }
      pairRows.set(pair, row);
    }

    return [...openingRows, ...[...pairRows.values()].map((row) => {
      const leftIndex = row.unprimedIndex ?? row.firstIndex;
      return {
        leftIndex,
        rightIndex:
          row.unprimedIndex !== null && row.primedIndex !== null
            ? row.primedIndex
            : null,
        indentLevel: 0,
      };
    })];
  }

  const total = ringSections.length;
  const half = Math.floor(total / 2);
  const rows: ShapeRow[] = [...openingRows];
  for (let i = 0; i < half; i++) {
    rows.push({
      leftIndex: ringSections[i].index,
      rightIndex: ringSections[total - 1 - i].index,
      indentLevel: i,
    });
  }
  if (total % 2 === 1) {
    rows.push({
      leftIndex: ringSections[half].index,
      rightIndex: null,
      indentLevel: half,
    });
  }
  return rows;
}
