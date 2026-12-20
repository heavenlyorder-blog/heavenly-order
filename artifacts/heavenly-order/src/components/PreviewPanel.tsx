import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import type {
  AyahText,
  ConnectionNote,
  SurahDetail,
} from "@workspace/api-client-react";
import { pairColor } from "@/lib/pairs";
import { sliceAyahForPart } from "@/lib/partial-ayah";
import {
  renderInlineItalics,
  renderTextWithQuranicSymbols,
} from "@/lib/rich-text";
import { parallelRound } from "@/lib/shape-layout";
import type { StructureNode } from "@/lib/structure-tree";

export type PreviewTextMode = "translation" | "arabic" | "both";

export type PreviewPanelState =
  | { kind: "empty" }
  | { kind: "connections"; connectionKey: string }
  | { kind: "reading"; partIndex: number };

const MODE_OPTIONS: Array<{ value: PreviewTextMode; label: string }> = [
  { value: "translation", label: "Translation" },
  { value: "arabic", label: "Arabic" },
  { value: "both", label: "Both" },
];

interface PreviewPanelProps {
  state: PreviewPanelState;
  parts: StructureNode[];
  connections: Record<string, ConnectionNote>;
  ayahs: AyahText[];
  preface?: SurahDetail["preface"];
  highlightAyah?: number | null;
  mode: PreviewTextMode;
  onModeChange: (mode: PreviewTextMode) => void;
  dark: boolean;
  isDefaultTranslation?: boolean;
  bookmarkedSet: Set<number>;
  activePopoverAyah: number | null;
  playingAyah: number | null;
  isPlaying: boolean;
  isSectionPlaying: (part: StructureNode) => boolean;
  onListenToSection: (part: StructureNode) => void;
  onAyahTap: (
    e: React.MouseEvent<HTMLButtonElement>,
    ayahNum: number,
    pair: string,
  ) => void;
  onStepReading: (nextIndex: number) => void;
  onClose: () => void;
}

function ModeSwitch({
  mode,
  onModeChange,
}: {
  mode: PreviewTextMode;
  onModeChange: (mode: PreviewTextMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Text display mode"
      className="inline-flex gap-[2px] rounded-[20px] p-[3px]"
      style={{ background: "var(--ho-well)" }}
    >
      {MODE_OPTIONS.map((opt) => {
        const active = mode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onModeChange(opt.value)}
            data-testid={`panel-mode-${opt.value}`}
            className="min-h-[32px] px-3 rounded-[17px] border-0 cursor-pointer font-sans text-[12px] font-semibold transition-colors"
            style={
              active
                ? { background: "var(--ho-ink)", color: "var(--ho-card)" }
                : { background: "transparent", color: "var(--ho-ink)" }
            }
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function PreviewPanel({
  state,
  parts,
  connections,
  ayahs,
  preface,
  highlightAyah = null,
  mode,
  onModeChange,
  dark,
  isDefaultTranslation = true,
  bookmarkedSet,
  activePopoverAyah,
  playingAyah,
  isPlaying,
  isSectionPlaying,
  onListenToSection,
  onAyahTap,
  onStepReading,
  onClose,
}: PreviewPanelProps) {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () => new Set(),
  );
  const playingAyahElRef = useRef<HTMLDivElement | null>(null);
  const highlightAyahElRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (highlightAyah == null) return;
    const raf = window.requestAnimationFrame(() => {
      highlightAyahElRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [highlightAyah, state]);

  useEffect(() => {
    setExpandedGroups(new Set());
  }, [state]);

  // Smoothly keep the currently playing āyah visible inside the panel
  useEffect(() => {
    if (!isPlaying || playingAyah === null) return;
    const el = playingAyahElRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [isPlaying, playingAyah, state]);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderArabicMarker = (
    v: AyahText,
    pair: string,
    color: string,
    tint: string,
  ) => {
    if (!v.arabicEndMarker) return null;
    const activePop = activePopoverAyah === v.number;
    const isBookmarked = bookmarkedSet.has(v.number);
    const highlighted = activePop || isBookmarked;
    return (
      <>
        {" "}
        <button
          type="button"
          dir="ltr"
          aria-label={`Āyah ${v.number}${isBookmarked ? ", bookmarked" : ""}. Options`}
          onClick={(e) => onAyahTap(e, v.number, pair)}
          data-testid={`panel-ayah-ar-${v.number}`}
          className="inline border-0 px-[2px] py-[2px] m-0 bg-transparent cursor-pointer font-arabic rounded-[6px]"
          style={{
            fontSize: "0.85em",
            lineHeight: 1,
            color: highlighted ? color : "var(--ho-muted)",
            background: highlighted ? tint : "transparent",
            boxShadow: activePop ? `inset 0 0 0 1px ${color}` : undefined,
          }}
        >
          ﴾{v.arabicEndMarker}﴿
        </button>
      </>
    );
  };

  const renderEnglishMarker = (
    v: AyahText,
    pair: string,
    color: string,
    tint: string,
  ) => {
    const activePop = activePopoverAyah === v.number;
    const isBookmarked = bookmarkedSet.has(v.number);
    const highlighted = activePop || isBookmarked;
    return (
      <button
        type="button"
        aria-label={`Āyah ${v.number}${isBookmarked ? ", bookmarked" : ""}. Options`}
        onClick={(e) => onAyahTap(e, v.number, pair)}
        data-testid={`panel-ayah-en-${v.number}`}
        className="inline border-0 px-[2px] py-[3px] m-0 cursor-pointer font-arabic text-[16px] leading-none rounded-[6px]"
        style={{
          color: highlighted ? color : "var(--ho-muted)",
          background: highlighted ? tint : "transparent",
          boxShadow: activePop ? `inset 0 0 0 1px ${color}` : undefined,
        }}
      >
        ﴾{v.number}﴿
      </button>
    );
  };

  const renderPartAyahs = (part: StructureNode, onTintBackground: boolean) => {
    const { color, tint } = pairColor(part.colorKey, dark);
    const pairKey = part.colorKey ?? "A";
    const partAyahs = ayahs.filter(
      (a) => a.number >= part.from && a.number <= part.to,
    );

    const showArabic = mode === "arabic" || mode === "both";
    const showTranslation = mode === "translation" || mode === "both";

    return (
      <div className="flex flex-col gap-2.5">
        {partAyahs.map((v) => {
          const sliced = sliceAyahForPart(parts, part, v, [], {
            fullAyahFallback: !isDefaultTranslation,
          });
          const isCurrentAyah =
            playingAyah === v.number || highlightAyah === v.number;
          const isHighlighted = highlightAyah === v.number;

          return (
            <div
              key={`${part.label}-${v.number}`}
              id={`panel-ayah-${v.number}`}
              ref={(el) => {
                if (playingAyah === v.number) playingAyahElRef.current = el;
                if (isHighlighted) highlightAyahElRef.current = el;
              }}
              data-playing={playingAyah === v.number ? "true" : undefined}
              data-highlighted={isHighlighted ? "true" : undefined}
              className="rounded-[8px] transition-colors"
              style={
                isCurrentAyah
                  ? {
                      background: onTintBackground
                        ? dark
                          ? "rgba(255,255,255,0.10)"
                          : "rgba(35,32,27,0.08)"
                        : tint,
                      padding: "6px 8px",
                    }
                  : undefined
              }
            >
              {showArabic && sliced.arabic && (
                <p
                  lang="ar"
                  dir="rtl"
                  className="m-0 font-arabic text-right"
                  style={{
                    fontSize: `calc(var(--ho-fs) * 1.38)`,
                    lineHeight: 1.95,
                    color: "var(--ho-ink)",
                  }}
                >
                  {sliced.arabic}
                  {sliced.showEndMarker &&
                    renderArabicMarker(v, pairKey, color, tint)}
                </p>
              )}

              {showTranslation && sliced.translation && (
                <p
                  className={`m-0 font-serif leading-[1.62] ${showArabic && sliced.arabic ? "mt-1.5" : ""}`}
                  style={{
                    fontSize: "var(--ho-fs)",
                    color: "var(--ho-text)",
                  }}
                >
                  {renderTextWithQuranicSymbols(sliced.translation.trim())}{" "}
                  {sliced.showEndMarker &&
                    renderEnglishMarker(v, pairKey, color, tint)}
                </p>
              )}

              {showTranslation && sliced.isFullAyahNote && (
                <p
                  className="m-0 mt-1 font-sans text-[12px] italic"
                  style={{ color: "var(--ho-muted)" }}
                >
                  Full āyah shown — split marked in Arabic.
                </p>
              )}

              {showTranslation && sliced.isFallbackPart && (
                <p
                  className="m-0 mt-1 font-sans text-[12px] italic"
                  style={{ color: "var(--ho-muted)" }}
                >
                  English word order differs from the Arabic split in āyah{" "}
                  {v.number}; switch to Arabic or Both to see the exact phrase.
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // Empty state
  if (state.kind === "empty") {
    return (
      <section
        aria-label="Details panel"
        data-testid="preview-panel-empty"
        className="rounded-[16px] p-6 text-center flex flex-col items-center justify-center min-h-[168px]"
        style={{
          background: "var(--ho-card)",
          border: "1px dashed var(--ho-line2)",
        }}
      >
        <p
          className="m-0 font-serif italic text-[16px] leading-[1.5]"
          style={{ color: "var(--ho-muted)" }}
        >
          Connections and āyāt open here, one at a time.
        </p>
      </section>
    );
  }

  // Connections state
  if (state.kind === "connections") {
    const matchedParts = parts
      .filter((p) => p.connectionKey === state.connectionKey)
      .sort(
        (a, b) =>
          parallelRound(a.label) - parallelRound(b.label) || a.from - b.from,
      );
    const firstPart = matchedParts[0];
    const { color, tint } = pairColor(firstPart?.colorKey ?? null, dark);
    const note = connections[state.connectionKey];

    return (
      <section
        aria-label="Connections"
        data-testid="preview-panel-connections"
        className="rounded-[16px] overflow-hidden"
        style={{
          background: "var(--ho-card)",
          border: "1px solid var(--ho-line)",
        }}
      >
        <div
          className="h-[4px] w-full"
          style={{ background: color }}
          aria-hidden="true"
        />
        <div className="p-4 sm:p-5 flex flex-col gap-4">
          {/* Header with matched chips + close */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {matchedParts.map((mp, i) => (
                <span key={`${mp.label}-${i}`} className="inline-flex items-center gap-1.5">
                  {i > 0 && (
                    <span
                      className="font-sans text-[11px] font-medium"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      ·
                    </span>
                  )}
                  <span
                    className="min-w-[26px] h-[24px] px-1.5 rounded-[6px] inline-flex items-center justify-center font-sans text-[12px] font-bold"
                    style={{
                      background: color,
                      color: "var(--ho-on-accent)",
                    }}
                  >
                    {mp.label}
                  </span>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              data-testid="button-close-panel"
              className="w-8 h-8 -mr-1 -mt-1 rounded-full border-0 bg-transparent inline-flex items-center justify-center cursor-pointer"
              style={{ color: "var(--ho-muted)" }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Connection heading & paragraphs */}
          <div>
            <h2
              className="m-0 font-serif text-[21px] font-medium leading-[1.25]"
              style={{ color: "var(--ho-ink)" }}
              data-testid="panel-connection-heading"
            >
              {note?.heading
                ? renderInlineItalics(note.heading)
                : matchedParts.map((m) => m.label).join(" and ")}
            </h2>

            {note?.paragraphs?.length ? (
              <div className="mt-2.5 flex flex-col gap-2.5">
                {note.paragraphs.map((para, pIdx) => (
                  <p
                    key={pIdx}
                    className="m-0 font-serif text-[16px] leading-[1.6]"
                    style={{ color: "var(--ho-text)" }}
                  >
                    {renderInlineItalics(para)}
                  </p>
                ))}
              </div>
            ) : (
              <p
                className="m-0 mt-2 font-sans text-[13px]"
                style={{ color: "var(--ho-muted)" }}
              >
                Compare the matched passages below.
              </p>
            )}

            {note?.groups?.length ? (
              <div className="mt-3 flex flex-col gap-3">
                {note.groups.map((group, gIdx) => {
                  const gKey = `${state.connectionKey}-${gIdx}`;
                  const expanded = expandedGroups.has(gKey);
                  const visible = expanded
                    ? group.items
                    : group.items.slice(0, 3);
                  return (
                    <div key={gKey}>
                      <h3
                        className="m-0 font-sans text-[13px] font-semibold"
                        style={{ color: "var(--ho-ink)" }}
                      >
                        {renderTextWithQuranicSymbols(group.title)}
                      </h3>
                      <ul
                        className="m-0 mt-1 list-disc pl-5 font-serif text-[15px] leading-[1.55]"
                        style={{ color: "var(--ho-text)" }}
                      >
                        {visible.map((item, iIdx) => (
                          <li key={iIdx} className="mb-1 last:mb-0">
                            {renderInlineItalics(item)}
                          </li>
                        ))}
                      </ul>
                      {group.items.length > 3 && (
                        <button
                          type="button"
                          onClick={() => toggleGroup(gKey)}
                          className="mt-1 block min-h-[28px] border-0 bg-transparent px-0 cursor-pointer font-sans text-[12px] font-semibold underline"
                          style={{ color: "var(--ho-link)" }}
                        >
                          {expanded
                            ? "Show less"
                            : `See all ${group.items.length}`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Both texts */}
          <div
            className="pt-3 flex flex-col gap-3"
            style={{ borderTop: "1px solid var(--ho-line)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{ color: "var(--ho-muted)" }}
              >
                Both texts
              </h3>
              <ModeSwitch mode={mode} onModeChange={onModeChange} />
            </div>

            <div className="flex flex-col gap-2.5">
              {matchedParts.map((mp, idx) => (
                <div
                  key={`${mp.label}-${mp.from}-${idx}`}
                  className="rounded-[12px] p-3.5"
                  style={{ background: tint }}
                  data-testid={`panel-matched-text-${mp.label}`}
                >
                  <div className="flex items-baseline gap-2 mb-2">
                    <span
                      className="flex-none min-w-[24px] h-[22px] px-1.5 rounded-[5px] inline-flex items-center justify-center font-sans text-[11px] font-bold"
                      style={{
                        background: color,
                        color: "var(--ho-on-accent)",
                      }}
                    >
                      {mp.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span
                        className="font-serif text-[15px] font-medium"
                        style={{ color: "var(--ho-ink)" }}
                      >
                        {renderInlineItalics(mp.title)}
                      </span>
                      <span
                        className="ml-1.5 inline-block whitespace-nowrap font-sans text-[12px]"
                        style={{ color: "var(--ho-muted)" }}
                      >
                        · {mp.rangeText}
                      </span>
                    </div>
                  </div>
                  {renderPartAyahs(mp, true)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Reading state
  const part = parts[state.partIndex];
  if (!part) return null;
  const { color } = pairColor(part.colorKey, dark);
  const playingThisSection = isSectionPlaying(part);
  const hasPrev = state.partIndex > 0;
  const hasNext = state.partIndex < parts.length - 1;

  return (
    <section
      aria-label={`Reading ${part.label}`}
      data-testid="preview-panel-reading"
      className="rounded-[16px] overflow-hidden"
      style={{
        background: "var(--ho-card)",
        border: "1px solid var(--ho-line)",
      }}
    >
      <div
        className="h-[4px] w-full"
        style={{ background: color }}
        aria-hidden="true"
      />
      <div className="p-4 sm:p-5 flex flex-col gap-4">
        {/* Header: chip, title, range, close */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              className="flex-none mt-0.5 min-w-[30px] h-[28px] px-1.5 rounded-[7px] inline-flex items-center justify-center font-sans text-[12px] font-bold"
              style={{ background: color, color: "var(--ho-on-accent)" }}
            >
              {part.label}
            </span>
            <div className="min-w-0">
              <h2
                className="m-0 font-serif text-[20px] font-medium leading-[1.25]"
                style={{ color: "var(--ho-ink)" }}
                data-testid="panel-reading-title"
              >
                {renderInlineItalics(part.title)}
              </h2>
              <p
                className="m-0 mt-0.5 font-sans text-[12px] whitespace-nowrap"
                style={{ color: "var(--ho-muted)" }}
              >
                {part.rangeText}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            data-testid="button-close-panel"
            className="w-8 h-8 -mr-1 -mt-1 rounded-full border-0 bg-transparent inline-flex items-center justify-center cursor-pointer flex-none"
            style={{ color: "var(--ho-muted)" }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Controls: Translation / Arabic / Both + Listen to X */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ModeSwitch mode={mode} onModeChange={onModeChange} />
          <button
            type="button"
            onClick={() => onListenToSection(part)}
            data-testid={`button-listen-${part.label}`}
            className="min-h-[38px] px-3.5 rounded-full border-0 inline-flex items-center gap-1.5 cursor-pointer font-sans text-[13px] font-semibold transition-opacity hover:opacity-90"
            style={{
              background: color,
              color: "var(--ho-on-accent)",
            }}
          >
            {playingThisSection ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Pause {part.label}
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Listen to {part.label}
              </>
            )}
          </button>
        </div>

        {/* Āyāt */}
        <div
          className="pt-3"
          style={{ borderTop: "1px solid var(--ho-line)" }}
        >
          {(() => {
            const prefaceAyah =
              preface && (state.partIndex === 0 || part.from === preface.ayah + 1)
                ? ayahs.find((a) => a.number === preface.ayah) ?? null
                : null;
            if (!preface || !prefaceAyah) return null;
            const prefaceNeutral = pairColor("A", dark);
            const prefaceActive =
              playingAyah === prefaceAyah.number ||
              highlightAyah === prefaceAyah.number;
            const showArabic = mode === "arabic" || mode === "both";
            const showTranslation = mode === "translation" || mode === "both";
            return (
              <div
                id={`panel-ayah-${prefaceAyah.number}`}
                ref={(el) => {
                  if (highlightAyah === prefaceAyah.number) {
                    highlightAyahElRef.current = el;
                  }
                }}
                data-testid="panel-preface"
                className="mb-3.5 pb-3.5 rounded-[8px]"
                style={{
                  borderBottom: "1px solid var(--ho-line)",
                  ...(prefaceActive
                    ? {
                        background: prefaceNeutral.tint,
                        padding: "8px 10px",
                      }
                    : {}),
                }}
              >
                {preface.label && (
                  <p
                    className="m-0 mb-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    {preface.label}
                  </p>
                )}
                {showArabic && prefaceAyah.arabic && (
                  <p
                    lang="ar"
                    dir="rtl"
                    className="m-0 font-arabic text-right"
                    style={{
                      fontSize: `calc(var(--ho-fs) * 1.38)`,
                      lineHeight: 1.95,
                      color: "var(--ho-ink)",
                    }}
                  >
                    {prefaceAyah.arabic}
                    {renderArabicMarker(
                      prefaceAyah,
                      "A",
                      prefaceNeutral.color,
                      prefaceNeutral.tint,
                    )}
                  </p>
                )}
                {showTranslation && prefaceAyah.translation && (
                  <p
                    className={`m-0 font-serif leading-[1.62] ${showArabic && prefaceAyah.arabic ? "mt-1.5" : ""}`}
                    style={{
                      fontSize: "var(--ho-fs)",
                      color: "var(--ho-text)",
                    }}
                  >
                    {renderTextWithQuranicSymbols(
                      prefaceAyah.translation.trim(),
                    )}{" "}
                    {renderEnglishMarker(
                      prefaceAyah,
                      "A",
                      prefaceNeutral.color,
                      prefaceNeutral.tint,
                    )}
                  </p>
                )}
                {preface.note && (
                  <p
                    className="m-0 mt-2 font-serif italic text-[13.5px] leading-[1.5]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    {renderInlineItalics(preface.note)}
                  </p>
                )}
              </div>
            );
          })()}
          {renderPartAyahs(part, false)}
        </div>

        {/* ‹ Previous / Next › */}
        <div
          className="pt-3 flex items-center justify-between gap-2"
          style={{ borderTop: "1px solid var(--ho-line)" }}
        >
          <button
            type="button"
            disabled={!hasPrev}
            onClick={() => hasPrev && onStepReading(state.partIndex - 1)}
            data-testid="button-panel-prev"
            className="min-h-[40px] px-3.5 rounded-full inline-flex items-center gap-1 font-sans text-[13px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              border: "1px solid var(--ho-line2)",
              background: "var(--ho-bg)",
              color: "var(--ho-ink)",
            }}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </button>
          <span
            className="font-sans text-[12px]"
            style={{ color: "var(--ho-muted)" }}
          >
            {state.partIndex + 1} of {parts.length}
          </span>
          <button
            type="button"
            disabled={!hasNext}
            onClick={() => hasNext && onStepReading(state.partIndex + 1)}
            data-testid="button-panel-next"
            className="min-h-[40px] px-3.5 rounded-full inline-flex items-center gap-1 font-sans text-[13px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              border: "1px solid var(--ho-line2)",
              background: "var(--ho-bg)",
              color: "var(--ho-ink)",
            }}
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
