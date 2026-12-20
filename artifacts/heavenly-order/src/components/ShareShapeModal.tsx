import { useEffect, useState } from "react";
import type { SurahDetail, SurahReading } from "@workspace/api-client-react";

interface ShareShapeModalProps {
  open: boolean;
  onClose: () => void;
  data: SurahDetail;
  initialReadingId: string;
  innerStructureKey?: string | null;
  innerViewId?: string | null;
  customPreviewUrl?: string | null;
  customShareUrl?: string | null;
  customFileSuffix?: string | null;
  customShareLabel?: string | null;
  onToast: (message: string) => void;
}

const SHARE_SITE_HOST = "heavenlyorder.app";

export function ShareShapeModal({
  open,
  onClose,
  data,
  initialReadingId,
  innerStructureKey,
  innerViewId,
  customPreviewUrl,
  customShareUrl,
  customFileSuffix,
  customShareLabel,
  onToast,
}: ShareShapeModalProps) {
  const [busy, setBusy] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [previewState, setPreviewState] = useState<{
    url: string;
    status: "loading" | "ready" | "error";
    height?: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const selectedReading: SurahReading | undefined = data.readings.find(
    (reading) => reading.id === initialReadingId,
  );
  const selectedInnerView =
    selectedReading && innerStructureKey && innerViewId
      ? selectedReading.innerStructures?.[innerStructureKey]?.views.find(
          (view) => view.id === innerViewId,
        )
      : undefined;
  const previewParams = new URLSearchParams();
  if (selectedReading) previewParams.set("reading", selectedReading.id);
  if (innerStructureKey && innerViewId) {
    previewParams.set("innerStructure", innerStructureKey);
    previewParams.set("innerView", innerViewId);
  }
  const previewUrl =
    customPreviewUrl ??
    (selectedReading
      ? `/api/share/${encodeURIComponent(String(data.surah))}.png?${previewParams.toString()}`
      : null);
  const currentPreviewStatus =
    previewUrl && previewState?.url === previewUrl
      ? previewState.status
      : "loading";
  const currentPreviewHeight =
    previewUrl && previewState?.url === previewUrl
      ? previewState.height
      : undefined;
  const shareUrl = customShareUrl ?? `https://${SHARE_SITE_HOST}/${data.surah}`;
  const fileSuffix =
    customFileSuffix ??
    selectedInnerView?.id ??
    selectedReading?.id ??
    "shape";
  const fileName = `heavenly-order-surah-${data.surah}-${fileSuffix}.png`;
  const sharedShapeLabel =
    customShareLabel ??
    selectedInnerView?.label ??
    selectedReading?.label ??
    "shape";

  const fetchSelectedImage = async (): Promise<Blob> => {
    if (!previewUrl || !selectedReading) {
      throw new Error("Choose an available reading before sharing.");
    }
    const response = await fetch(previewUrl, {
      method: "GET",
      credentials: "same-origin",
    });
    if (!response.ok) {
      throw new Error(`Image request failed (${response.status}).`);
    }
    const blob = await response.blob();
    if (!blob.size) throw new Error("The image response was empty.");
    return blob;
  };

  const triggerDownload = (blob: Blob) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  const handleSave = async () => {
    if (busy || !selectedReading) return;
    setBusy(true);
    try {
      const blob = await fetchSelectedImage();
      triggerDownload(blob);
      onClose();
      onToast("Image saved");
    } catch {
      onToast("Could not save the image. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (busy || !selectedReading) return;
    setBusy(true);
    try {
      const blob = await fetchSelectedImage();
      const file = new File([blob], fileName, { type: "image/png" });
      const shareData: ShareData = {
        title: `Sūrat ${data.name} — ${sharedShapeLabel}`,
        text: `The ${sharedShapeLabel} structure of Sūrat ${data.name} (Sūrah ${data.surah}). Read the connections at ${shareUrl}`,
        url: shareUrl,
        files: [file],
      };

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share(shareData);
          onClose();
          return;
        } catch (error) {
          if ((error as Error)?.name === "AbortError") return;
        }
      }

      triggerDownload(blob);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        }
      } catch {
        // Clipboard access can be unavailable in desktop browsers.
      }
      onClose();
      onToast("Image saved and link copied");
    } catch {
      onToast("Could not prepare the image to share. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      style={{ background: "rgba(20, 18, 15, 0.82)" }}
    >
      <button
        type="button"
        aria-label="Close share dialog"
        onClick={onClose}
        data-testid="button-close-share-backdrop"
        className="fixed inset-0 border-0 bg-transparent cursor-pointer"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share the shape of the sūrah"
        data-testid="share-shape-modal"
        className="relative z-10 mx-auto px-4 py-5 sm:px-5 sm:py-6 max-w-[440px] min-h-[100dvh] flex flex-col justify-center gap-3"
      >
        <div
          data-testid="share-card-preview"
          className="relative w-full overflow-hidden rounded-[13px]"
          style={{
            background: "#F4EEE2",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.35)",
            flexShrink: 0,
          aspectRatio: `1080 / ${currentPreviewHeight ?? 1350}`,
          }}
        >
          {previewUrl && selectedReading ? (
            <>
              <img
                key={`${previewUrl}-${previewAttempt}`}
                src={previewUrl}
                alt={`Share image for Sūrat ${data.name}, ${sharedShapeLabel}. A structured map of its sections and āyah ranges.`}
                data-testid="img-share-preview"
                onLoad={(event) =>
                  setPreviewState({
                    url: previewUrl,
                    status: "ready",
                    height: event.currentTarget.naturalHeight,
                  })
                }
                onError={() =>
                  setPreviewState({ url: previewUrl, status: "error" })
                }
                className="absolute inset-0 block h-full w-full"
              />
              {currentPreviewStatus === "loading" && (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="status-share-preview-loading"
                  className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center"
                  style={{ background: "#F4EEE2", color: "#5E574B" }}
                >
                  <div
                    aria-hidden="true"
                    className="w-9 h-9 rounded-full"
                    style={{
                      border: "2px solid #D8CDB8",
                      borderTopColor: "#2B6468",
                      animation: "share-image-spin 1s linear infinite",
                    }}
                  />
                  <span className="font-sans text-[13px]">
                    Preparing this reading’s image…
                  </span>
                </div>
              )}
              {currentPreviewStatus === "error" && (
                <div
                  role="alert"
                  data-testid="status-share-preview-error"
                  className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-7 text-center"
                  style={{ background: "#F4EEE2", color: "#5E574B" }}
                >
                  <span className="font-serif text-[21px] text-[#23201B]">
                    Image unavailable
                  </span>
                  <span className="font-sans text-[13px] leading-relaxed">
                    We couldn’t load the {sharedShapeLabel} image.
                  </span>
                  <button
                    type="button"
                    data-testid="button-retry-share-preview"
                    onClick={() => {
                      setPreviewState({ url: previewUrl, status: "loading" });
                      setPreviewAttempt((attempt) => attempt + 1);
                    }}
                    className="mt-1 rounded-full border px-4 py-2 font-sans text-[13px] font-semibold"
                    style={{
                      borderColor: "#B8A47C",
                      color: "#2B6468",
                      background: "transparent",
                    }}
                  >
                    Try again
                  </button>
                </div>
              )}
            </>
          ) : (
            <div
              role="alert"
              data-testid="status-share-reading-error"
              className="flex min-h-[260px] flex-col items-center justify-center gap-2 px-7 text-center"
              style={{ color: "#5E574B" }}
            >
              <span className="font-serif text-[21px] text-[#23201B]">
                Reading unavailable
              </span>
              <span className="font-sans text-[13px] leading-relaxed">
                The selected reading is no longer available. Choose another
                reading to continue.
              </span>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || !selectedReading}
            onClick={handleShare}
            data-testid="button-share-image-link"
            className="flex-1 min-h-[46px] rounded-[23px] border-0 cursor-pointer font-sans text-[14px] font-semibold disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8C9A8]"
            style={{ background: "#FFFDF8", color: "#23201B" }}
          >
            {busy ? "Preparing…" : "Share image and link"}
          </button>
          <button
            type="button"
            disabled={busy || !selectedReading}
            onClick={handleSave}
            data-testid="button-save-image"
            className="flex-none min-h-[46px] px-4 rounded-[23px] bg-transparent cursor-pointer font-sans text-[14px] font-semibold disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8C9A8]"
            style={{ border: "1px solid #FFFDF8", color: "#FFFDF8" }}
          >
            Save
          </button>
          <button
            type="button"
            aria-label="Close share dialog"
            onClick={onClose}
            data-testid="button-close-share"
            className="flex-none w-[46px] h-[46px] rounded-[23px] bg-transparent cursor-pointer flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8C9A8]"
            style={{ border: "1px solid #FFFDF8", color: "#FFFDF8" }}
          >
            <svg
              width="18"
              height="18"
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
      </div>
      <style>{`
        @keyframes share-image-spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
