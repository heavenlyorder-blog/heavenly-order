import { Check, Settings } from "lucide-react";
import { TRANSLATION_OPTIONS } from "@/lib/translations";

export const READING_FONT_SIZES = [16, 18, 20, 22, 24] as const;

interface ReadingSettingsButtonProps {
  open: boolean;
  onClick: () => void;
  controlsId?: string;
  className?: string;
  testId?: string;
}

export function ReadingSettingsButton({
  open,
  onClick,
  controlsId,
  className = "w-[44px] h-[44px] border-0 bg-transparent cursor-pointer flex items-center justify-center rounded-full",
  testId = "button-settings",
}: ReadingSettingsButtonProps) {
  return (
    <button
      type="button"
      aria-label="Reading settings"
      aria-expanded={open}
      aria-controls={controlsId}
      onClick={onClick}
      data-testid={testId}
      className={className}
      style={{ color: "var(--ho-ink)" }}
    >
      <Settings className="h-[19px] w-[19px]" strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}

interface ReadingSettingsPopoverProps {
  id?: string;
  open: boolean;
  onClose: () => void;
  top: number;
  right: number;
  fsIndex: number;
  onChangeFsIndex: (next: number) => void;
  dark: boolean;
  onChangeDark: (dark: boolean) => void;
  translationId: number;
  onChangeTranslationId: (id: number) => void;
  translationLoading?: boolean;
}

export function ReadingSettingsPopover({
  id,
  open,
  onClose,
  top,
  right,
  fsIndex,
  onChangeFsIndex,
  dark,
  onChangeDark,
  translationId,
  onChangeTranslationId,
  translationLoading = false,
}: ReadingSettingsPopoverProps) {
  if (!open) return null;

  const fontSize = READING_FONT_SIZES[fsIndex] ?? READING_FONT_SIZES[1];

  return (
    <>
      <button
        type="button"
        aria-label="Close reading settings"
        onClick={onClose}
        data-testid="button-close-settings"
        className="fixed inset-0 z-40 border-0 bg-transparent cursor-default"
      />
      <div
        id={id}
        role="dialog"
        aria-label="Reading settings"
        data-testid="dialog-reading-settings"
        className="fixed z-50 w-[276px] rounded-[14px] px-[14px] pt-3 pb-[14px] flex flex-col gap-[10px]"
        style={{
          top,
          right,
          background: "var(--ho-card)",
          border: "1px solid var(--ho-line)",
          color: "var(--ho-ink)",
          boxShadow: "0 10px 30px rgba(20, 18, 15, 0.25)",
        }}
      >
        <p
          className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.1em]"
          style={{ color: "var(--ho-muted)" }}
        >
          Text size
        </p>
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Smaller text"
            data-testid="button-font-smaller"
            disabled={fsIndex === 0}
            onClick={() => onChangeFsIndex(Math.max(0, fsIndex - 1))}
            className="w-[44px] h-[44px] rounded-full bg-transparent cursor-pointer font-serif text-[15px] font-medium disabled:opacity-40"
            style={{
              border: "1px solid var(--ho-line2)",
              color: "var(--ho-ink)",
            }}
          >
            A−
          </button>
          <span
            className="font-serif"
            style={{ fontSize, color: "var(--ho-ink)" }}
          >
            Aa · {fontSize}px
          </span>
          <button
            type="button"
            aria-label="Larger text"
            data-testid="button-font-larger"
            disabled={fsIndex === READING_FONT_SIZES.length - 1}
            onClick={() =>
              onChangeFsIndex(Math.min(READING_FONT_SIZES.length - 1, fsIndex + 1))
            }
            className="w-[44px] h-[44px] rounded-full bg-transparent cursor-pointer font-serif text-[19px] font-medium disabled:opacity-40"
            style={{
              border: "1px solid var(--ho-line2)",
              color: "var(--ho-ink)",
            }}
          >
            A+
          </button>
        </div>

        <p
          className="m-0 mt-1 font-sans text-[11px] font-semibold uppercase tracking-[0.1em]"
          style={{ color: "var(--ho-muted)" }}
        >
          Theme
        </p>
        <div
          className="flex gap-[2px] rounded-[22px] p-[3px]"
          style={{ background: "var(--ho-well)" }}
        >
          <button
            type="button"
            aria-pressed={!dark}
            data-testid="button-theme-light"
            onClick={() => onChangeDark(false)}
            className="flex-1 min-h-[38px] rounded-[19px] border-0 cursor-pointer font-sans text-[13px] font-semibold"
            style={
              !dark
                ? { background: "var(--ho-ink)", color: "var(--ho-card)" }
                : { background: "transparent", color: "var(--ho-ink)" }
            }
          >
            Light
          </button>
          <button
            type="button"
            aria-pressed={dark}
            data-testid="button-theme-dark"
            onClick={() => onChangeDark(true)}
            className="flex-1 min-h-[38px] rounded-[19px] border-0 cursor-pointer font-sans text-[13px] font-semibold"
            style={
              dark
                ? { background: "var(--ho-ink)", color: "var(--ho-card)" }
                : { background: "transparent", color: "var(--ho-ink)" }
            }
          >
            Dark
          </button>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <p
            className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.1em]"
            style={{ color: "var(--ho-muted)" }}
          >
            Translation
          </p>
          {translationLoading && (
            <span
              className="font-sans text-[11px]"
              style={{ color: "var(--ho-muted)" }}
            >
              Loading…
            </span>
          )}
        </div>
        <div
          role="radiogroup"
          aria-label="English translation"
          className="flex flex-col gap-1"
        >
          {TRANSLATION_OPTIONS.map((option) => {
            const selected = option.id === translationId;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                data-testid={`button-translation-${option.id}`}
                onClick={() => onChangeTranslationId(option.id)}
                className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-[10px] border-0 px-3 py-1.5 text-left font-sans text-[13px] cursor-pointer transition-colors"
                style={{
                  background: selected ? "var(--ho-well)" : "transparent",
                  color: "var(--ho-ink)",
                  fontWeight: selected ? 600 : 400,
                }}
              >
                <span className="truncate">{option.name}</span>
                {selected && (
                  <Check
                    className="h-4 w-4 shrink-0"
                    style={{ color: "var(--ho-link)" }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
