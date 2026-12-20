import type { SurahReading } from "@workspace/api-client-react";
import { BottomSheet } from "./BottomSheet";
import { formatSectionAyahRange, pairColor } from "@/lib/pairs";
import { buildShapeRows } from "@/lib/shape-layout";

interface MapSheetProps {
  open: boolean;
  onClose: () => void;
  readings: SurahReading[];
  activeReading: SurahReading;
  currentIndex: number;
  dark: boolean;
  onSelectSection: (index: number) => void;
  onSelectReading: (readingId: string) => void;
  onOpenShare: () => void;
}

export function MapSheet({
  open,
  onClose,
  readings,
  activeReading,
  currentIndex,
  dark,
  onSelectSection,
  onSelectReading,
  onOpenShare,
}: MapSheetProps) {
  const sections = activeReading.sections;
  const total = sections.length;
  const shapeRows = buildShapeRows(activeReading);
  const roundCount = Math.max(
    1,
    ...shapeRows.map((row) => row.sectionIndexes.length),
  );
  const currentSection = sections[Math.min(currentIndex, Math.max(0, total - 1))];

  const renderCell = (idx: number) => {
    const sec = sections[idx];
    const { color, tint } = pairColor(sec.pair, dark);
    const isCurrent = idx === currentIndex;
    return (
      <button
        key={`${sec.label}-${idx}`}
        type="button"
        aria-label={`Go to ${sec.label}, ${sec.title}`}
        onClick={() => onSelectSection(idx)}
        data-testid={`map-cell-${sec.label}`}
        className="flex-1 min-w-0 flex items-start gap-2 text-left p-[9px] rounded-[10px] cursor-pointer font-serif text-[15px] font-medium leading-[1.25]"
        style={{
          background: tint,
          color: "var(--ho-ink)",
          border: `2px solid ${isCurrent ? "var(--ho-ink)" : "transparent"}`,
        }}
      >
        <span
          className="flex-none font-sans text-[11px] font-semibold rounded-[4px] px-[6px] py-[2px]"
          style={{
            background: color,
            color: "var(--ho-on-accent)",
          }}
        >
          {sec.label}
        </span>
        <span className="flex flex-col min-w-0">
          {roundCount > 2 ? (
            <span
              className="font-sans text-[11px] font-semibold"
              style={{ color: "var(--ho-ink)" }}
            >
              {formatSectionAyahRange(sections, idx)}
            </span>
          ) : (
            <span>{sec.title}</span>
          )}
          <span
            className="font-sans text-[11px] font-medium mt-[3px]"
            style={{ color: "var(--ho-muted)" }}
          >
            {formatSectionAyahRange(sections, idx)}
          </span>
        </span>
      </button>
    );
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      ariaLabel="The shape of the sūrah"
      heightClass="h-[80dvh]"
      header={
        <p
          className="m-0 font-sans text-[12px] font-semibold uppercase tracking-[0.1em]"
          style={{ color: "var(--ho-muted)" }}
        >
          The shape · tap to go there
        </p>
      }
    >
      <div className="flex flex-col gap-2">
        {currentSection && (
          <p
            className="m-0 mx-1 mb-1 font-sans text-[13px]"
            style={{ color: "var(--ho-muted)" }}
          >
            You are reading{" "}
            <strong
              className="font-semibold"
              style={{ color: "var(--ho-ink)" }}
            >
              {currentSection.label} · {currentSection.title}
            </strong>
          </p>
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
                style={{ paddingLeft: row.fullWidth ? 0 : 56, paddingRight: row.fullWidth ? 0 : 56 }}
              >
                {renderCell(index)}
              </div>
            );
          }
          const pad = Math.min(row.indentLevel * 6, 24);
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

        {readings.length > 1 && (
          <div className="flex gap-2 mt-2">
            {readings.map((r) => {
              const active = r.id === activeReading.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelectReading(r.id)}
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

        {activeReading.note && (
          <p
            className="m-0 mx-1 font-sans text-[12px]"
            style={{ color: "var(--ho-muted)" }}
          >
            {activeReading.note}
          </p>
        )}

        <button
          type="button"
          onClick={onOpenShare}
          data-testid="button-map-share-shape"
          className="self-start mt-1.5 min-h-[40px] px-[14px] inline-flex items-center gap-2 rounded-[20px] cursor-pointer font-sans text-[13px] font-semibold"
          style={{
            border: "1px solid var(--ho-line2)",
            background: "var(--ho-card)",
            color: "var(--ho-ink)",
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            aria-hidden="true"
          >
            <path d="M12 15V3M7 8l5-5 5 5M5 13v8h14v-8" />
          </svg>
          Share the shape
        </button>
      </div>
    </BottomSheet>
  );
}
