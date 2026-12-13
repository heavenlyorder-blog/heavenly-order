import type { ReciterInfo } from "@workspace/api-client-react";
import { BottomSheet } from "./BottomSheet";

interface ReciterSheetProps {
  open: boolean;
  onClose: () => void;
  reciters: ReciterInfo[];
  selectedId: number;
  onSelect: (reciterId: number) => void;
}

export function ReciterSheet({
  open,
  onClose,
  reciters,
  selectedId,
  onSelect,
}: ReciterSheetProps) {
  const current =
    reciters.find((r) => r.id === selectedId) ?? reciters[0] ?? null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      ariaLabel="Choose reciter"
      heightClass="max-h-[82dvh]"
      header={
        <div>
          <p
            className="m-0 font-sans text-[12px] font-semibold uppercase tracking-[0.1em]"
            style={{ color: "var(--ho-muted)" }}
          >
            Reciter
          </p>
          {current && (
            <p
              className="m-0 mt-0.5 font-serif text-[14px]"
              style={{ color: "var(--ho-muted)" }}
            >
              {current.name} · {current.style}
            </p>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-2 pt-1 pb-2">
        {reciters.map((reciter) => {
          const active = reciter.id === selectedId;
          return (
            <button
              key={reciter.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                onSelect(reciter.id);
                onClose();
              }}
              data-testid={`reciter-option-${reciter.id}`}
              className="w-full min-h-[58px] px-4 py-3 rounded-[12px] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
              style={{
                background: active ? "var(--ho-well)" : "var(--ho-card)",
                border: active
                  ? "1.5px solid var(--ho-ink)"
                  : "1px solid var(--ho-line)",
                color: "var(--ho-ink)",
              }}
            >
              <span className="min-w-0">
                <span className="block font-serif text-[17px] font-medium leading-[1.25]">
                  {reciter.name}
                </span>
                <span
                  className="block font-serif italic text-[13px] mt-0.5"
                  style={{ color: "var(--ho-muted)" }}
                >
                  {reciter.style}
                </span>
              </span>
              {active && (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  aria-hidden="true"
                  className="flex-none"
                >
                  <path d="M5 13l4 4L19 7" />
                </svg>
              )}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}
