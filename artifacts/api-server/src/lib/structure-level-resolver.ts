import type {
  InnerStructureGroupData,
  InnerStructurePartData,
  InnerStructureViewData,
  SurahFileData,
  SurahReadingData,
  SurahSectionData,
} from "./surah-loader";

export interface ResolvedShareSection {
  label: string;
  rawLabel: string;
  pair: string | null;
  colorKey: string | null;
  role?: "opening";
  title: string;
  range: string;
  from: number;
  to: number;
}

export interface ResolvedShareView {
  id: string;
  label: string;
  shape: string;
  credit: string | null;
  note: string | null;
  sections: ResolvedShareSection[];
}

export interface ResolvedShareLevel {
  isTopLevel: boolean;
  crumbLabel: string;
  sectionTitle: string;
  rangeText: string;
  views: ResolvedShareView[];
  childrenByLabel: Map<string, ResolvedShareLevel>;
}

interface RangeLike {
  from: number;
  to: number;
  words?: [number, number];
  startWord?: number;
  endWord?: number;
}

function extractPrimeSuffix(label: string): string {
  const trimmed = label.trim();
  if (trimmed.endsWith("″") || trimmed.endsWith('"')) return "″";
  if (
    trimmed.endsWith("′") ||
    trimmed.endsWith("’") ||
    trimmed.endsWith("'")
  ) {
    return "′";
  }
  return "";
}

function stripPrimeSuffix(label: string): string {
  return label.trim().replace(/[′’'″"]+$/u, "");
}

function letterFromIndex(index: number): string {
  let n = index;
  let result = "";
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

function paletteSlotFromIndex(index: number): string {
  return String.fromCharCode(65 + (index % 10));
}

function joinLabels(labels: string[]): string {
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

function extractSubViewPrefix(
  label: string,
): { prefix: string; cleanLabel: string } | null {
  const match = label.trim().match(/^([A-Z]\d*(?:\.\d+)*[′’']?)\s*·\s*(.+)$/u);
  if (!match) return null;
  return { prefix: match[1], cleanLabel: match[2].trim() };
}

function viewSpan(parts: Array<{ from: number; to: number }>): {
  minFrom: number;
  maxTo: number;
} {
  let minFrom = Number.MAX_SAFE_INTEGER;
  let maxTo = 0;
  for (const p of parts) {
    if (p.from < minFrom) minFrom = p.from;
    if (p.to > maxTo) maxTo = p.to;
  }
  return { minFrom, maxTo };
}

function buildReadingSplitStarts(reading: SurahReadingData): Map<number, number[]> {
  const splitPoints = new Map<number, Set<number>>();
  const addSplit = (ayahNum: number, wordPos: number) => {
    if (!Number.isInteger(wordPos) || wordPos <= 1) return;
    const set = splitPoints.get(ayahNum) ?? new Set<number>();
    set.add(wordPos);
    splitPoints.set(ayahNum, set);
  };

  const visitItem = (item: RangeLike) => {
    if (item.from === item.to && Array.isArray(item.words) && item.words.length >= 2) {
      if (item.words[0] > 1) addSplit(item.from, item.words[0]);
    }
    if (item.startWord !== undefined && item.startWord > 1) {
      addSplit(item.from, item.startWord);
    }
    if (item.endWord !== undefined && item.endWord >= 1) {
      addSplit(item.to, item.endWord + 1);
    }
  };

  const visited = new Set<unknown>();
  const visitGroup = (group: InnerStructureGroupData | undefined) => {
    if (!group || visited.has(group)) return;
    visited.add(group);
    for (const view of group.views) {
      for (const part of view.parts) {
        visitItem(part);
      }
      if (view.innerStructures) {
        Object.values(view.innerStructures).forEach(visitGroup);
      }
    }
    if (group.innerStructures) {
      Object.values(group.innerStructures).forEach(visitGroup);
    }
  };

  for (const sec of reading.sections) {
    visitItem(sec);
  }
  if (reading.innerStructures) {
    Object.values(reading.innerStructures).forEach(visitGroup);
  }

  const startsByAyah = new Map<number, number[]>();
  for (const [ayahNum, points] of splitPoints.entries()) {
    startsByAyah.set(ayahNum, [1, ...[...points].sort((a, b) => a - b)]);
  }
  return startsByAyah;
}

function pieceLetterAt(
  startsByAyah: Map<number, number[]>,
  ayahNum: number,
  wordPos: number,
): string {
  const starts = startsByAyah.get(ayahNum);
  if (!starts || starts.length <= 1) return "";
  let idx = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] <= wordPos) idx = i;
    else break;
  }
  return String.fromCharCode(97 + idx);
}

/** Short range without "Āyah"/"Āyāt" prefix, e.g. "16–20d", "4b–c", "28b–29". */
function formatCompactRange(
  item: RangeLike,
  startsByAyah: Map<number, number[]>,
): string {
  if (item.from === item.to) {
    let startW: number | null = null;
    let endW: number | null = null;
    if (Array.isArray(item.words) && item.words.length >= 2) {
      startW = item.words[0];
      endW = item.words[1];
    } else if (item.startWord !== undefined || item.endWord !== undefined) {
      startW = item.startWord ?? 1;
      endW = item.endWord ?? Number.MAX_SAFE_INTEGER;
    }
    if (startW === null || endW === null || !startsByAyah.has(item.from)) {
      return `${item.from}`;
    }
    const startL = pieceLetterAt(startsByAyah, item.from, startW);
    const endL = pieceLetterAt(startsByAyah, item.from, endW);
    if (!startL) return `${item.from}`;
    return startL === endL
      ? `${item.from}${startL}`
      : `${item.from}${startL}–${endL}`;
  }

  const startSuffix =
    item.startWord !== undefined &&
    item.startWord > 1 &&
    startsByAyah.has(item.from)
      ? pieceLetterAt(startsByAyah, item.from, item.startWord)
      : "";
  const endSuffix =
    item.endWord !== undefined && startsByAyah.has(item.to)
      ? pieceLetterAt(startsByAyah, item.to, item.endWord)
      : "";
  return `${item.from}${startSuffix}–${item.to}${endSuffix}`;
}

function formatFullRange(
  item: RangeLike,
  startsByAyah: Map<number, number[]>,
): string {
  const compact = formatCompactRange(item, startsByAyah);
  return item.from === item.to ? `Āyah ${compact}` : `Āyāt ${compact}`;
}

function formatCombinedFullRange(
  items: RangeLike[],
  startsByAyah: Map<number, number[]>,
): string {
  if (items.length === 0) return "";
  if (items.length === 1) return formatFullRange(items[0], startsByAyah);
  const first = items[0];
  const last = items[items.length - 1];
  const combined: RangeLike = {
    from: first.from,
    to: last.to,
    ...(first.from === last.to &&
    Array.isArray(first.words) &&
    Array.isArray(last.words)
      ? { words: [first.words[0], last.words[1]] }
      : {}),
    ...(first.from !== last.to && first.startWord !== undefined
      ? { startWord: first.startWord }
      : first.from !== last.to &&
          Array.isArray(first.words) &&
          first.words[0] > 1
        ? { startWord: first.words[0] }
        : {}),
    ...(first.from !== last.to && last.endWord !== undefined
      ? { endWord: last.endWord }
      : first.from !== last.to && Array.isArray(last.words)
        ? { endWord: last.words[1] }
        : {}),
  };
  return formatFullRange(combined, startsByAyah);
}

interface CounterState {
  counters: Map<string, number>;
  startsByAyah: Map<number, number[]>;
  cache: Map<string, ResolvedShareLevel>;
}

function nextDisplayPairBase(
  parentPrefix: string,
  depth: number,
  state: CounterState,
): string {
  const current = state.counters.get(parentPrefix) ?? 1;
  state.counters.set(parentPrefix, current + 1);
  return depth === 1 ? `${parentPrefix}${current}` : `${parentPrefix}.${current}`;
}

function resolveInnerGroup(
  group: InnerStructureGroupData,
  meta: {
    crumbLabel: string;
    sectionTitle: string;
    rangeText: string;
    parentPrefix: string;
    depth: number;
  },
  reading: SurahReadingData,
  inheritedInnerMap: Record<string, InnerStructureGroupData>,
  visitedKeys: Set<string>,
  state: CounterState,
): ResolvedShareLevel {
  const mergedInnerMap: Record<string, InnerStructureGroupData> = {
    ...inheritedInnerMap,
    ...(group.innerStructures ?? {}),
  };

  // Lift sub-part views like "A2 · Six parts" onto their matched bands
  const liftedViewIds = new Set<string>();
  const liftedChildrenByParentView = new Map<
    string,
    Map<string, { matchedIndices: number[]; views: InnerStructureViewData[] }>
  >();

  for (const candidate of group.views) {
    const parsed = extractSubViewPrefix(candidate.label);
    if (!parsed || candidate.parts.length === 0) continue;

    for (const parent of group.views) {
      if (parent.id === candidate.id || liftedViewIds.has(parent.id)) continue;

      const matchedIndices: number[] = [];
      parent.parts.forEach((p, idx) => {
        if (p.pair === parsed.prefix || p.label === parsed.prefix) {
          matchedIndices.push(idx);
        }
      });

      if (
        matchedIndices.length === 0 ||
        matchedIndices.length >= parent.parts.length
      ) {
        continue;
      }

      const matchedParts = matchedIndices.map((idx) => parent.parts[idx]);
      const matchedSpan = viewSpan(matchedParts);
      const candSpan = viewSpan(candidate.parts);

      if (
        candSpan.minFrom >= matchedSpan.minFrom &&
        candSpan.maxTo <= matchedSpan.maxTo
      ) {
        liftedViewIds.add(candidate.id);
        const byPrefix =
          liftedChildrenByParentView.get(parent.id) ?? new Map();
        const entry = byPrefix.get(parsed.prefix) ?? {
          matchedIndices,
          views: [],
        };
        entry.views.push({
          ...candidate,
          label: parsed.cleanLabel,
        });
        byPrefix.set(parsed.prefix, entry);
        liftedChildrenByParentView.set(parent.id, byPrefix);
        break;
      }
    }
  }

  const remainingViews = group.views.filter((v) => !liftedViewIds.has(v.id));
  const effectiveViews =
    remainingViews.length > 0 ? remainingViews : group.views;

  const childrenByLabel = new Map<string, ResolvedShareLevel>();

  const resolvedViews: ResolvedShareView[] = effectiveViews.map((rawView) => {
    const viewInnerMap: Record<string, InnerStructureGroupData> = {
      ...mergedInnerMap,
      ...(rawView.innerStructures ?? {}),
    };

    const rawPairToDisplayBase = new Map<string, string>();
    const rawPairToColorSlot = new Map<string, string>();
    let nextColorIdx = 0;

    const assignedDisplayLabels: string[] = [];
    const assignedDisplayPairs: Array<string | null> = [];
    const assignedColorKeys: Array<string | null> = [];

    for (const part of rawView.parts) {
      if (part.role === "opening" || part.pair === null) {
        assignedDisplayLabels.push(part.label);
        assignedDisplayPairs.push(null);
        assignedColorKeys.push(null);
        continue;
      }
      let displayBase = rawPairToDisplayBase.get(part.pair);
      if (!displayBase) {
        displayBase = nextDisplayPairBase(
          meta.parentPrefix,
          meta.depth,
          state,
        );
        rawPairToDisplayBase.set(part.pair, displayBase);
      }
      let colorSlot = rawPairToColorSlot.get(part.pair);
      if (!colorSlot) {
        colorSlot = paletteSlotFromIndex(nextColorIdx++);
        rawPairToColorSlot.set(part.pair, colorSlot);
      }
      assignedDisplayLabels.push(`${displayBase}${extractPrimeSuffix(part.label)}`);
      assignedDisplayPairs.push(displayBase);
      assignedColorKeys.push(colorSlot);
    }

    const liftedForView = liftedChildrenByParentView.get(rawView.id);
    if (liftedForView) {
      for (const [prefix, entry] of liftedForView.entries()) {
        const matchedDisplayLabels = entry.matchedIndices.map(
          (i) => assignedDisplayLabels[i],
        );
        const matchedRawParts = entry.matchedIndices.map(
          (i) => rawView.parts[i],
        );
        const crumbLabel = joinLabels(matchedDisplayLabels);
        const rangeText = formatCombinedFullRange(
          matchedRawParts,
          state.startsByAyah,
        );
        const firstIdx = entry.matchedIndices[0];
        const firstPart = rawView.parts[firstIdx];
        const childPrefix =
          assignedDisplayPairs[firstIdx] ??
          stripPrimeSuffix(matchedDisplayLabels[0]);

        const childLevel = resolveInnerGroup(
          {
            appliesTo: matchedDisplayLabels,
            views: entry.views,
            innerStructures: viewInnerMap,
          },
          {
            crumbLabel,
            sectionTitle: firstPart.title ?? crumbLabel,
            rangeText,
            parentPrefix: childPrefix,
            depth: meta.depth + 1,
          },
          reading,
          viewInnerMap,
          new Set([...visitedKeys, prefix]),
          state,
        );

        childrenByLabel.set(crumbLabel, childLevel);
        childrenByLabel.set(prefix, childLevel);
        for (const i of entry.matchedIndices) {
          childrenByLabel.set(assignedDisplayLabels[i], childLevel);
          childrenByLabel.set(rawView.parts[i].label, childLevel);
        }
      }
    }

    const sections: ResolvedShareSection[] = rawView.parts.map(
      (part: InnerStructurePartData, idx: number) => {
        const displayLabel = assignedDisplayLabels[idx];
        const displayPair = assignedDisplayPairs[idx];
        const colorKey = assignedColorKeys[idx];

        if (part.innerStructure && !visitedKeys.has(part.innerStructure)) {
          const explicitGroup =
            viewInnerMap[part.innerStructure] ??
            reading.innerStructures?.[part.innerStructure];
          if (explicitGroup && explicitGroup.views.length > 0) {
            const childLevel = resolveInnerGroup(
              explicitGroup,
              {
                crumbLabel: displayLabel,
                sectionTitle: part.title ?? displayLabel,
                rangeText: formatFullRange(part, state.startsByAyah),
                parentPrefix: displayPair ?? stripPrimeSuffix(displayLabel),
                depth: meta.depth + 1,
              },
              reading,
              viewInnerMap,
              new Set([...visitedKeys, part.innerStructure]),
              state,
            );
            childrenByLabel.set(displayLabel, childLevel);
            childrenByLabel.set(part.label, childLevel);
          }
        }

        return {
          label: displayLabel,
          rawLabel: part.label,
          pair: displayPair,
          colorKey,
          ...(part.role ? { role: part.role } : {}),
          title: part.title ?? displayLabel,
          range: formatCompactRange(part, state.startsByAyah),
          from: part.from,
          to: part.to,
        };
      },
    );

    return {
      id: rawView.id,
      label: rawView.label,
      shape: rawView.shape,
      credit: rawView.credit,
      note: null,
      sections,
    };
  });

  return {
    isTopLevel: false,
    crumbLabel: meta.crumbLabel,
    sectionTitle: meta.sectionTitle,
    rangeText: meta.rangeText,
    views: resolvedViews,
    childrenByLabel,
  };
}

export function resolveShareLevel(
  surahData: SurahFileData,
  reading: SurahReadingData,
  pathParam: string | undefined,
  tabParam: string | undefined,
): { level: ResolvedShareLevel; view: ResolvedShareView } | null {
  const startsByAyah = buildReadingSplitStarts(reading);
  const topInnerMap = reading.innerStructures ?? {};

  const rawPairToTopLetter = new Map<string, string>();
  const rawPairToColorSlot = new Map<string, string>();
  let nextTopIdx = 0;

  const sectionDisplayLabels: string[] = [];
  const sectionDisplayPairs: Array<string | null> = [];
  const sectionColorKeys: Array<string | null> = [];

  for (const sec of reading.sections) {
    if (sec.role === "opening" || sec.pair === null) {
      sectionDisplayLabels.push(sec.label);
      sectionDisplayPairs.push(null);
      sectionColorKeys.push(null);
      continue;
    }
    let displayLetter = rawPairToTopLetter.get(sec.pair);
    let colorSlot = rawPairToColorSlot.get(sec.pair);
    if (!displayLetter) {
      const idx = nextTopIdx++;
      displayLetter = letterFromIndex(idx);
      colorSlot = paletteSlotFromIndex(idx);
      rawPairToTopLetter.set(sec.pair, displayLetter);
      rawPairToColorSlot.set(sec.pair, colorSlot);
    }
    sectionDisplayLabels.push(`${displayLetter}${extractPrimeSuffix(sec.label)}`);
    sectionDisplayPairs.push(displayLetter);
    sectionColorKeys.push(colorSlot ?? null);
  }

  const state: CounterState = {
    counters: new Map<string, number>(),
    startsByAyah,
    cache: new Map<string, ResolvedShareLevel>(),
  };

  const childrenByLabel = new Map<string, ResolvedShareLevel>();

  const topSections: ResolvedShareSection[] = reading.sections.map(
    (sec: SurahSectionData, idx: number) => {
      const displayLabel = sectionDisplayLabels[idx];
      const displayPair = sectionDisplayPairs[idx];
      const colorKey = sectionColorKeys[idx];

      if (sec.innerStructure) {
        const key = sec.innerStructure;
        let childLevel = state.cache.get(key);
        if (!childLevel) {
          const rawGroup = topInnerMap[key];
          if (rawGroup && rawGroup.views.length > 0) {
            childLevel = resolveInnerGroup(
              rawGroup,
              {
                crumbLabel: displayLabel,
                sectionTitle: sec.title,
                rangeText: formatFullRange(sec, startsByAyah),
                parentPrefix: displayPair ?? stripPrimeSuffix(displayLabel),
                depth: 1,
              },
              reading,
              topInnerMap,
              new Set([key]),
              state,
            );
            state.cache.set(key, childLevel);
          }
        }
        if (childLevel) {
          childrenByLabel.set(displayLabel, childLevel);
          childrenByLabel.set(sec.label, childLevel);
          childrenByLabel.set(key, childLevel);
        }
      }

      return {
        label: displayLabel,
        rawLabel: sec.label,
        pair: displayPair,
        colorKey,
        ...(sec.role ? { role: sec.role } : {}),
        title: sec.title,
        range: formatCompactRange(sec, startsByAyah),
        from: sec.from,
        to: sec.to,
      };
    },
  );

  let cursor: ResolvedShareLevel = {
    isTopLevel: true,
    crumbLabel: surahData.name,
    sectionTitle: surahData.name,
    rangeText: `Āyāt 1–${surahData.ayahCount}`,
    views: [
      {
        id: reading.id,
        label: reading.label,
        shape: reading.shape,
        credit: reading.credit,
        note: reading.note,
        sections: topSections,
      },
    ],
    childrenByLabel,
  };

  if (pathParam && pathParam.trim()) {
    const segments = pathParam
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const seg of segments) {
      const next = cursor.childrenByLabel.get(seg);
      if (!next) return null;
      cursor = next;
    }
  }

  let selectedView = cursor.views[0];
  if (tabParam && tabParam.trim()) {
    const t = tabParam.trim();
    const byId = cursor.views.find((v) => v.id === t);
    const asNum = Number(t);
    const byIndex =
      Number.isInteger(asNum) && asNum >= 0 && asNum < cursor.views.length
        ? cursor.views[asNum]
        : undefined;
    selectedView = byId ?? byIndex ?? selectedView;
  }

  if (!selectedView) return null;
  return { level: cursor, view: selectedView };
}
