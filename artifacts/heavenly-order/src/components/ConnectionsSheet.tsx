import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AyahText,
  InnerStructurePart,
  SurahReading,
  SurahSection,
} from "@workspace/api-client-react";
import { BottomSheet } from "./BottomSheet";
import {
  formatAyahRange,
  formatSectionAyahRange,
  pairColor,
} from "@/lib/pairs";
import { sliceAyahForPart } from "@/lib/partial-ayah";
import {
  renderInlineItalics,
  renderTextWithQuranicSymbols,
} from "@/lib/rich-text";
import {
  buildShapeRows,
  parallelRound,
  sectionConnectionKey,
} from "@/lib/shape-layout";

interface ConnectionsProps {
  open: boolean;
  onClose: () => void;
  pairKey: string | null;
  innerStructureKey?: string | null;
  initialTab: "text" | "inner";
  reading: SurahReading | null;
  ayahs: AyahText[];
  dark: boolean;
  onShareInnerView: (structureKey: string, viewId: string) => void;
}

function formatCredit(credit: string | null | undefined): string | null {
  if (!credit) return null;
  const trimmed = credit.trim().replace(/\.+$/u, "");
  if (!trimmed) return null;
  if (/^proposed by\b/i.test(trimmed)) return trimmed;
  return `Proposed by ${trimmed}`;
}

function ExpandableAyahText({
  text,
  children,
  testId,
}: {
  text: string;
  children: ReactNode;
  testId: string;
}) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const [isLong, setIsLong] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const probe = probeRef.current;
    const parent = root?.parentElement;
    if (!root || !probe || !parent) return;

    const measure = () => {
      probe.style.width = `${parent.clientWidth}px`;
      const probeStyle = window.getComputedStyle(probe);
      const lineHeight =
        Number.parseFloat(probeStyle.lineHeight) ||
        Number.parseFloat(probeStyle.fontSize) * 1.6;
      const lineCount = probe.getBoundingClientRect().height / lineHeight;
      setIsLong(lineCount > 5.05);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [text]);

  useEffect(() => {
    setExpanded(false);
  }, [text]);

  return (
    <span
      ref={rootRef}
      className={isLong ? "relative block" : "relative"}
    >
      <span
        style={
          isLong && !expanded
            ? {
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: 5,
                overflow: "hidden",
              }
            : undefined
        }
      >
        {children}
      </span>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          data-testid={testId}
          className="block min-h-[28px] px-0 border-0 bg-transparent cursor-pointer font-sans text-[12px] font-semibold underline"
          style={{ color: "var(--ho-link)" }}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
      <span
        ref={probeRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          display: "block",
          width: "100%",
          visibility: "hidden",
          pointerEvents: "none",
          whiteSpace: "normal",
          font: "inherit",
          lineHeight: "inherit",
        }}
      >
        {text}
      </span>
    </span>
  );
}

function ConnectionGroups({
  groups,
  prefix,
  expandedGroups,
  onToggleGroup,
}: {
  groups?: Array<{ title: string; items: string[] }>;
  prefix: string;
  expandedGroups: Set<string>;
  onToggleGroup: (key: string) => void;
}) {
  if (!groups?.length) return null;

  return (
    <div className="mt-3 flex flex-col gap-3">
      {groups.map((group, index) => {
        const groupKey = `${prefix}-${index}`;
        const expanded = expandedGroups.has(groupKey);
        const visibleItems = expanded ? group.items : group.items.slice(0, 3);

        return (
          <section key={groupKey}>
            <h3
              className="m-0 font-sans text-[13px] font-semibold"
              style={{ color: "var(--ho-ink)" }}
            >
              {renderTextWithQuranicSymbols(group.title)}
            </h3>
            <ul
              className="m-0 mt-1 list-disc pl-5 font-serif leading-[1.55]"
              style={{ fontSize: "var(--ho-fs2)", color: "var(--ho-text)" }}
            >
              {visibleItems.map((item, itemIndex) => (
                <li key={`${groupKey}-${itemIndex}`} className="mb-1 last:mb-0">
                  {renderInlineItalics(item)}
                </li>
              ))}
            </ul>
            {group.items.length > 3 && (
              <button
                type="button"
                onClick={() => onToggleGroup(groupKey)}
                aria-expanded={expanded}
                data-testid={`button-see-all-${prefix}-${index}`}
                className="mt-1 block min-h-[28px] border-0 bg-transparent px-0 cursor-pointer font-sans text-[12px] font-semibold underline"
                style={{ color: "var(--ho-link)" }}
              >
                {expanded ? "Show less" : `See all ${group.items.length}`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ConnectionsBody({
  open,
  pairKey,
  innerStructureKey,
  initialTab,
  reading,
  ayahs,
  dark,
  onShareInnerView,
}: Omit<ConnectionsProps, "onClose">) {
  const [tab, setTab] = useState<"text" | "inner">(initialTab);
  const [viewId, setViewId] = useState<string | null>(null);
  const [selectedInnerStructureKey, setSelectedInnerStructureKey] = useState<
    string | null
  >(innerStructureKey ?? null);
  const [selectedInnerPair, setSelectedInnerPair] = useState<string | null>(
    null,
  );
  const [expandedParts, setExpandedParts] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedConnectionGroups, setExpandedConnectionGroups] = useState<
    Set<string>
  >(() => new Set());

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setViewId(null);
      setSelectedInnerStructureKey(innerStructureKey ?? null);
      setSelectedInnerPair(null);
      setExpandedParts(new Set());
      setExpandedConnectionGroups(new Set());
    }
  }, [open, pairKey, innerStructureKey, initialTab]);

  if (!open || !pairKey || !reading) return null;

  const { color, tint } = pairColor(pairKey, dark);
  const pairSections = reading.sections.filter(
    (section) => sectionConnectionKey(section) === pairKey,
  );
  const connection = reading.connections?.[pairKey] ?? null;

  const innerStructureOptions: Array<{ key: string; label: string }> = [];
  const innerStructureEntries = Object.entries(reading.innerStructures ?? {});
  for (const section of pairSections) {
    const directKey = section.innerStructure ?? section.label;
    const resolvedKey = reading.innerStructures?.[directKey]
      ? directKey
      : (innerStructureEntries.find(([, group]) =>
          group.appliesTo.some(
            (sectionKey) =>
              section.label === sectionKey || section.pair === sectionKey,
          ),
        )?.[0] ?? null);
    if (
      resolvedKey &&
      !innerStructureOptions.some((option) => option.key === resolvedKey)
    ) {
      innerStructureOptions.push({ key: resolvedKey, label: section.label });
    }
  }
  const selectedStructureKey = [
    selectedInnerStructureKey,
    innerStructureKey,
    innerStructureOptions[0]?.key,
    pairKey,
  ].find(
    (key): key is string =>
      typeof key === "string" &&
      (innerStructureOptions.some((option) => option.key === key) ||
        Boolean(reading.innerStructures?.[key])),
  );
  const innerGroup = selectedStructureKey
    ? reading.innerStructures?.[selectedStructureKey] ?? null
    : null;
  const hasInner = Boolean(innerGroup && innerGroup.views.length > 0);
  const activeView = hasInner
    ? innerGroup!.views.find((v) => v.id === viewId) ?? innerGroup!.views[0]
    : null;

  const showTexts = !hasInner || tab === "text";
  const showInner = hasInner && tab === "inner" && Boolean(activeView);

  const versesInRange = (from: number, to: number) =>
    ayahs.filter((a) => a.number >= from && a.number <= to);
  const getVisiblePartVerses = (key: string, from: number, to: number) => {
    const count = Math.max(0, to - from + 1);
    const isLong = count > 3;
    const expanded = expandedParts.has(key);
    return {
      count,
      isLong,
      expanded,
      verses: versesInRange(from, isLong && !expanded ? from : to),
    };
  };
  const togglePartExpansion = (key: string) => {
    setExpandedParts((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const toggleConnectionGroup = (key: string) => {
    setExpandedConnectionGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const innerGroups: Array<{
    key: string;
    pair: string | null;
    items: InnerStructurePart[];
    showConnection: boolean;
  }> = [];
  if (activeView) {
    if (activeView.shape.toLowerCase() === "parallel") {
      const pairOrder = new Map<string | null, InnerStructurePart[]>();
      for (const part of activeView.parts) {
        const items = pairOrder.get(part.pair) ?? [];
        items.push(part);
        pairOrder.set(part.pair, items);
      }
      for (const [pair, items] of pairOrder) {
        const orderedItems =
          pair === null
            ? items
            : [...items].sort((left, right) => {
                return parallelRound(left.label) - parallelRound(right.label);
              });
        innerGroups.push({
          key: pair ?? items[0]?.label ?? "opening",
          pair,
          items: orderedItems,
          showConnection: true,
        });
      }
    } else {
      const seenPairs = new Set<string | null>();
      for (const part of activeView.parts) {
        innerGroups.push({
          key: `${part.label}-${part.from}-${part.words?.[0] ?? 0}`,
          pair: part.pair,
          items: [part],
          showConnection: !seenPairs.has(part.pair),
        });
        seenPairs.add(part.pair);
      }
    }
  }

  const creditText = formatCredit(activeView?.credit);
  const innerShapeRows = activeView
    ? buildShapeRows({
        shape: activeView.shape,
        sections: activeView.parts.map((part) => ({
          ...part,
          title: part.title ?? part.label,
        })),
      })
    : [];
  const innerRoundCount = Math.max(
    1,
    ...innerShapeRows.map((row) => row.sectionIndexes.length),
  );

  return (
    <div className="flex flex-col gap-[14px]">
      {connection && (
        <div>
          <h2
            className="m-0 mb-1.5 font-serif text-[22px] lg:text-[24px] font-medium"
            style={{ color: "var(--ho-ink)" }}
          >
            {renderTextWithQuranicSymbols(connection.heading)}
          </h2>
          {connection.paragraphs.map((p, idx) => (
            <p
              key={idx}
              className="m-0 mb-2 font-serif leading-[1.55]"
              style={{
                fontSize: "var(--ho-fs2)",
                color: "var(--ho-text)",
              }}
            >
              {renderInlineItalics(p)}
            </p>
          ))}
          <ConnectionGroups
            groups={connection.groups}
            prefix={`connection-${pairKey}`}
            expandedGroups={expandedConnectionGroups}
            onToggleGroup={toggleConnectionGroup}
          />
        </div>
      )}

      {hasInner && (
        <div
          className="flex gap-1.5 rounded-[22px] p-[2px]"
          style={{ background: "var(--ho-well)" }}
        >
          <button
            type="button"
            onClick={() => setTab("text")}
            data-testid="tab-both-texts"
            className="flex-1 min-h-[40px] rounded-[20px] border-0 cursor-pointer font-sans text-[13px] font-semibold transition-colors"
            style={
              tab === "text"
                ? { background: "var(--ho-ink)", color: "var(--ho-card)" }
                : { background: "transparent", color: "var(--ho-ink)" }
            }
          >
            {pairSections.length === 1 ? "Center's text" : "Both texts"}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("inner");
              setSelectedInnerPair(null);
            }}
            data-testid="tab-inner-structure"
            className="flex-1 min-h-[40px] rounded-[20px] border-0 cursor-pointer font-sans text-[13px] font-semibold transition-colors"
            style={
              tab === "inner"
                ? { background: "var(--ho-ink)", color: "var(--ho-card)" }
                : { background: "transparent", color: "var(--ho-ink)" }
            }
          >
            Inner structure
          </button>
        </div>
      )}

      {showTexts && (
        <div className="flex flex-col gap-[14px]">
          {pairSections.map((sec) => {
            const partKey = `text:${sec.label}:${sec.from}-${sec.to}`;
            const { count, isLong, expanded, verses: vs } =
              getVisiblePartVerses(partKey, sec.from, sec.to);
            return (
              <div
                key={`${sec.label}-${sec.from}`}
                className="pt-3"
                style={{ borderTop: "1px solid var(--ho-line)" }}
              >
                <p className="m-0 font-sans text-[13px] font-semibold">
                  {sec.label} · {renderTextWithQuranicSymbols(sec.title)}{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    ·{" "}
                    {formatSectionAyahRange(
                      reading.sections,
                      reading.sections.indexOf(sec),
                    )}
                  </span>
                </p>
                <div
                  className="mt-1.5 font-serif leading-[1.6]"
                  style={{
                    fontSize: "var(--ho-fs2)",
                    color: "var(--ho-text)",
                  }}
                >
                  {vs.map((v) => {
                    const sliced = sliceAyahForPart(reading.sections, sec, v);
                    return (
                      <ExpandableAyahText
                        key={`${sec.label}-${v.verseKey}`}
                        text={sliced.translation}
                        testId={`button-show-more-ayah-${sec.label}-${v.number}`}
                      >
                        {sliced.isFallbackPart ? (
                          <span
                            lang="ar"
                            dir="rtl"
                            className="font-arabic"
                            style={{
                              fontSize: "1.35em",
                              unicodeBidi: "isolate",
                            }}
                          >
                            {sliced.arabic}
                          </span>
                        ) : (
                          renderTextWithQuranicSymbols(sliced.translation)
                        )}
                        {sliced.isFallbackPart && (
                          <span
                            className="font-sans text-[11px] ml-1"
                            style={{ color: "var(--ho-muted)" }}
                          >
                            English split unavailable
                          </span>
                        )}
                        {sliced.showEndMarker && (
                          <sup
                            className="font-sans text-[9px] font-medium mx-[2px]"
                            style={{ color: "var(--ho-muted)" }}
                          >
                            {v.number}
                          </sup>
                        )}{" "}
                      </ExpandableAyahText>
                    );
                  })}
                </div>
                {isLong && (
                  <button
                    type="button"
                    onClick={() => togglePartExpansion(partKey)}
                    data-testid={`button-expand-part-${sec.label}`}
                    className="mt-1 min-h-[32px] px-2 inline-flex items-center rounded-[16px] border-0 cursor-pointer font-sans text-[12px] font-semibold"
                    style={{
                      color: "var(--ho-link)",
                      background: "var(--ho-well)",
                    }}
                  >
                    {expanded ? "Show fewer" : `Show all ${count} āyāt`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showInner && activeView && (
        <div className="flex flex-col gap-[12px]">
          {innerStructureOptions.length > 1 && (
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Choose which section’s inner structure to view"
            >
              {innerStructureOptions.map((option) => {
                const active = option.key === selectedStructureKey;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => {
                      setSelectedInnerStructureKey(option.key);
                      setViewId(null);
                      setSelectedInnerPair(null);
                      setExpandedParts(new Set());
                    }}
                    data-testid={`button-inner-structure-select-${option.label}`}
                    className="min-h-[34px] px-3 rounded-[17px] cursor-pointer font-sans text-[12px] font-semibold"
                    style={{
                      border: `1px solid ${active ? color : "var(--ho-line2)"}`,
                      background: active ? tint : "var(--ho-card)",
                      color: active ? color : "var(--ho-ink)",
                    }}
                  >
                    Inside {option.label}
                  </button>
                );
              })}
            </div>
          )}
          {innerGroup!.views.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <div
                className="overflow-x-auto overscroll-x-contain"
                style={{ WebkitOverflowScrolling: "touch" }}
              >
                <div
                  className="flex w-max min-w-full flex-nowrap gap-2"
                  role="tablist"
                  aria-label="Inner structure views"
                  data-testid="inner-structure-view-tabs"
                >
                  {innerGroup!.views.map((view) => {
                    const active = view.id === activeView.id;
                    return (
                      <button
                        key={view.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setViewId(view.id);
                          setSelectedInnerPair(null);
                          setExpandedParts(new Set());
                        }}
                        data-testid={`button-inner-view-${view.id}`}
                        className="flex-none min-h-[40px] px-3 rounded-[20px] cursor-pointer font-sans text-[13px] font-semibold transition-colors whitespace-nowrap"
                        style={{
                          border: `1px solid ${color}`,
                          background: active ? color : "var(--ho-card)",
                          color: active ? "var(--ho-on-accent)" : color,
                        }}
                      >
                        {view.label.split(/\s*·\s*/u)[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          <h3
            className="m-0 font-serif text-[19px] font-medium leading-[1.25]"
            style={{ color: "var(--ho-ink)" }}
          >
            {activeView.label}
          </h3>
          {creditText && (
            <p
              className="m-0 font-sans text-[12px]"
              style={{ color: "var(--ho-muted)" }}
            >
              {creditText}
            </p>
          )}

          <section
            className="rounded-[12px] border p-3"
            style={{
              background: "var(--ho-card)",
              borderColor: "var(--ho-line2)",
            }}
            aria-label="Shape map"
            data-testid="inner-shape-map"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p
                className="m-0 font-sans text-[12px] font-semibold uppercase tracking-[0.06em]"
                style={{ color: "var(--ho-muted)" }}
              >
                Shape map
              </p>
              <button
                type="button"
                onClick={() => {
                  if (selectedStructureKey && activeView) {
                    onShareInnerView(selectedStructureKey, activeView.id);
                  }
                }}
                data-testid={`button-share-inner-view-${activeView.id}`}
                className="min-h-[34px] px-3 rounded-[17px] border-0 cursor-pointer font-sans text-[12px] font-semibold"
                style={{
                  background: color,
                  color: "var(--ho-on-accent)",
                }}
              >
                Share image
              </button>
            </div>
            {activeView.shape.toLowerCase() === "parallel" &&
              innerRoundCount > 1 && (
                <div
                  className="mb-1.5 grid gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${innerRoundCount}, minmax(0, 1fr))`,
                  }}
                  aria-label="Parallel rounds"
                >
                  {Array.from({ length: innerRoundCount }, (_, index) => (
                    <span
                      key={`inner-round-${index + 1}`}
                      className="text-center font-sans text-[10px] font-semibold uppercase tracking-[0.04em]"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      Round {index + 1}
                    </span>
                  ))}
                </div>
              )}
            <div className="flex flex-col gap-1.5">
              {innerShapeRows.map((row, rowIndex) => {
                const pad = Math.min(row.indentLevel * 14, 42);
                return (
                  <div
                    key={`inner-map-row-${rowIndex}`}
                    className="grid gap-1.5"
                    style={{
                      paddingLeft: row.fullWidth ? 0 : pad,
                      paddingRight: row.fullWidth ? 0 : pad,
                      gridTemplateColumns: `repeat(${row.sectionIndexes.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {row.sectionIndexes.map((partIndex) => {
                      const part = activeView.parts[partIndex];
                      const partColor = pairColor(part.pair ?? part.label, dark);
                      return (
                        <div
                          key={`${part.label}-${partIndex}`}
                          className="flex min-w-0 items-center gap-1.5 rounded-[8px] px-2 py-1.5"
                          style={{
                            background: partColor.tint,
                            color: "var(--ho-ink)",
                          }}
                          title={`${part.label}: ${part.title}`}
                          aria-label={`${part.label}: ${part.title}`}
                        >
                          <span
                            className="shrink-0 rounded-[4px] px-1.5 py-0.5 font-sans text-[10px] font-semibold"
                            style={{
                              background: partColor.color,
                              color: "var(--ho-on-accent)",
                            }}
                          >
                            {part.label}
                          </span>
                          <span
                            className="min-w-0 truncate font-sans text-[10px] font-medium"
                            style={{ color: "var(--ho-muted)" }}
                          >
                            {formatAyahRange(part.from, part.to)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </section>

          {innerGroups.map((group) => {
            const isOpen =
              group.showConnection &&
              group.pair !== null &&
              selectedInnerPair === group.pair;
            const note =
              !group.showConnection || group.pair === null
                ? null
                : (reading.innerConnections?.[group.pair] ?? null);
            return (
              <div
                key={group.key}
                className="flex flex-col gap-[10px] rounded-[12px] px-[14px] py-[12px]"
                style={{
                  background: isOpen ? tint : "var(--ho-card)",
                  border: `1px solid ${isOpen ? color : "var(--ho-line)"}`,
                }}
              >
                {group.items.map((item) => {
                  const partKey = `inner:${activeView.id}:${item.label}:${item.from}-${item.to}`;
                  const { count, isLong, expanded, verses: vs } =
                    getVisiblePartVerses(partKey, item.from, item.to);
                  return (
                    <div key={`${item.label}-${item.from}-${item.words?.[0] ?? 0}`}>
                      <p className="m-0 font-sans text-[12px] font-semibold">
                        {item.role === "opening" ? (
                          <span
                            className="rounded-[4px] px-[6px] py-[2px]"
                            style={{
                              background: "var(--ho-ink)",
                              color: "var(--ho-card)",
                            }}
                          >
                            Opening
                          </span>
                        ) : (
                          item.label
                        )}
                        {item.title ? ` · ${item.title}` : ""}{" "}
                        <span
                          className="font-medium"
                          style={{ color: "var(--ho-muted)" }}
                        >
                          ·{" "}
                          {formatSectionAyahRange(
                            activeView.parts,
                            activeView.parts.indexOf(item),
                          )}
                        </span>
                      </p>
                      <p
                        className="m-0 mt-0.5 font-serif text-[16px] leading-[1.5]"
                        style={{ color: "var(--ho-text)" }}
                      >
                        {vs.map((v) => {
                            const sliced = sliceAyahForPart(
                              activeView.parts,
                              item,
                              v,
                              reading.sections,
                            );
                          return (
                              <span key={`${item.label}-${v.verseKey}`}>
                              {sliced.isFallbackPart ? (
                                <span
                                  lang="ar"
                                  dir="rtl"
                                  className="font-arabic"
                                  style={{
                                    fontSize: "1.35em",
                                    unicodeBidi: "isolate",
                                  }}
                                >
                                  {sliced.arabic}
                                </span>
                              ) : (
                                renderTextWithQuranicSymbols(
                                  sliced.translation,
                                )
                              )}
                              {sliced.isFallbackPart && (
                                <span
                                  className="font-sans text-[11px] ml-1"
                                  style={{ color: "var(--ho-muted)" }}
                                >
                                  English split unavailable
                                </span>
                              )}
                              {sliced.showEndMarker && (
                                <sup
                                  className="font-sans text-[9px] font-medium mx-[2px]"
                                  style={{ color: "var(--ho-muted)" }}
                                >
                                  {v.number}
                                </sup>
                              )}{" "}
                            </span>
                          );
                        })}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => togglePartExpansion(partKey)}
                          data-testid={`button-expand-part-${item.label}`}
                          className="mt-1 min-h-[32px] px-2 inline-flex items-center rounded-[16px] border-0 cursor-pointer font-sans text-[12px] font-semibold"
                          style={{
                            color: "var(--ho-link)",
                            background: "var(--ho-well)",
                          }}
                        >
                          {expanded ? "Show fewer" : `Show all ${count} āyāt`}
                        </button>
                      )}
                    </div>
                  );
                })}

                {isOpen && note && (
                  <div
                    className="pt-2"
                    style={{ borderTop: "1px solid var(--ho-line2)" }}
                  >
                    {note.paragraphs.map((p, idx) => (
                      <p
                        key={idx}
                        className="m-0 mb-1 font-serif text-[16px] leading-[1.5]"
                        style={{ color: "var(--ho-ink)" }}
                      >
                        {renderInlineItalics(p)}
                      </p>
                    ))}
                      <ConnectionGroups
                        groups={note.groups}
                        prefix={`inner-${group.key}`}
                        expandedGroups={expandedConnectionGroups}
                        onToggleGroup={toggleConnectionGroup}
                      />
                  </div>
                )}

                {note && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedInnerPair(isOpen ? null : group.pair)
                    }
                    data-testid={`button-inner-con-${group.pair}`}
                    className="self-start min-h-[36px] px-3 rounded-[18px] cursor-pointer font-sans text-[12px] font-semibold"
                    style={{
                      border: "1px solid var(--ho-line2)",
                      background: "var(--ho-card)",
                      color: "var(--ho-ink)",
                    }}
                  >
                    {isOpen ? "Hide connection" : "Show connection"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Bottom sheet for Phone & Tablet upright (< 1024px) */
export function ConnectionsSheet(props: ConnectionsProps) {
  const { open, onClose, pairKey, reading, dark } = props;
  if (!open || !pairKey || !reading) return null;

  const { color } = pairColor(pairKey, dark);
  const pairSections = reading.sections.filter(
    (section) => sectionConnectionKey(section) === pairKey,
  );
  const sheetTitle = pairSections.map((s) => s.label).join(" and ");

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      ariaLabel="Connections"
      topBarColor={color}
      heightClass="h-[78dvh]"
      header={
        <p
          className="m-0 font-sans text-[12px] font-semibold uppercase tracking-[0.1em]"
          style={{ color: "var(--ho-muted)" }}
        >
          {sheetTitle}
        </p>
      }
    >
      <ConnectionsBody {...props} />
    </BottomSheet>
  );
}

/** Right sliding panel for Tablet sideways & Desktop (1024px+) */
export function ConnectionsPanel(
  props: ConnectionsProps & {
    width: number;
    sticky?: boolean;
    activeSection?: SurahSection | null;
    activeSectionIndex?: number;
    twinSection?: SurahSection | null;
    twinIndex?: number | null;
    onJumpToTwin?: () => void;
  },
) {
  const {
    open,
    onClose,
    pairKey,
    initialTab = "text",
    reading,
    dark,
    width,
    sticky = false,
    activeSection = null,
    activeSectionIndex = 0,
    twinSection = null,
    twinIndex = null,
    onJumpToTwin,
  } = props;
  const { color } = pairColor(pairKey ?? "A", dark);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const pairSections =
    pairKey && reading
      ? reading.sections.filter(
          (section) => sectionConnectionKey(section) === pairKey,
        )
      : [];
  const sheetTitle = pairSections.map((s) => s.label).join(" and ");

  useEffect(() => {
    if (!open || sticky) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, sticky]);

  useEffect(() => {
    if (sticky) bodyRef.current?.scrollTo({ top: 0 });
  }, [activeSectionIndex, initialTab, pairKey, sticky]);

  return (
    <aside
      aria-label="Connections"
      aria-hidden={!open}
      data-testid="connections-panel"
      data-sticky={sticky || undefined}
      style={{
        position: "fixed",
        top: 60,
        bottom: 0,
        right: 0,
        width,
        background: "var(--ho-card)",
        borderLeft: "1px solid var(--ho-line)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        zIndex: 25,
        transition: "transform 0.25s ease",
        transform: `translateX(${open || sticky ? 0 : width + 2}px)`,
      }}
    >
      {open && pairKey && reading && (
        <>
          <div
            aria-hidden="true"
            style={{
              height: 5,
              width: "100%",
              flexShrink: 0,
              background: color,
            }}
          />
          {sticky && activeSection && reading ? (
            <div
              className="flex-none border-b px-5 pb-3 pt-3"
              style={{ borderColor: "var(--ho-line)" }}
            >
              <p
                className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{ color: "var(--ho-muted)" }}
              >
                Connections
              </p>
              <div className="mt-2 flex min-w-0 items-start gap-2">
                <span
                  className="mt-0.5 shrink-0 rounded-[5px] px-2 py-1 font-sans text-[12px] font-semibold"
                  style={{ background: color, color: "var(--ho-on-accent)" }}
                >
                  {activeSection.label}
                </span>
                <div className="min-w-0">
                  <h2
                    className="m-0 font-serif text-[19px] font-medium leading-[1.2]"
                    style={{ color: "var(--ho-ink)" }}
                  >
                    {renderTextWithQuranicSymbols(activeSection.title)}
                  </h2>
                  <p
                    className="m-0 mt-1 font-sans text-[12px]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    {formatSectionAyahRange(
                      reading.sections,
                      activeSectionIndex,
                    )}
                  </p>
                </div>
              </div>
              {twinSection && twinIndex !== null && (
                <a
                  href={`#sec-${twinIndex}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onJumpToTwin?.();
                  }}
                  data-testid="link-panel-twin"
                  aria-label={`Jump to ${twinSection.label}, ${twinSection.title}, ${formatSectionAyahRange(reading.sections, twinIndex)}`}
                  className="mt-3 flex min-h-[48px] items-center gap-2 rounded-[10px] border px-3 no-underline transition-colors hover:bg-black/5"
                  style={{
                    borderColor: "var(--ho-line)",
                    color: "var(--ho-ink)",
                  }}
                >
                  <span
                    className="shrink-0 rounded-[5px] px-2 py-1 font-sans text-[12px] font-semibold"
                    style={{ background: color, color: "var(--ho-on-accent)" }}
                  >
                    {twinSection.label}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-serif text-[15px] leading-tight">
                      {renderTextWithQuranicSymbols(twinSection.title)}
                    </span>
                    <span
                      className="mt-0.5 block font-sans text-[11px]"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      {formatSectionAyahRange(reading.sections, twinIndex)}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-[15px]"
                    style={{ color: "var(--ho-link)" }}
                  >
                    ↓
                  </span>
                </a>
              )}
            </div>
          ) : (
            <div className="flex-none flex items-center justify-between pt-2 pr-2.5 pb-1 pl-6">
              <p
                className="m-0 font-sans text-[12px] font-semibold uppercase tracking-[0.1em]"
                style={{ color: "var(--ho-muted)" }}
              >
                {sheetTitle}
              </p>
              <button
                type="button"
                aria-label="Close connections"
                onClick={onClose}
                data-testid="button-close-connections-panel"
                className="w-[44px] h-[44px] border-0 bg-transparent cursor-pointer flex items-center justify-center"
                style={{ color: "var(--ho-ink)" }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          )}
          <div
            ref={bodyRef}
            className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 lg:px-6"
          >
            <ConnectionsBody {...props} />
          </div>
        </>
      )}
    </aside>
  );
}
