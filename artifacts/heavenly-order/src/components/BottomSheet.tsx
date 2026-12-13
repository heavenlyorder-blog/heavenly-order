import { useEffect, useRef, useState, type ReactNode } from "react";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  header: ReactNode;
  topBarColor?: string;
  heightClass?: string;
  contentClassName?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  ariaLabel,
  header,
  topBarColor,
  heightClass = "h-[78dvh]",
  contentClassName = "flex-1 min-h-0 overflow-y-auto px-5 pb-7",
  children,
  footer,
}: BottomSheetProps) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(0);
  const movedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setDragging(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    startYRef.current = e.clientY;
    movedRef.current = false;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    const dy = Math.max(0, e.clientY - startYRef.current);
    if (dy > 4) movedRef.current = true;
    setDragY(dy);
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (dragY > 90) {
      onClose();
    } else {
      setDragY(0);
    }
  };

  const handleTap = () => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center"
      style={{ background: "rgba(20, 18, 15, 0.5)" }}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 border-0 bg-transparent cursor-pointer"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={`relative z-10 w-full max-w-[720px] ${heightClass} flex flex-col overflow-hidden rounded-t-[18px]`}
        style={{
          background: "var(--ho-card)",
          color: "var(--ho-ink)",
          transform: `translateY(${dragY}px)`,
          transition: dragging ? "none" : "transform 0.2s ease",
        }}
      >
        {topBarColor && (
          <div
            aria-hidden="true"
            style={{
              height: 5,
              width: "100%",
              flexShrink: 0,
              background: topBarColor,
            }}
          />
        )}
        <button
          type="button"
          aria-label="Close sheet"
          onClick={handleTap}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex-none w-full h-[26px] border-0 bg-transparent cursor-grab touch-none flex items-center justify-center"
        >
          <span
            className="w-[40px] h-[5px] rounded-[3px]"
            style={{ background: "var(--ho-line2)" }}
          />
        </button>
        <div className="flex-none flex items-center justify-between pl-5 pr-2 pb-1">
          <div className="min-w-0 flex-1">{header}</div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            data-testid="button-close-sheet"
            className="flex-none w-[44px] h-[44px] border-0 bg-transparent cursor-pointer flex items-center justify-center"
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
        <div className={contentClassName}>{children}</div>
        {footer}
      </div>
    </div>
  );
}
