import type { SurahDetail, SurahReading } from "@workspace/api-client-react";
import { formatAyahRange, pairColor } from "@/lib/pairs";
import {
  buildShapeRows,
  isParallelReading,
  sectionConnectionKey,
} from "@/lib/shape-layout";

type TextMode = "translation" | "arabic" | "both";

const MODE_OPTIONS: Array<{ value: TextMode; label: string }> = [
  { value: "translation", label: "Translation" },
  { value: "arabic", label: "Arabic" },
  { value: "both", label: "Both" },
];

interface DesktopSidebarProps {
  width: number;
  data: SurahDetail;
  displayName: string;
  reading: SurahReading | null;
  currentIndex: number;
  activeSheetPair: string | null;
  dark: boolean;
  showIntro: boolean;
  mode: TextMode;
  onDismissIntro: () => void;
  onOpenHow: () => void;
  onOpenShare: () => void;
  onJumpSection: (index: number) => void;
  onSwitchReading: (readingId: string) => void;
  onChangeMode: (mode: TextMode) => void;
}

export function DesktopSidebar({
  width,
  data,
  displayName,
  reading,
  currentIndex,
  activeSheetPair,
  dark,
  showIntro,
  mode,
  onDismissIntro,
  onOpenHow,
  onOpenShare,
  onJumpSection,
  onSwitchReading,
  onChangeMode,
}: DesktopSidebarProps) {
  const sections = reading?.sections ?? [];
  const shapeRows = reading ? buildShapeRows(reading) : [];
  const isParallel = reading ? isParallelReading(reading) : false;
  const roundCount = Math.max(
    1,
    ...shapeRows.map((row) => row.sectionIndexes.length),
  );

  const compact = width < 340;

  const renderCell = (idx: number) => {
    const sec = sections[idx];
    const { color, tint } = pairColor(sec.pair, dark);
    const isCurrent = idx === currentIndex;
    const isSheetPair = activeSheetPair === sectionConnectionKey(sec);
    const borderColor = isCurrent
      ? "var(--ho-ink)"
      : isSheetPair
        ? color
        : "transparent";

    return (
      <button
        key={`${sec.label}-${idx}`}
        type="button"
        aria-label={`Go to ${sec.label}, ${sec.title}`}
        onClick={() => onJumpSection(idx)}
        data-testid={`sidebar-cell-${sec.label}`}
        className={`flex-1 min-w-0 overflow-hidden flex items-start text-left rounded-[9px] cursor-pointer font-serif font-medium leading-[1.25] transition-colors ${
          compact ? "gap-[5px] p-1.5 text-[12.5px]" : "gap-[7px] p-2 text-[14px]"
        }`}
        style={{
          background: tint,
          color: "var(--ho-ink)",
          border: `2px solid ${borderColor}`,
        }}
      >
        <span
          className={`flex-none font-sans font-semibold rounded-[4px] ${
            compact ? "text-[10px] px-[5px] py-[2px]" : "text-[11px] px-[6px] py-[2px]"
          }`}
          style={{
            background: color,
            color: "var(--ho-on-accent)",
          }}
        >
          {sec.label}
        </span>
        <span className="flex flex-col min-w-0">
          {roundCount > 2 ? (
            <span className="font-sans text-[10px] font-semibold">
              {formatAyahRange(sec.from, sec.to)}
            </span>
          ) : (
            <span>{sec.title}</span>
          )}
          <span
            className="font-sans text-[11px] font-medium mt-[3px]"
            style={{ color: "var(--ho-muted)" }}
          >
            {formatAyahRange(sec.from, sec.to)}
          </span>
        </span>
      </button>
    );
  };

  return (
    <aside
      aria-label="The shape of the sūrah"
      data-testid="desktop-sidebar"
      style={{
        position: "fixed",
        top: 60,
        bottom: 0,
        left: 0,
        width,
        overflowY: "auto",
        borderRight: "1px solid var(--ho-line)",
        background: "var(--ho-bg)",
        zIndex: 20,
      }}
    >
      <div
        className={`flex flex-col gap-[18px] pt-6 pb-10 ${
          compact ? "px-3.5" : "px-[22px]"
        }`}
      >
        {/* Sūrah header */}
        <section className="flex justify-between items-end gap-3">
          <div>
            <p
              className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
              style={{ color: "var(--ho-muted)" }}
            >
              Sūrah {data.surah} · {data.ayahCount} āyāt · {data.revelation}
            </p>
            <h1
              className="mt-[6px] mb-[2px] font-serif text-[32px] xl:text-[34px] font-medium leading-[1.05]"
              data-testid="text-surah-name"
            >
              Sūrat {displayName}
            </h1>
            <p
              className="m-0 font-serif italic text-[17px]"
              style={{ color: "var(--ho-muted)" }}
            >
              {data.englishName}
            </p>
          </div>
          <p
            lang="ar"
            dir="rtl"
            className="m-0 font-arabic text-[30px] leading-none"
          >
            {data.arabicName}
          </p>
        </section>

        {/* Structure controls appear only when a structure file exists. */}
        {reading && (
        <section
          className={`rounded-[14px] flex flex-col gap-[7px] ${
            compact ? "p-2.5" : "p-[14px]"
          }`}
          style={{
            background: "var(--ho-card)",
            border: "1px solid var(--ho-line)",
          }}
        >
          <div className="flex justify-between items-center">
            <h2
              className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
              style={{ color: "var(--ho-muted)" }}
            >
              The shape
            </h2>
            <div className="flex items-center gap-[2px]">
              <button
                type="button"
                onClick={onOpenShare}
                data-testid="button-share-shape"
                className="min-h-[32px] px-2 inline-flex items-center gap-[5px] border-0 bg-transparent cursor-pointer font-sans text-[12px] font-semibold"
                style={{ color: "var(--ho-ink)" }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M12 15V3M7 8l5-5 5 5M5 13v8h14v-8" />
                </svg>
                Share
              </button>
              <button
                type="button"
                onClick={onOpenHow}
                data-testid="button-how-to-read"
                className="min-h-[32px] px-[2px] border-0 bg-transparent cursor-pointer font-sans text-[12px] font-semibold underline"
                style={{ color: "var(--ho-link)" }}
              >
                How to read
              </button>
            </div>
          </div>

          {showIntro && (
            <div
              className="flex items-center gap-1 rounded-[10px] py-[2px] pr-[2px] pl-[10px]"
              style={{ background: "var(--ho-bg)" }}
            >
              <p
                className="m-0 flex-1 font-sans text-[13px] leading-[1.4]"
                style={{ color: "var(--ho-ink)" }}
              >
                Sections with the same letter answer each other.
              </p>
              <button
                type="button"
                onClick={onDismissIntro}
                data-testid="button-dismiss-intro"
                className="flex-none min-h-[40px] px-[10px] border-0 bg-transparent cursor-pointer font-sans text-[12px] font-semibold"
                style={{ color: "var(--ho-ink)" }}
              >
                Got it
              </button>
            </div>
          )}

          {roundCount > 2 && (
            <div
              className="grid gap-[6px] px-1"
              style={{
                gridTemplateColumns: `repeat(${roundCount}, minmax(0, 1fr))`,
              }}
              aria-label="Parallel rounds"
            >
              {Array.from({ length: roundCount }, (_, index) => (
                <span
                  key={`round-${index + 1}`}
                  className="text-center font-sans text-[10px] font-semibold uppercase tracking-[0.06em]"
                  style={{ color: "var(--ho-muted)" }}
                >
                  Round {index + 1}
                </span>
              ))}
            </div>
          )}
          {shapeRows.map((row, rowIdx) => {
            if (row.sectionIndexes.length === 1) {
              const [index] = row.sectionIndexes;
              return (
                <div
                  key={`center-${index}`}
                  className="flex"
                  style={{
                    paddingLeft: row.fullWidth ? 0 : Math.round(width * 0.14),
                    paddingRight: row.fullWidth ? 0 : Math.round(width * 0.14),
                  }}
                >
                  {renderCell(index)}
                </div>
              );
            }
            const pad = compact
              ? Math.min(row.indentLevel * 3, 12)
              : Math.min(row.indentLevel * 5, 20);
            return (
              <div
                key={`row-${rowIdx}`}
                className="grid gap-[6px]"
                style={{
                  paddingLeft: pad,
                  paddingRight: pad,
                  gridTemplateColumns: `repeat(${row.sectionIndexes.length}, minmax(0, 1fr))`,
                }}
              >
                {row.sectionIndexes.map(renderCell)}
              </div>
            );
          })}

          <p
            className="m-0 mt-[2px] mx-[2px] font-sans text-[12px] leading-[1.4]"
            style={{ color: "var(--ho-muted)" }}
          >
            {isParallel && roundCount > 2
              ? "Read each row across the rounds, then follow the sections in order."
              : isParallel
              ? "Read down the left, then down the right."
              : "Read down the left, then back up the right. Tap a section to go there."}
          </p>

          {data.readings.length > 1 && (
            <div className="flex gap-2 mt-1.5">
              {data.readings.map((r) => {
                const active = r.id === reading.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSwitchReading(r.id)}
                    data-testid={`toggle-reading-${r.id}`}
                    className="flex-1 min-h-[44px] rounded-[22px] cursor-pointer font-sans text-[13px] font-semibold transition-colors"
                    style={{
                      border: "1px solid var(--ho-ink)",
                      background: active ? "var(--ho-ink)" : "transparent",
                      color: active ? "var(--ho-card)" : "var(--ho-ink)",
                    }}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          )}

          {reading.note && (
            <p
              className="m-0 font-sans text-[12px]"
              style={{ color: "var(--ho-muted)" }}
              data-testid="text-reading-note"
            >
              {reading.note}
            </p>
          )}
        </section>
        )}

        {/* Show: Translation / Arabic / Both */}
        <div className="flex flex-col gap-2">
          <span
            id="rd-lab-side"
            className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
            style={{ color: "var(--ho-muted)" }}
          >
            Show
          </span>
          <div
            role="group"
            aria-labelledby="rd-lab-side"
            className="flex gap-[2px] rounded-[22px] p-[3px]"
            style={{ background: "var(--ho-well)" }}
          >
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeMode(opt.value)}
                  data-testid={`toggle-mode-${opt.value}`}
                  className="flex-1 min-h-[38px] rounded-[19px] border-0 cursor-pointer font-sans text-[13px] font-semibold transition-colors"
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
        </div>
      </div>
    </aside>
  );
}
