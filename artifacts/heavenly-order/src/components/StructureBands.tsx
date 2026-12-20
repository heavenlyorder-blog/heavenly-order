import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import type { ConnectionNote } from "@workspace/api-client-react";
import { pairColor } from "@/lib/pairs";
import { renderInlineItalics } from "@/lib/rich-text";
import {
  computeBrackets,
  formatInnerBadge,
  type StructureLevel,
  type StructureNode,
} from "@/lib/structure-tree";

interface StructureBandsProps {
  parts: StructureNode[];
  connections: Record<string, ConnectionNote>;
  dark: boolean;
  selectedConnectionKey: string | null;
  activeReadingIndex: number | null;
  playingAyah: number | null;
  onSelectConnection: (key: string) => void;
  onSelectReading: (index: number) => void;
  onDrillInto: (level: StructureLevel) => void;
}

export function StructureBands({
  parts,
  connections,
  dark,
  selectedConnectionKey,
  activeReadingIndex,
  playingAyah,
  onSelectConnection,
  onSelectReading,
  onDrillInto,
}: StructureBandsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bandRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [centers, setCenters] = useState<number[]>([]);
  const [totalHeight, setTotalHeight] = useState<number>(0);

  const { brackets, laneCount } = useMemo(
    () => computeBrackets(parts, connections),
    [parts, connections],
  );

  // Adaptive lane spacing so brackets look spacious for 1–4 lanes yet stay
  // compact on 375–402px phones when a level has many pairs.
  const laneStep = laneCount <= 3 ? 18 : laneCount <= 5 ? 14 : 11;
  const dotX = 14; // X coordinate of the dot column (relative to right gutter)
  const firstLaneX = dotX + 16;
  const gutterWidth =
    brackets.length === 0
      ? 0
      : laneCount === 0
        ? dotX + 18
        : firstLaneX + (laneCount - 1) * laneStep + 14;

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const measure = () => {
      const containerRect = container.getBoundingClientRect();
      const nextCenters = parts.map((_, idx) => {
        const el = bandRefs.current[idx];
        if (!el) return 0;
        const rect = el.getBoundingClientRect();
        return rect.top - containerRect.top + rect.height / 2;
      });
      setCenters(nextCenters);
      setTotalHeight(containerRect.height);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    bandRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [parts]);

  // Draw unselected brackets first, then the selected bracket on top so it's never occluded.
  const orderedBrackets = useMemo(() => {
    if (!selectedConnectionKey) return brackets;
    return [
      ...brackets.filter((b) => b.key !== selectedConnectionKey),
      ...brackets.filter((b) => b.key === selectedConnectionKey),
    ];
  }, [brackets, selectedConnectionKey]);

  const hasMeasured =
    centers.length === parts.length && centers.every((y) => y > 0);

  return (
    <div
      ref={containerRef}
      className="relative flex items-stretch"
      data-testid="structure-bands"
    >
      {/* Left: vertical stack of tinted section bands */}
      <div className="min-w-0 flex-1 flex flex-col gap-2">
        {parts.map((part, idx) => {
          const { color, tint } = pairColor(part.colorKey, dark);
          const isPairSelected =
            selectedConnectionKey !== null &&
            part.connectionKey === selectedConnectionKey;
          const isReadingSelected = activeReadingIndex === idx;
          const isPlaying =
            playingAyah !== null &&
            playingAyah >= part.from &&
            playingAyah <= part.to;
          const isDrillable = part.childLevel !== null;
          const innerBadge = part.childLevel
            ? formatInnerBadge(part.childLevel)
            : null;

          const outlineColor = isPairSelected
            ? color
            : isReadingSelected
              ? color
              : "transparent";

          return (
            <div
              key={`${part.label}-${part.from}-${idx}`}
              ref={(el) => {
                bandRefs.current[idx] = el;
              }}
              data-testid={`band-${part.label}`}
              data-selected={isPairSelected ? "true" : undefined}
              className="relative flex items-center rounded-[12px] transition-shadow"
              style={{
                background: tint,
                boxShadow:
                  isPairSelected || isReadingSelected
                    ? `inset 0 0 0 2px ${outlineColor}`
                    : isPlaying
                      ? `inset 0 0 0 1.5px ${color}`
                      : `inset 0 0 0 1px ${dark ? "rgba(255,255,255,0.06)" : "rgba(35,32,27,0.06)"}`,
              }}
            >
              {/* Main band area: tappable button ONLY when section has an inner structure */}
              {isDrillable && part.childLevel ? (
                <button
                  type="button"
                  onClick={() => onDrillInto(part.childLevel!)}
                  data-testid={`button-drill-${part.label}`}
                  aria-label={`Look inside ${part.label}: ${part.title}. ${innerBadge}`}
                  className="group min-w-0 flex-1 flex items-center gap-2.5 py-2.5 pl-3 pr-1.5 text-left border-0 bg-transparent cursor-pointer rounded-l-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
                  style={{ color: "var(--ho-ink)" }}
                >
                  <span
                    className="flex-none min-w-[30px] h-[28px] px-1.5 rounded-[7px] inline-flex items-center justify-center font-sans text-[12px] font-bold tracking-[0.01em]"
                    style={{
                      background: color,
                      color: "var(--ho-on-accent)",
                    }}
                  >
                    {part.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className="m-0 font-serif text-[15.5px] font-medium leading-[1.3] line-clamp-2"
                      style={{ color: "var(--ho-ink)" }}
                    >
                      {renderInlineItalics(part.title)}
                    </p>
                    <p
                      className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-sans text-[12px] leading-[1.35]"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      <span className="whitespace-nowrap">{part.rangeText}</span>
                      <span
                        className="font-medium whitespace-nowrap"
                        style={{ color }}
                      >
                        {innerBadge}
                      </span>
                    </p>
                  </div>
                  <ChevronRight
                    aria-hidden="true"
                    className="flex-none h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    style={{ color }}
                  />
                </button>
              ) : (
                <div className="min-w-0 flex-1 flex items-center gap-2.5 py-2.5 pl-3 pr-1.5">
                  <span
                    className="flex-none min-w-[30px] h-[28px] px-1.5 rounded-[7px] inline-flex items-center justify-center font-sans text-[12px] font-bold tracking-[0.01em]"
                    style={{
                      background: color,
                      color: "var(--ho-on-accent)",
                    }}
                  >
                    {part.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className="m-0 font-serif text-[15.5px] font-medium leading-[1.3] line-clamp-2"
                      style={{ color: "var(--ho-ink)" }}
                    >
                      {renderInlineItalics(part.title)}
                    </p>
                    <p
                      className="m-0 mt-0.5 font-sans text-[12px] leading-[1.35] whitespace-nowrap"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      {part.rangeText}
                    </p>
                  </div>
                </div>
              )}

              {/* Right edge inside each band: small book icon button */}
              <div
                className="flex-none self-stretch flex items-center pr-1.5 pl-0.5"
                style={{
                  borderLeft: `1px solid ${dark ? "rgba(255,255,255,0.08)" : "rgba(35,32,27,0.08)"}`,
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectReading(idx);
                  }}
                  aria-label={`Read ${part.label}: ${part.title}`}
                  aria-pressed={isReadingSelected}
                  data-testid={`button-read-${part.label}`}
                  title={`Read ${part.label}`}
                  className="w-[38px] h-[38px] rounded-[9px] border-0 inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2"
                  style={{
                    background: isReadingSelected
                      ? color
                      : "transparent",
                    color: isReadingSelected
                      ? "var(--ho-on-accent)"
                      : color,
                  }}
                >
                  <BookOpen
                    className="h-[16px] w-[16px]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Right: SVG nested bracket lines + interactive dots */}
      {gutterWidth > 0 && (
        <div
          className="relative flex-none select-none"
          style={{ width: gutterWidth }}
          aria-label="Pair connections"
          data-testid="structure-brackets"
        >
          {hasMeasured && totalHeight > 0 && (
            <>
              <svg
                width={gutterWidth}
                height={totalHeight}
                viewBox={`0 0 ${gutterWidth} ${totalHeight}`}
                className="block overflow-visible"
                aria-hidden="true"
              >
                {orderedBrackets.map((group) => {
                  const { color } = pairColor(group.colorKey, dark);
                  const isSelected = selectedConnectionKey === group.key;
                  const dimmed =
                    selectedConnectionKey !== null && !isSelected;
                  const strokeWidth = isSelected ? 3 : 1.75;
                  const opacity = dimmed ? 0.35 : 0.95;

                  if (group.lane === -1) {
                    const y = centers[group.firstIndex];
                    return (
                      <g
                        key={group.key}
                        opacity={opacity}
                        style={{ cursor: "pointer" }}
                        onClick={() => onSelectConnection(group.key)}
                      >
                        <line
                          x1={0}
                          y1={y}
                          x2={dotX}
                          y2={y}
                          stroke={color}
                          strokeWidth={strokeWidth}
                          strokeLinecap="round"
                        />
                        {isSelected && (
                          <circle
                            cx={dotX}
                            cy={y}
                            r={9.5}
                            fill={color}
                            opacity={0.18}
                          />
                        )}
                        <circle
                          cx={dotX}
                          cy={y}
                          r={isSelected ? 6 : 5}
                          fill={color}
                        />
                      </g>
                    );
                  }

                  const laneX = firstLaneX + group.lane * laneStep;
                  const yFirst = centers[group.firstIndex];
                  const yLast = centers[group.lastIndex];
                  const cornerR = Math.min(7, (yLast - yFirst) / 4);

                  // Build clean rounded bracket path from first member to last member,
                  // plus short horizontal arms to any middle members (e.g. D1′ in a 3-round parallel).
                  const outerPath = [
                    `M 0 ${yFirst}`,
                    `L ${laneX - cornerR} ${yFirst}`,
                    `Q ${laneX} ${yFirst} ${laneX} ${yFirst + cornerR}`,
                    `L ${laneX} ${yLast - cornerR}`,
                    `Q ${laneX} ${yLast} ${laneX - cornerR} ${yLast}`,
                    `L 0 ${yLast}`,
                  ].join(" ");

                  const middleIndices = group.memberIndices.slice(1, -1);

                  return (
                    <g
                      key={group.key}
                      opacity={opacity}
                      style={{ cursor: "pointer" }}
                      onClick={() => onSelectConnection(group.key)}
                    >
                      {/* Invisible wide hit path so tapping the line also opens Connections */}
                      <path
                        d={outerPath}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                      />
                      <path
                        d={outerPath}
                        fill="none"
                        stroke={color}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {middleIndices.map((mIdx) => (
                        <line
                          key={mIdx}
                          x1={0}
                          y1={centers[mIdx]}
                          x2={laneX}
                          y2={centers[mIdx]}
                          stroke={color}
                          strokeWidth={strokeWidth}
                          strokeLinecap="round"
                        />
                      ))}
                      {isSelected && (
                        <circle
                          cx={dotX}
                          cy={yFirst}
                          r={9.5}
                          fill={color}
                          opacity={0.18}
                        />
                      )}
                      <circle
                        cx={dotX}
                        cy={yFirst}
                        r={isSelected ? 6 : 5}
                        fill={color}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Accessible, generous touch-target buttons positioned over each round dot */}
              {brackets.map((group) => {
                const y = centers[group.firstIndex];
                const isSelected = selectedConnectionKey === group.key;
                const pairLabel = group.labelList.join(" and ");
                return (
                  <button
                    key={`dot-${group.key}`}
                    type="button"
                    onClick={() => onSelectConnection(group.key)}
                    aria-label={`See connection for ${pairLabel}`}
                    aria-pressed={isSelected}
                    data-testid={`button-dot-${group.key}`}
                    title={`Connection: ${pairLabel}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-full border-0 bg-transparent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B6468]"
                    style={{
                      left: dotX,
                      top: y,
                    }}
                  />
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
