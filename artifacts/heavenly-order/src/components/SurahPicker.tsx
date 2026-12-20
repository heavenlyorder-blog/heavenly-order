import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useListSurahs } from "@workspace/api-client-react";
import { BottomSheet } from "@/components/BottomSheet";
import { HO_THEME } from "@/lib/pairs";
import { getSurahMeta } from "@/lib/surah-names";

interface SurahPickerProps {
  currentSurah?: number;
  currentName?: string;
  className?: string;
  basePath?: string;
  onBeforeOpen?: () => void;
}

function normalizeSearchText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

export function SurahPicker({
  currentSurah,
  currentName,
  className = "",
  basePath = "",
  onBeforeOpen,
}: SurahPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const pickerButtonRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const selectedRowRef = useRef<HTMLDivElement | null>(null);
  const [, setLocation] = useLocation();
  const { data, isLoading, isError, refetch } = useListSurahs();

  const surahs = useMemo(
    () => [...(data ?? [])].sort((a, b) => a.surah - b.surah),
    [data],
  );
  const normalizedQuery = normalizeSearchText(query.trim());
  const filteredSurahs = useMemo(
    () =>
      normalizedQuery
        ? surahs.filter((surah) =>
            normalizeSearchText(
              `${surah.surah} ${surah.name} ${getSurahMeta(surah.surah)?.name ?? ""} ${surah.englishName}`,
            ).includes(normalizedQuery),
          )
        : surahs,
    [normalizedQuery, surahs],
  );

  const currentIndex = surahs.findIndex(
    (surah) => surah.surah === currentSurah,
  );
  const current = currentIndex >= 0 ? surahs[currentIndex] : undefined;
  const buttonLabel =
    currentSurah !== undefined && (currentName || current)
      ? `${currentSurah} · ${currentName ?? current?.name}`
      : "Sūrahs";

  useEffect(() => {
    if (!open) return;
    if (normalizedQuery) {
      listRef.current?.scrollTo({ top: 0 });
    } else {
      selectedRowRef.current?.scrollIntoView({ block: "center" });
    }
  }, [currentSurah, normalizedQuery, open, surahs.length]);

  useEffect(() => {
    if (!open) return;

    const host = document.createElement("div");
    const pickerStyles = pickerButtonRef.current
      ? getComputedStyle(pickerButtonRef.current)
      : null;
    if (pickerStyles) {
      (Object.keys(HO_THEME.light) as Array<keyof typeof HO_THEME.light>).forEach(
        (property) => {
          const resolved = pickerStyles.getPropertyValue(property).trim();
          host.style.setProperty(property, resolved || HO_THEME.light[property]);
        },
      );
    } else {
      (Object.keys(HO_THEME.light) as Array<keyof typeof HO_THEME.light>).forEach(
        (property) => {
          host.style.setProperty(property, HO_THEME.light[property]);
        },
      );
    }
    document.body.appendChild(host);
    setPortalHost(host);

    return () => host.remove();
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setPortalHost(null);
  }, []);

  const navigateTo = (surah: number) => {
    close();
    setLocation(`${basePath}/${surah}`);
  };

  return (
    <>
      <button
        ref={pickerButtonRef}
        type="button"
        aria-label={`Choose a sūrah. Current selection: ${buttonLabel}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          onBeforeOpen?.();
          setQuery("");
          setOpen(true);
        }}
        data-testid="button-surah-picker"
        title={buttonLabel}
        className={`inline-flex max-w-full flex-nowrap h-9 min-w-0 items-center gap-1.5 rounded-full px-2.5 max-[360px]:px-1.5 text-left font-sans text-[13px] font-medium whitespace-nowrap transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B6468] ${className}`}
        style={{ color: "var(--ho-ink, #23201B)" }}
      >
        <span className="min-w-0 truncate whitespace-nowrap">
          {buttonLabel}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 stroke-[2.25]"
        />
      </button>

      {open &&
        portalHost &&
        createPortal(
          <BottomSheet
            open={open}
            onClose={close}
            ariaLabel="Choose a sūrah"
            header={
              <h2 className="font-serif text-[22px] font-medium leading-tight">
                Sūrahs
              </h2>
            }
            topBarColor="var(--ho-ink, #23201B)"
            heightClass="h-[84dvh]"
            contentClassName="min-h-0 flex-1 overflow-hidden p-0"
            footer={
              <div
                className="flex flex-none gap-3 border-t px-5 pt-3"
                style={{
                  background: "var(--ho-card)",
                  borderColor: "var(--ho-line)",
                  paddingBottom: "calc(12px + env(safe-area-inset-bottom))",
                }}
              >
                <button
                  type="button"
                  disabled={currentIndex <= 0}
                  onClick={() => {
                    const previous =
                      currentIndex > 0 ? surahs[currentIndex - 1] : undefined;
                    if (previous) navigateTo(previous.surah);
                  }}
                  data-testid="button-surah-previous"
                  className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    background: "var(--ho-bg)",
                    borderColor: "var(--ho-line)",
                    color: "var(--ho-ink)",
                  }}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentIndex < 0 || currentIndex >= surahs.length - 1}
                  onClick={() => {
                    const next =
                      currentIndex >= 0 ? surahs[currentIndex + 1] : undefined;
                    if (next) navigateTo(next.surah);
                  }}
                  data-testid="button-surah-next"
                  className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    background: "var(--ho-bg)",
                    borderColor: "var(--ho-line)",
                    color: "var(--ho-ink)",
                  }}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            }
          >
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex-none px-5 pb-3 pt-2">
                <label htmlFor="surah-picker-search" className="sr-only">
                  Search sūrahs by name or number
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#70685B]"
                    aria-hidden="true"
                  />
                  <input
                    id="surah-picker-search"
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search by name or number"
                    autoComplete="off"
                    data-testid="input-surah-filter"
                    className="h-11 w-full rounded-[11px] border bg-transparent pl-10 pr-3 font-sans text-[14px] outline-none focus:ring-2 focus:ring-[#2B6468]/40"
                    style={{
                      borderColor: "var(--ho-line)",
                      color: "var(--ho-ink)",
                      background: "var(--ho-bg)",
                    }}
                  />
                </div>
              </div>

              <div
                ref={listRef}
                className="min-h-0 flex-1 overflow-y-auto px-5 pb-3"
                role="list"
                aria-label="Available sūrahs"
                data-testid="surah-picker-list"
              >
                {isLoading && (
                  <div className="space-y-2" aria-label="Loading sūrahs">
                    {[0, 1, 2, 3, 4].map((item) => (
                      <div
                        key={item}
                        className="h-12 animate-pulse rounded-[11px]"
                        style={{
                          background: "var(--ho-well, rgba(0,0,0,0.05))",
                        }}
                      />
                    ))}
                  </div>
                )}
                {isError && (
                  <div className="rounded-xl border p-4 text-center">
                    <p className="font-serif text-[17px]">
                      Sūrahs could not be loaded.
                    </p>
                    <button
                      type="button"
                      onClick={() => void refetch()}
                      data-testid="button-retry-surahs"
                      className="mt-3 min-h-[40px] rounded-full px-4 text-[13px] font-medium"
                      style={{
                        background: "var(--ho-ink)",
                        color: "var(--ho-card)",
                      }}
                    >
                      Try again
                    </button>
                  </div>
                )}
                {!isLoading && !isError && filteredSurahs.length === 0 && (
                  <p className="py-8 text-center font-serif text-[17px] text-[#5E574B]">
                    No matching sūrahs.
                  </p>
                )}
                {!isLoading &&
                  !isError &&
                  filteredSurahs.map((surah) => {
                    const selected = surah.surah === currentSurah;
                    return (
                      <div
                        key={surah.surah}
                        ref={selected ? selectedRowRef : undefined}
                        role="listitem"
                        className="mb-1.5"
                      >
                        <button
                          type="button"
                          aria-current={selected ? "page" : undefined}
                          onClick={() => navigateTo(surah.surah)}
                          data-testid={`button-surah-picker-row-${surah.surah}`}
                          className="flex min-h-[48px] w-full min-w-0 items-center gap-2 rounded-[11px] border px-3 text-left transition-colors"
                          style={{
                            background: selected
                              ? "rgba(43, 100, 104, 0.10)"
                              : "transparent",
                            borderColor: selected
                              ? "rgba(43, 100, 104, 0.32)"
                              : "transparent",
                            color: "var(--ho-ink)",
                          }}
                        >
                          <span className="shrink-0 text-[12px] tabular-nums text-[#70685B]">
                            {surah.surah}
                          </span>
                          <span
                            aria-hidden="true"
                            className="shrink-0 text-[#CFC3AA]"
                          >
                            ·
                          </span>
                          <span className="min-w-0 truncate whitespace-nowrap font-serif text-[16px]">
                            {getSurahMeta(surah.surah)?.name ?? surah.name}
                          </span>
                          <span
                            aria-hidden="true"
                            className="shrink-0 text-[#CFC3AA]"
                          >
                            ·
                          </span>
                          <span className="min-w-0 flex-1 truncate whitespace-nowrap text-[12px] text-[#5E574B]">
                            {surah.englishName}
                          </span>
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </BottomSheet>,
          portalHost,
        )}
    </>
  );
}
