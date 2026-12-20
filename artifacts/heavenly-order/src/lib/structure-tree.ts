import type {
  AyahText,
  ConnectionNote,
  InnerStructureGroup,
  InnerStructurePart,
  InnerStructureView,
  SurahReading,
  SurahSection,
} from "@workspace/api-client-react";
import { formatAyahRange } from "@/lib/pairs";
import type { PartialAyahRangeItem } from "@/lib/partial-ayah";

export interface RawInnerGroup {
  appliesTo: string[];
  views: RawInnerView[];
  innerStructures?: Record<string, RawInnerGroup>;
}

export interface RawInnerView {
  id: string;
  label: string;
  shape: string;
  credit: string | null;
  parts: RawInnerPart[];
  innerStructures?: Record<string, RawInnerGroup>;
}

export interface RawInnerPart extends PartialAyahRangeItem {
  label: string;
  pair: string | null;
  role?: "opening";
  title?: string;
  innerStructure?: string | null;
}

export interface StructureNode extends PartialAyahRangeItem {
  /** Display-relabeled letter/number (e.g. A, A1, A8′, A2.1′). */
  label: string;
  /** Original label from the data file (preserved for lookup/matching). */
  rawLabel: string;
  /** Display-relabeled pair base (e.g. A, A1, A8, A2.1). */
  pair: string | null;
  /** Per-level palette slot (A–J) assigned in order of first pair appearance on this level. */
  colorKey: string | null;
  role?: "opening";
  title: string;
  rangeText: string;
  /** Original key in connections / innerConnections. */
  connectionKey: string | null;
  childLevel: StructureLevel | null;
}

export interface StructureView {
  id: string;
  label: string;
  shape: string;
  credit: string | null;
  parts: StructureNode[];
}

export interface StructureLevel {
  id: string;
  crumbLabel: string;
  eyebrow: string;
  title: string;
  pairForAccent: string | null;
  views: StructureView[];
  /** Connection notes with display labels already swapped in headings and paragraphs. */
  connections: Record<string, ConnectionNote>;
  isTopLevel: boolean;
}

export interface BracketGroup {
  key: string;
  pair: string | null;
  colorKey: string | null;
  memberIndices: number[];
  firstIndex: number;
  lastIndex: number;
  /** -1 for a solo center dot with no vertical line; 0+ for bracket columns from left to right. */
  lane: number;
  hasNote: boolean;
  labelList: string[];
}

export function formatShapeLabel(shape: string | null | undefined): string {
  const s = (shape ?? "").trim();
  if (!s) return "Structure";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

export function formatCreditLine(
  credit: string | null | undefined,
): string | null {
  if (!credit) return null;
  const trimmed = credit.trim().replace(/\.+$/u, "");
  if (!trimmed) return null;
  if (/^(?:proposed by|shared by|based on a proposal by)\b/iu.test(trimmed)) {
    return trimmed;
  }
  return `Proposed by ${trimmed}`;
}

export function formatSummaryLine(view: {
  shape: string;
  parts: Array<{ role?: string }>;
  credit: string | null | undefined;
}): string {
  const partCount = countStructureParts(view.parts);
  const parts: string[] = [
    formatShapeLabel(view.shape),
    `${partCount} ${partCount === 1 ? "part" : "parts"}`,
  ];
  const credit = formatCreditLine(view.credit);
  if (credit) parts.push(credit);
  return parts.join(" · ");
}

function countStructureParts(parts: Array<{ role?: string }>): number {
  return parts.filter((part) => part.role !== "opening").length;
}

function joinLabels(labels: string[]): string {
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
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
  // 0 -> A, 1 -> B, ..., 25 -> Z, 26 -> AA...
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

function isRawInnerGroup(value: unknown): value is RawInnerGroup {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return Array.isArray(candidate.views);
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

// ---------------------------------------------------------------------------
// Display Rule 3: Reading-wide split āyah lettering
// ---------------------------------------------------------------------------

interface ReadingSplitContext {
  /** Map from āyah number -> sorted unique piece start word positions (always begins with 1). */
  pieceStartsByAyah: Map<number, number[]>;
  /** Map from āyah number -> total word count from live Quran Foundation data. */
  wordCountsByAyah: Map<number, number>;
}

function buildReadingSplitContext(
  reading: SurahReading,
  ayahs: AyahText[],
): ReadingSplitContext {
  const wordCountsByAyah = new Map<number, number>();
  for (const a of ayahs) {
    const count = a.words?.filter((w) => w.position > 0).length ?? 0;
    if (count > 0) wordCountsByAyah.set(a.number, count);
  }

  const splitPoints = new Map<number, Set<number>>();
  const addSplit = (ayahNum: number, wordPos: number) => {
    if (!Number.isInteger(wordPos) || wordPos <= 1) return;
    const total = wordCountsByAyah.get(ayahNum);
    if (total !== undefined && wordPos > total) return;
    const set = splitPoints.get(ayahNum) ?? new Set<number>();
    set.add(wordPos);
    splitPoints.set(ayahNum, set);
  };

  const visitItem = (item: PartialAyahRangeItem) => {
    if (
      item.from === item.to &&
      Array.isArray(item.words) &&
      item.words.length >= 2
    ) {
      if (item.words[0] > 1) addSplit(item.from, item.words[0]);
      const total = wordCountsByAyah.get(item.from);
      if (total !== undefined && item.words[1] < total) {
        addSplit(item.from, item.words[1] + 1);
      }
    }
    if (item.startWord !== undefined && item.startWord > 1) {
      addSplit(item.from, item.startWord);
    }
    if (item.endWord !== undefined) {
      const total = wordCountsByAyah.get(item.to);
      if (total === undefined || item.endWord < total) {
        addSplit(item.to, item.endWord + 1);
      }
    }
  };

  const visitedGroups = new Set<unknown>();
  const visitGroup = (group: unknown) => {
    if (!isRawInnerGroup(group) || visitedGroups.has(group)) return;
    visitedGroups.add(group);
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

  const pieceStartsByAyah = new Map<number, number[]>();
  for (const [ayahNum, points] of splitPoints.entries()) {
    const sorted = [1, ...[...points].sort((a, b) => a - b)];
    pieceStartsByAyah.set(ayahNum, sorted);
  }

  return { pieceStartsByAyah, wordCountsByAyah };
}

function pieceLetterAt(
  ctx: ReadingSplitContext,
  ayahNum: number,
  wordPos: number,
): string {
  const starts = ctx.pieceStartsByAyah.get(ayahNum);
  if (!starts || starts.length <= 1) return "";
  let idx = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] <= wordPos) idx = i;
    else break;
  }
  return String.fromCharCode(97 + idx);
}

function formatReadingAyahRange(
  item: PartialAyahRangeItem,
  ctx: ReadingSplitContext,
): string {
  if (item.from === item.to) {
    const total = ctx.wordCountsByAyah.get(item.from);
    let startW: number | null = null;
    let endW: number | null = null;

    if (Array.isArray(item.words) && item.words.length >= 2) {
      startW = item.words[0];
      endW = item.words[1];
    } else if (item.startWord !== undefined || item.endWord !== undefined) {
      startW = item.startWord ?? 1;
      endW = item.endWord ?? (total ?? Number.MAX_SAFE_INTEGER);
    }

    if (startW === null || endW === null) {
      return `Āyah ${item.from}`;
    }

    const coversFullAyah =
      startW <= 1 && (total !== undefined ? endW >= total : endW >= 1e9);
    if (coversFullAyah || !ctx.pieceStartsByAyah.has(item.from)) {
      return `Āyah ${item.from}`;
    }

    const startLetter = pieceLetterAt(ctx, item.from, startW);
    const endLetter = pieceLetterAt(ctx, item.from, endW);
    if (!startLetter) return `Āyah ${item.from}`;
    if (startLetter === endLetter) return `Āyah ${item.from}${startLetter}`;
    return `Āyah ${item.from}${startLetter}–${endLetter}`;
  }

  // Multi-āyah range
  let startSuffix = "";
  if (
    item.startWord !== undefined &&
    item.startWord > 1 &&
    ctx.pieceStartsByAyah.has(item.from)
  ) {
    startSuffix = pieceLetterAt(ctx, item.from, item.startWord);
  }

  let endSuffix = "";
  if (item.endWord !== undefined && ctx.pieceStartsByAyah.has(item.to)) {
    const total = ctx.wordCountsByAyah.get(item.to);
    if (total === undefined || item.endWord < total) {
      endSuffix = pieceLetterAt(ctx, item.to, item.endWord);
    }
  }

  return `Āyāt ${item.from}${startSuffix}–${item.to}${endSuffix}`;
}

function formatCombinedReadingRange(
  items: PartialAyahRangeItem[],
  ctx: ReadingSplitContext,
): string {
  if (items.length === 0) return "";
  if (items.length === 1) return formatReadingAyahRange(items[0], ctx);

  const first = items[0];
  const last = items[items.length - 1];
  const combined: PartialAyahRangeItem = {
    from: first.from,
    to: last.to,
    ...(first.from === last.to &&
    Array.isArray(first.words) &&
    Array.isArray(last.words)
      ? { words: [first.words[0], last.words[1]] }
      : {}),
    ...(first.from !== last.to && first.startWord !== undefined
      ? { startWord: first.startWord }
      : first.from !== last.to && Array.isArray(first.words) && first.words[0] > 1
        ? { startWord: first.words[0] }
        : {}),
    ...(first.from !== last.to && last.endWord !== undefined
      ? { endWord: last.endWord }
      : first.from !== last.to && Array.isArray(last.words)
        ? { endWord: last.words[1] }
        : {}),
  };
  return formatReadingAyahRange(combined, ctx);
}

// ---------------------------------------------------------------------------
// Display Rule 2: Connection text label swapping
// ---------------------------------------------------------------------------

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rewriteTextWithLabelMap(
  text: string,
  singleLetterMap: Map<string, string>,
  multiCharMap: Map<string, string>,
): string {
  if (!text) return text;
  if (singleLetterMap.size === 0 && multiCharMap.size === 0) return text;

  const patterns: string[] = [];

  // 1. Bracketed single letters like [H] -> [A]
  if (singleLetterMap.size > 0) {
    const singleKeys = [...singleLetterMap.keys()].map(escapeRegex).join("|");
    patterns.push(`\\[(${singleKeys})\\]`);
  }

  // 2. Multi-char labels (have a digit or prime: B′, H′, A2.1, D1″, etc.)
  //    Match whole label only, longest first so A2.1′ beats A2.1 beats A2.
  if (multiCharMap.size > 0) {
    const multiKeys = [...multiCharMap.keys()]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegex)
      .join("|");
    patterns.push(`(?<![A-Za-z0-9.])(${multiKeys})(?![A-Za-z0-9.′’'″"])`);
  }

  if (patterns.length === 0) return text;
  const regex = new RegExp(patterns.join("|"), "gu");

  return text.replace(regex, (fullMatch, bracketLetter?: string) => {
    if (bracketLetter !== undefined) {
      const mapped = singleLetterMap.get(bracketLetter);
      return mapped ? `[${mapped}]` : fullMatch;
    }
    const mapped = multiCharMap.get(fullMatch);
    return mapped ?? fullMatch;
  });
}

function buildReplacementMaps(rawToDisplay: Map<string, string>): {
  singleLetterMap: Map<string, string>;
  multiCharMap: Map<string, string>;
} {
  const singleLetterMap = new Map<string, string>();
  const multiCharMap = new Map<string, string>();

  for (const [raw, display] of rawToDisplay.entries()) {
    if (!raw || raw === display) continue;
    if (/^[A-Za-z]$/.test(raw)) {
      singleLetterMap.set(raw, display);
    } else if (/[\d′’'″"]/u.test(raw)) {
      multiCharMap.set(raw, display);
      // Also accept ASCII/curly prime variants in prose (e.g. H' or H’ for H′)
      if (raw.includes("′")) {
        multiCharMap.set(raw.replaceAll("′", "'"), display);
        multiCharMap.set(raw.replaceAll("′", "’"), display);
      }
      if (raw.includes("″")) {
        multiCharMap.set(raw.replaceAll("″", '"'), display);
      }
    }
  }

  return { singleLetterMap, multiCharMap };
}

function rewriteConnectionsRecord(
  connections: Record<string, ConnectionNote>,
  rawToDisplay: Map<string, string>,
): Record<string, ConnectionNote> {
  const { singleLetterMap, multiCharMap } = buildReplacementMaps(rawToDisplay);
  if (singleLetterMap.size === 0 && multiCharMap.size === 0) {
    return connections;
  }
  const rewrite = (s: string) =>
    rewriteTextWithLabelMap(s, singleLetterMap, multiCharMap);

  const out: Record<string, ConnectionNote> = {};
  for (const [key, note] of Object.entries(connections)) {
    out[key] = {
      heading: rewrite(note.heading),
      paragraphs: note.paragraphs.map(rewrite),
      ...(note.groups
        ? {
            groups: note.groups.map((g) => ({
              title: rewrite(g.title),
              items: g.items.map(rewrite),
            })),
          }
        : {}),
    };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Recursive level builder with Display Rule 1 (continuous relabeling) +
// Fix 1 (per-level pair palette colors)
// ---------------------------------------------------------------------------

interface RelabelingState {
  /** Next number to assign under each parent prefix (e.g. "A" -> 1, 2, 3...; "A2" -> 1, 2, 3...). */
  counters: Map<string, number>;
  /** Top-level raw label -> display label mapping (always in scope for connection text). */
  topLabelMap: Map<string, string>;
  /** Reading-wide raw label -> display label mapping (fallback for cross-references). */
  globalLabelMap: Map<string, string>;
  /** Reading-wide split āyah lettering context. */
  splitCtx: ReadingSplitContext;
  /** Cache for shared explicit innerStructure keys so twins pointing to the same key don't double-count. */
  resolvedGroupCache: Map<string, StructureLevel>;
}

function nextDisplayPairBase(
  parentPrefix: string,
  depth: number,
  state: RelabelingState,
): string {
  const current = state.counters.get(parentPrefix) ?? 1;
  state.counters.set(parentPrefix, current + 1);
  // Depth 1 (directly inside a top-level letter A): A1, A2, A3...
  // Depth 2+ (inside A2, A2.1, etc.): A2.1, A2.2... / A2.1.1...
  return depth === 1 ? `${parentPrefix}${current}` : `${parentPrefix}.${current}`;
}

function resolveInnerGroup(
  group: RawInnerGroup,
  meta: {
    id: string;
    crumbLabel: string;
    eyebrow: string;
    title: string;
    parentPrefix: string;
    depth: number;
    pairForAccent: string | null;
  },
  reading: SurahReading,
  inheritedInnerMap: Record<string, RawInnerGroup>,
  visitedKeys: Set<string>,
  state: RelabelingState,
): StructureLevel {
  const mergedInnerMap: Record<string, RawInnerGroup> = {
    ...inheritedInnerMap,
    ...(group.innerStructures ?? {}),
  };

  // Detect sub-part views (like "A2 · Six parts" in al-Mujādilah) that refine
  // specific bands of an earlier view in the same group.
  const liftedViewIds = new Set<string>();
  const liftedChildrenByParentView = new Map<
    string,
    Map<string, { matchedIndices: number[]; views: RawInnerView[] }>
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

  const levelLabelMap = new Map<string, string>(state.topLabelMap);

  const resolvedViews: StructureView[] = effectiveViews.map((rawView) => {
    const viewInnerMap: Record<string, RawInnerGroup> = {
      ...mergedInnerMap,
      ...(rawView.innerStructures ?? {}),
    };

    // Assign display pair bases & per-level palette colors in order of first appearance
    const rawPairToDisplayBase = new Map<string, string>();
    const rawPairToColorSlot = new Map<string, string>();
    let nextColorIdx = 0;

    const assignedDisplayLabels: string[] = [];
    const assignedDisplayPairs: Array<string | null> = [];
    const assignedColorKeys: Array<string | null> = [];

    for (const part of rawView.parts) {
      if (part.role === "opening" || part.pair === null) {
        assignedDisplayLabels.push(
          part.role === "opening" ? "Opening" : part.label,
        );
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

      const prime = extractPrimeSuffix(part.label);
      const displayLabel = `${displayBase}${prime}`;

      assignedDisplayLabels.push(displayLabel);
      assignedDisplayPairs.push(displayBase);
      assignedColorKeys.push(colorSlot);

      levelLabelMap.set(part.label, displayLabel);
      state.globalLabelMap.set(part.label, displayLabel);
      if (part.pair !== part.label) {
        levelLabelMap.set(part.pair, displayBase);
        state.globalLabelMap.set(part.pair, displayBase);
      }
    }

    // Build lifted child levels (e.g. A2 and A2′ in al-Mujādilah) using their NEW display labels
    const liftedForView = liftedChildrenByParentView.get(rawView.id);
    const liftedLevelByIndex = new Map<number, StructureLevel>();
    if (liftedForView) {
      for (const [prefix, entry] of liftedForView.entries()) {
        const matchedDisplayLabels = entry.matchedIndices.map(
          (i) => assignedDisplayLabels[i],
        );
        const matchedRawParts = entry.matchedIndices.map(
          (i) => rawView.parts[i],
        );
        const crumbLabel = joinLabels(matchedDisplayLabels);
        const combinedRange = formatCombinedReadingRange(
          matchedRawParts,
          state.splitCtx,
        );
        const firstIdx = entry.matchedIndices[0];
        const firstPart = rawView.parts[firstIdx];
        const childParentPrefix =
          assignedDisplayPairs[firstIdx] ??
          stripPrimeSuffix(matchedDisplayLabels[0]);

        const childGroup: RawInnerGroup = {
          appliesTo: matchedDisplayLabels,
          views: entry.views,
          innerStructures: viewInnerMap,
        };
        const childLevel = resolveInnerGroup(
          childGroup,
          {
            id: `${meta.id}/${rawView.id}/${prefix}`,
            crumbLabel,
            eyebrow: `Inside ${crumbLabel} · ${combinedRange}`,
            title: firstPart.title ?? crumbLabel,
            parentPrefix: childParentPrefix,
            depth: meta.depth + 1,
            pairForAccent: assignedColorKeys[firstIdx] ?? null,
          },
          reading,
          viewInnerMap,
          new Set([...visitedKeys, prefix]),
          state,
        );
        for (const idx of entry.matchedIndices) {
          liftedLevelByIndex.set(idx, childLevel);
        }
      }
    }

    const parts: StructureNode[] = rawView.parts.map((part, idx) => {
      const rangeText = formatReadingAyahRange(part, state.splitCtx);
      const scopedConnectionKey =
        part.pair === null ? null : `${rawView.id}:${part.pair}`;
      const connectionKey =
        part.role === "opening"
          ? null
          : scopedConnectionKey && reading.innerConnections?.[scopedConnectionKey]
            ? scopedConnectionKey
            : part.pair;
      const displayLabel = assignedDisplayLabels[idx];
      const displayPair = assignedDisplayPairs[idx];
      const colorKey = assignedColorKeys[idx];

      let childLevel: StructureLevel | null =
        liftedLevelByIndex.get(idx) ?? null;

      if (!childLevel && part.innerStructure) {
        const key = part.innerStructure;
        if (!visitedKeys.has(key)) {
          const explicitGroup =
            viewInnerMap[key] ??
            (reading.innerStructures?.[key] as unknown as
              | RawInnerGroup
              | undefined);
          if (isRawInnerGroup(explicitGroup) && explicitGroup.views.length > 0) {
            const childParentPrefix =
              displayPair ?? stripPrimeSuffix(displayLabel);
            childLevel = resolveInnerGroup(
              explicitGroup,
              {
                id: `${meta.id}/${rawView.id}/${key}`,
                crumbLabel: displayLabel,
                eyebrow: `Inside ${displayLabel} · ${rangeText}`,
                title: part.title ?? displayLabel,
                parentPrefix: childParentPrefix,
                depth: meta.depth + 1,
                pairForAccent: colorKey,
              },
              reading,
              viewInnerMap,
              new Set([...visitedKeys, key]),
              state,
            );
          }
        }
      }

      return {
        label: displayLabel,
        rawLabel: part.label,
        pair: displayPair,
        colorKey,
        ...(part.role ? { role: part.role } : {}),
        title: part.title ?? displayLabel,
        from: part.from,
        to: part.to,
        ...(part.words ? { words: part.words } : {}),
        ...(part.startWord !== undefined ? { startWord: part.startWord } : {}),
        ...(part.endWord !== undefined ? { endWord: part.endWord } : {}),
        ...(part.enStartsAt !== undefined
          ? { enStartsAt: part.enStartsAt }
          : {}),
        rangeText,
        connectionKey,
        childLevel,
      };
    });

    return {
      id: rawView.id,
      label: rawView.label,
      shape: rawView.shape,
      credit: rawView.credit,
      parts,
    };
  });

  // Rewrite connection notes using level-scoped map (with global fallback)
  const mergedForNotes = new Map<string, string>(state.globalLabelMap);
  for (const [k, v] of levelLabelMap.entries()) {
    mergedForNotes.set(k, v);
  }

  return {
    id: meta.id,
    crumbLabel: meta.crumbLabel,
    eyebrow: meta.eyebrow,
    title: meta.title,
    pairForAccent: meta.pairForAccent,
    views: resolvedViews,
    connections: rewriteConnectionsRecord(
      reading.innerConnections ?? {},
      mergedForNotes,
    ),
    isTopLevel: false,
  };
}

/**
 * Builds the top-level StructureLevel for a SurahReading, applying:
 * - Display Rule 1 (continuous relabeling starting from A, keeping primes,
 *   numbering inner parts continuously across tabs and twins under each letter)
 * - Display Rule 2 (swapping labels in connection headings & paragraphs)
 * - Display Rule 3 (reading-wide split āyah lettering across all levels)
 * - Fix 1 (per-level pair palette colors in order of first appearance)
 */
export function buildTopLevelForReading(
  reading: SurahReading,
  surahName: string,
  ayahs: AyahText[] = [],
): StructureLevel {
  const splitCtx = buildReadingSplitContext(reading, ayahs);
  const topInnerMap = (reading.innerStructures ?? {}) as unknown as Record<
    string,
    RawInnerGroup
  >;

  // First pass: assign top-level letters (A, B, C...) and palette slots in order of appearance
  const rawPairToTopLetter = new Map<string, string>();
  const rawPairToColorSlot = new Map<string, string>();
  let nextTopIdx = 0;

  const topLabelMap = new Map<string, string>();
  const sectionDisplayLabels: string[] = [];
  const sectionDisplayPairs: Array<string | null> = [];
  const sectionColorKeys: Array<string | null> = [];

  for (const sec of reading.sections) {
    if (sec.role === "opening" || sec.pair === null) {
      sectionDisplayLabels.push(
        sec.role === "opening" ? "Opening" : sec.label,
      );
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
    const prime = extractPrimeSuffix(sec.label);
    const displayLabel = `${displayLetter}${prime}`;

    sectionDisplayLabels.push(displayLabel);
    sectionDisplayPairs.push(displayLetter);
    sectionColorKeys.push(colorSlot ?? null);

    topLabelMap.set(sec.label, displayLabel);
    topLabelMap.set(sec.pair, displayLetter);
  }

  const state: RelabelingState = {
    counters: new Map<string, number>(),
    topLabelMap,
    globalLabelMap: new Map<string, string>(topLabelMap),
    splitCtx,
    resolvedGroupCache: new Map<string, StructureLevel>(),
  };

  // Second pass: resolve each section and its inner structures in reading order
  // so numbering continues cleanly across tabs and twins under the same base letter.
  const parts: StructureNode[] = reading.sections.map(
    (sec: SurahSection, idx: number) => {
      const rangeText = formatReadingAyahRange(sec, splitCtx);
      const connectionKey = sec.role === "opening" ? null : sec.pair;
      const displayLabel = sectionDisplayLabels[idx];
      const displayPair = sectionDisplayPairs[idx];
      const colorKey = sectionColorKeys[idx];

      let childLevel: StructureLevel | null = null;
      if (sec.innerStructure) {
        const key = sec.innerStructure;
        const cached = state.resolvedGroupCache.get(key);
        if (cached) {
          childLevel = cached;
        } else {
          const rawGroup = topInnerMap[key];
          if (isRawInnerGroup(rawGroup) && rawGroup.views.length > 0) {
            const parentPrefix = displayPair ?? stripPrimeSuffix(displayLabel);
            childLevel = resolveInnerGroup(
              rawGroup,
              {
                id: `${reading.id}/${key}`,
                crumbLabel: displayLabel,
                eyebrow: `Inside ${displayLabel} · ${rangeText}`,
                title: sec.title,
                parentPrefix,
                depth: 1,
                pairForAccent: colorKey,
              },
              reading,
              topInnerMap,
              new Set([key]),
              state,
            );
            state.resolvedGroupCache.set(key, childLevel);
          }
        }
      }

      return {
        label: displayLabel,
        rawLabel: sec.label,
        pair: displayPair,
        colorKey,
        ...(sec.role ? { role: sec.role } : {}),
        title: sec.title,
        from: sec.from,
        to: sec.to,
        ...(sec.words ? { words: sec.words } : {}),
        ...(sec.startWord !== undefined ? { startWord: sec.startWord } : {}),
        ...(sec.endWord !== undefined ? { endWord: sec.endWord } : {}),
        ...(sec.enStartsAt !== undefined
          ? { enStartsAt: sec.enStartsAt }
          : {}),
        rangeText,
        connectionKey,
        childLevel,
      };
    },
  );

  return {
    id: reading.id,
    crumbLabel: surahName,
    eyebrow: "",
    title: surahName,
    pairForAccent: null,
    views: [
      {
        id: reading.id,
        label: reading.label,
        shape: reading.shape,
        credit: reading.credit,
        parts,
      },
    ],
    connections: rewriteConnectionsRecord(
      reading.connections ?? {},
      state.globalLabelMap,
    ),
    isTopLevel: true,
  };
}

/**
 * Formats the "N parts inside" (plus "· M readings" when > 1 view) badge text.
 */
export function formatInnerBadge(childLevel: StructureLevel): string {
  const firstViewParts = countStructureParts(childLevel.views[0]?.parts ?? []);
  const viewCount = childLevel.views.length;
  const partsText = `${firstViewParts} ${firstViewParts === 1 ? "part" : "parts"} inside`;
  if (viewCount > 1) {
    return `${partsText} · ${viewCount} readings`;
  }
  return partsText;
}

/**
 * Computes right-side bracket lanes for a list of sections/parts:
 * - Multi-member pairs/groups are sorted shortest-span first and placed into the
 *   innermost non-overlapping lane (lane 0 = closest to bands). Thus mirrors/rings
 *   produce crisp nested brackets, and 2- or 3-round parallels produce cleanly
 *   separated parallel brackets.
 * - Solo center sections that have a connection note get lane = -1 (a round dot
 *   at the band edge with no vertical line) so their connection is tappable too.
 */
export function computeBrackets(
  parts: StructureNode[],
  connections: Record<string, ConnectionNote>,
): { brackets: BracketGroup[]; laneCount: number } {
  const byKey = new Map<
    string,
    {
      pair: string | null;
      colorKey: string | null;
      indices: number[];
      labels: string[];
    }
  >();

  parts.forEach((part, idx) => {
    if (part.role === "opening" || part.pair === null) return;
    const key = part.connectionKey;
    if (!key) return;
    const entry = byKey.get(key) ?? {
      pair: part.pair,
      colorKey: part.colorKey,
      indices: [],
      labels: [],
    };
    entry.indices.push(idx);
    entry.labels.push(part.label);
    byKey.set(key, entry);
  });

  const multiGroups: Array<{
    key: string;
    pair: string | null;
    colorKey: string | null;
    indices: number[];
    labels: string[];
    first: number;
    last: number;
    span: number;
    hasNote: boolean;
  }> = [];

  const soloGroups: BracketGroup[] = [];

  for (const [key, entry] of byKey.entries()) {
    const hasNote = Boolean(connections[key]);
    if (entry.indices.length > 1) {
      const first = entry.indices[0];
      const last = entry.indices[entry.indices.length - 1];
      multiGroups.push({
        key,
        pair: entry.pair,
        colorKey: entry.colorKey,
        indices: entry.indices,
        labels: entry.labels,
        first,
        last,
        span: last - first,
        hasNote,
      });
    } else if (hasNote) {
      const idx = entry.indices[0];
      soloGroups.push({
        key,
        pair: entry.pair,
        colorKey: entry.colorKey,
        memberIndices: [idx],
        firstIndex: idx,
        lastIndex: idx,
        lane: -1,
        hasNote: true,
        labelList: entry.labels,
      });
    }
  }

  // Shortest span first so inner mirror pairs take lane 0 (closest to bands)
  multiGroups.sort((a, b) => a.span - b.span || a.first - b.first);

  const laneIntervals: Array<Array<[number, number]>> = [];
  const placedMulti: BracketGroup[] = [];

  for (const g of multiGroups) {
    let chosenLane = -1;
    for (let lane = 0; lane < laneIntervals.length; lane++) {
      const overlaps = laneIntervals[lane].some(
        ([s, e]) => g.first <= e && g.last >= s,
      );
      if (!overlaps) {
        chosenLane = lane;
        break;
      }
    }
    if (chosenLane === -1) {
      chosenLane = laneIntervals.length;
      laneIntervals.push([]);
    }
    laneIntervals[chosenLane].push([g.first, g.last]);
    placedMulti.push({
      key: g.key,
      pair: g.pair,
      colorKey: g.colorKey,
      memberIndices: g.indices,
      firstIndex: g.first,
      lastIndex: g.last,
      lane: chosenLane,
      hasNote: g.hasNote,
      labelList: g.labels,
    });
  }

  // Sort back by firstIndex for predictable DOM/tab order
  const brackets = [...placedMulti, ...soloGroups].sort(
    (a, b) => a.firstIndex - b.firstIndex,
  );

  return {
    brackets,
    laneCount: laneIntervals.length,
  };
}

export function formatAyahRangeFallback(from: number, to: number): string {
  return formatAyahRange(from, to);
}

export type { InnerStructureGroup, InnerStructurePart, InnerStructureView };
