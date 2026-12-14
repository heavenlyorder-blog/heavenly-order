import { useEffect, useRef, useState, type CSSProperties } from "react";
import { pairColor, HO_THEME } from "@/lib/pairs";
import { useSearch } from "@/lib/search-context";
import { getSurahMeta } from "@/lib/surah-names";
import { renderTextWithQuranicSymbols } from "@/lib/rich-text";

const EXAMPLES = ["faces", "food", "reminder", "80:33"] as const;

export function SearchTriggerButton({
  onBeforeOpen,
}: {
  onBeforeOpen?: () => void;
}) {
  const { openSearch } = useSearch();

  return (
    <button
      type="button"
      aria-label="Search the Quran"
      data-testid="button-search"
      onClick={() => {
        onBeforeOpen?.();
        openSearch();
      }}
      className="w-[44px] h-[44px] max-[360px]:h-10 max-[360px]:w-10 border-0 bg-transparent cursor-pointer flex items-center justify-center"
      style={{ color: "var(--ho-ink, #23201B)" }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
    </button>
  );
}

export function SearchOverlay() {
  const {
    isOpen,
    query,
    parsedRef,
    catalog,
    localResults,
    externalResults,
    loading,
    error,
    readingBySurah,
    dark,
    closeSearch,
    setQuery,
    clearQuery,
    jumpToAyahFromSearch,
  } = useSearch();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [winW, setWinW] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 390,
  );

  useEffect(() => {
    const onResize = () => setWinW(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeSearch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, closeSearch]);

  if (!isOpen) return null;

  const isDesktop = winW >= 1024;
  const themeVars = (
    dark ? HO_THEME.dark : HO_THEME.light
  ) as unknown as CSSProperties;
  const qTrim = query.trim();
  const hasQ = query.length > 0;
  const showHint = qTrim.length < 2 && !parsedRef;

  // Resolve direct āyah reference against our on-site catalog
  let refIn: {
    surah: number;
    ayah: number;
    lab: string;
    pair: string;
    head: string;
    sub: string;
  } | null = null;
  let refOut: {
    head: string;
    sub: string;
    href: string;
  } | null = null;

  if (parsedRef) {
    const onSite = catalog.find((c) => c.surah === parsedRef.surah);
    if (onSite && parsedRef.ayah >= 1 && parsedRef.ayah <= onSite.ayahCount) {
      const selectedReadingId = readingBySurah[String(onSite.surah)];
      const reading =
        onSite.readings.find((r) => r.id === selectedReadingId) ??
        onSite.readings[0];
      const sec = reading?.sections.find(
        (s) => parsedRef.ayah >= s.from && parsedRef.ayah <= s.to,
      );
      if (sec) {
        const surahName = getSurahMeta(onSite.surah)?.name ?? onSite.name;
        refIn = {
          surah: onSite.surah,
          ayah: parsedRef.ayah,
          lab: sec.label,
          pair: sec.pair ?? sec.label,
          head: `Go to ${surahName} ${onSite.surah}:${parsedRef.ayah}`,
          sub: `${sec.label} · ${sec.title}`,
        };
      } else if (onSite.readings.length === 0) {
        const surahName = getSurahMeta(onSite.surah)?.name ?? onSite.name;
        refIn = {
          surah: onSite.surah,
          ayah: parsedRef.ayah,
          lab: "Quran",
          pair: "A",
          head: `Go to ${surahName} ${onSite.surah}:${parsedRef.ayah}`,
          sub: "Read this āyah on Heavenly Order",
        };
      }
    }
    if (!refIn) {
      refOut = {
        head: `Open ${parsedRef.surahName} ${parsedRef.surah}:${parsedRef.ayah} on Quran.com`,
        sub: "This sūrah is not on Heavenly Order yet.",
        href: `https://quran.com/${parsedRef.surah}/${parsedRef.ayah}`,
      };
    }
  }

  const hasLocal = !parsedRef && localResults.length > 0;
  const hasExt = !parsedRef && externalResults.length > 0;
  const noHits =
    qTrim.length >= 2 &&
    !parsedRef &&
    !loading &&
    !error &&
    !hasLocal &&
    !hasExt;

  const refInColors = refIn ? pairColor(refIn.pair, dark) : null;

  return (
    <div
      style={themeVars}
      className="fixed inset-0 z-50"
      data-testid="search-overlay"
    >
      <button
        type="button"
        aria-label="Close search"
        onClick={closeSearch}
        className="fixed inset-0 border-0 cursor-default"
        style={{
          background: isDesktop ? "rgba(20, 18, 15, 0.25)" : "transparent",
        }}
      />

      <div
        role="dialog"
        aria-label="Search the Quran"
        aria-modal="true"
        data-testid="search-panel"
        style={
          isDesktop
            ? {
                position: "fixed",
                top: 64,
                right: 24,
                width: 520,
                maxWidth: "calc(100vw - 48px)",
                maxHeight: "calc(100vh - 96px)",
                background: "var(--ho-bg)",
                color: "var(--ho-ink)",
                border: "1px solid var(--ho-line)",
                borderRadius: 16,
                boxShadow: "0 18px 40px rgba(20, 18, 15, 0.25)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }
            : {
                position: "fixed",
                inset: 0,
                background: "var(--ho-bg)",
                color: "var(--ho-ink)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }
        }
      >
        {/* Top search bar */}
        <div
          className="flex-none flex items-center gap-1 py-2 pr-2 pl-1"
          style={{
            borderBottom: "1px solid var(--ho-line)",
            background: "var(--ho-card)",
          }}
        >
          <button
            type="button"
            aria-label="Close search"
            data-testid="button-close-search"
            onClick={closeSearch}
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
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>

          <label htmlFor="ho-search-input" className="sr-only">
            Search the Quran
          </label>
          <input
            ref={inputRef}
            id="ho-search-input"
            type="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Search a word, phrase or 80:33"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="input-search-query"
            className="flex-1 min-w-0 h-[44px] rounded-[22px] px-4 font-sans text-[16px] outline-none"
            style={{
              border: "1px solid var(--ho-line2)",
              background: "var(--ho-bg)",
              color: "var(--ho-ink)",
            }}
          />

          {hasQ && (
            <button
              type="button"
              aria-label="Clear search"
              data-testid="button-clear-search"
              onClick={() => {
                clearQuery();
                inputRef.current?.focus();
              }}
              className="flex-none w-[44px] h-[44px] border-0 bg-transparent cursor-pointer flex items-center justify-center"
              style={{ color: "var(--ho-muted)" }}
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
          )}
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-[18px] pt-4 pb-6 flex flex-col gap-5">
          {showHint && (
            <div>
              <p
                className="m-0 font-sans text-[15px] leading-[1.5]"
                style={{ color: "var(--ho-muted)" }}
              >
                Search the Sahih International translation, or go straight to an
                āyah by its number.
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    data-testid={`button-search-example-${example}`}
                    onClick={() => setQuery(example)}
                    className="min-h-[38px] px-[14px] rounded-[19px] cursor-pointer font-sans text-[14px] font-medium"
                    style={{
                      border: "1px solid var(--ho-line2)",
                      background: "var(--ho-card)",
                      color: "var(--ho-ink)",
                    }}
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          )}

          {refIn && refInColors && (
            <button
              type="button"
              data-testid="button-search-ref-in"
              onClick={() => jumpToAyahFromSearch(refIn.surah, refIn.ayah)}
              className="w-full flex items-center gap-3 p-[14px] rounded-[12px] text-left cursor-pointer"
              style={{
                border: `2px solid ${refInColors.color}`,
                background: refInColors.tint,
              }}
            >
              <span
                className="flex-none font-sans text-[13px] font-semibold rounded-[5px] px-2 py-[3px]"
                style={{
                  color: "var(--ho-on-accent)",
                  background: refInColors.color,
                }}
              >
                {refIn.lab}
              </span>
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span
                  className="font-sans text-[15px] font-semibold"
                  style={{ color: "var(--ho-ink)" }}
                >
                  {refIn.head}
                </span>
                <span
                  className="font-sans text-[13px]"
                  style={{ color: "var(--ho-muted)" }}
                >
                  {refIn.sub}
                </span>
              </span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
                className="flex-none"
                style={{ color: "var(--ho-muted)" }}
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          )}

          {refOut && (
            <a
              href={refOut.href}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="link-search-ref-out"
              className="flex items-center gap-3 p-[14px] rounded-[12px] no-underline"
              style={{
                border: "1px solid var(--ho-line)",
                background: "var(--ho-card)",
              }}
            >
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span
                  className="font-sans text-[15px] font-semibold"
                  style={{ color: "var(--ho-ink)" }}
                >
                  {refOut.head}
                </span>
                <span
                  className="font-sans text-[13px]"
                  style={{ color: "var(--ho-muted)" }}
                >
                  {refOut.sub}
                </span>
              </span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                aria-hidden="true"
                className="flex-none"
                style={{ color: "var(--ho-muted)" }}
              >
                <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
              </svg>
            </a>
          )}

          {loading && !parsedRef && (
            <p
              className="m-0 font-sans text-[14px]"
              style={{ color: "var(--ho-muted)" }}
            >
              Searching…
            </p>
          )}

          {error && !parsedRef && (
            <p
              className="m-0 font-sans text-[14px]"
              style={{ color: "var(--ho-muted)" }}
            >
              {error}
            </p>
          )}

          {hasLocal && (
            <section className="flex flex-col gap-2">
              <h2
                className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{ color: "var(--ho-muted)" }}
              >
                On Heavenly Order · {localResults.length}{" "}
                {localResults.length === 1 ? "result" : "results"}
              </h2>
              {localResults.map((hit) => {
                const pc = pairColor(hit.sectionPair || "A", dark);
                const hasSection = Boolean(hit.sectionLabel);
                const surahName = getSurahMeta(hit.surah)?.name ?? hit.surahName;
                return (
                  <button
                    key={`${hit.surah}:${hit.ayah}`}
                    type="button"
                    data-testid={`search-local-${hit.surah}-${hit.ayah}`}
                    onClick={() => jumpToAyahFromSearch(hit.surah, hit.ayah)}
                    className="w-full flex flex-col gap-1.5 text-left px-[14px] py-3 rounded-[12px] cursor-pointer"
                    style={{
                      border: "1px solid var(--ho-line)",
                      background: "var(--ho-card)",
                    }}
                  >
                    <span className="flex items-center gap-2 flex-wrap">
                      {hasSection && (
                        <span
                          className="flex-none font-sans text-[11px] font-semibold rounded-[4px] px-1.5 py-[2px]"
                          style={{
                            color: "var(--ho-on-accent)",
                            background: pc.color,
                          }}
                        >
                          {hit.sectionLabel}
                        </span>
                      )}
                      <span
                        className="font-sans text-[12px] font-semibold"
                        style={{ color: "var(--ho-muted)" }}
                      >
                        {surahName} {hit.surah}:{hit.ayah}
                        {hit.sectionTitle ? ` · ${hit.sectionTitle}` : ""}
                      </span>
                    </span>
                    <span
                      dir={hit.isArabic ? "rtl" : undefined}
                      className={
                        hit.isArabic
                          ? "block w-full text-right font-arabic text-[21px] leading-[1.9]"
                          : "font-serif text-[16px] leading-[1.5]"
                      }
                      style={{ color: "var(--ho-text)" }}
                    >
                      {hit.segments.map((seg, idx) =>
                        seg.highlight ? (
                          <mark
                            key={idx}
                            style={{
                              background: pc.tint,
                              color: "inherit",
                              borderRadius: 3,
                              padding: "0 2px",
                              boxShadow: `inset 0 -2px 0 ${pc.color}`,
                            }}
                          >
                            {renderTextWithQuranicSymbols(seg.text)}
                          </mark>
                        ) : (
                          <span key={idx}>
                            {renderTextWithQuranicSymbols(seg.text)}
                          </span>
                        ),
                      )}
                    </span>
                    {hit.isArabic && hit.translation && (
                      <span
                        className="font-serif text-[14px] leading-[1.45]"
                        style={{ color: "var(--ho-muted)" }}
                      >
                        {renderTextWithQuranicSymbols(hit.translation)}
                      </span>
                    )}
                  </button>
                );
              })}
            </section>
          )}

          {hasExt && (
            <section className="flex flex-col gap-2">
              <h2
                className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{ color: "var(--ho-muted)" }}
              >
                Elsewhere in the Quran
              </h2>
              <p
                className="m-0 font-sans text-[13px]"
                style={{ color: "var(--ho-muted)" }}
              >
                Not on Heavenly Order yet. These open on Quran.com.
              </p>
              {externalResults.map((hit) => {
                const meta = getSurahMeta(hit.surah);
                const label = meta
                  ? `${meta.name} ${hit.verseKey}`
                  : hit.verseKey;
                return (
                  <a
                    key={hit.verseKey}
                    href={hit.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`search-ext-${hit.surah}-${hit.ayah}`}
                    className="flex flex-col gap-1 px-[14px] py-3 rounded-[12px] no-underline"
                    style={{
                      border: "1px solid var(--ho-line)",
                      background: "var(--ho-card)",
                    }}
                  >
                    <span
                      className="font-sans text-[12px] font-semibold"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      {label} ↗
                    </span>
                    <span
                      dir={hit.isArabic ? "rtl" : undefined}
                      className={
                        hit.isArabic
                          ? "block w-full text-right font-arabic text-[21px] leading-[1.9]"
                          : "font-serif text-[16px] leading-[1.5]"
                      }
                      style={{ color: "var(--ho-text)" }}
                    >
                      {hit.segments.map((seg, idx) =>
                        seg.highlight ? (
                          <mark
                            key={idx}
                            style={{
                              background: "var(--ho-well)",
                              color: "inherit",
                              borderRadius: 3,
                              padding: "0 2px",
                            }}
                          >
                            {renderTextWithQuranicSymbols(seg.text)}
                          </mark>
                        ) : (
                          <span key={idx}>
                            {renderTextWithQuranicSymbols(seg.text)}
                          </span>
                        ),
                      )}
                    </span>
                  </a>
                );
              })}
            </section>
          )}

          {noHits && (
            <p
              className="m-0 font-sans text-[15px] leading-[1.5]"
              style={{ color: "var(--ho-muted)" }}
            >
              No matches for “{qTrim}”. Try a single word, or an āyah number
              such as 80:33.
            </p>
          )}

          <p
            className="mt-auto pt-2 mb-0 font-sans text-[11px]"
            style={{ color: "var(--ho-muted)" }}
          >
            Search by Quran Foundation
          </p>
        </div>
      </div>
    </div>
  );
}
