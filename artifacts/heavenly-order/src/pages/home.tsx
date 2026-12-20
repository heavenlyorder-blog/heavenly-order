import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { useListSurahs } from "@workspace/api-client-react";
import {
  READING_FONT_SIZES,
  ReadingSettingsButton,
  ReadingSettingsPopover,
} from "@/components/ReadingSettings";
import { Shell } from "@/components/shell";
import { useSearch } from "@/lib/search-context";
import { getSurahMeta } from "@/lib/surah-names";
import {
  readStoredTranslationId,
  writeStoredTranslationId,
} from "@/lib/translations";

const FONT_SIZES = READING_FONT_SIZES;

function readStorage(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export default function Home() {
  const { data, isLoading, isError, refetch } = useListSurahs();
  const search = useSearch();
  const [dark, setDark] = useState<boolean>(
    () => readStorage("ho_theme", "light") === "dark",
  );
  const [fsIndex, setFsIndex] = useState<number>(() => {
    const stored = Number(readStorage("ho_fs_index", "1"));
    return Number.isInteger(stored) && stored >= 0 && stored < FONT_SIZES.length
      ? stored
      : 1;
  });
  const [translationId, setTranslationId] = useState<number>(() =>
    readStoredTranslationId(),
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [surahFilter, setSurahFilter] = useState<"all" | "with-structures">(
    "all",
  );
  const fontSize = FONT_SIZES[fsIndex];
  const visibleSurahs =
    data?.filter(
      (surah) =>
        surahFilter === "all" || surah.hasStructure,
    ) ?? [];

  useEffect(() => {
    writeStorage("ho_theme", dark ? "dark" : "light");
    search.setSearchThemeDark(dark);
  }, [dark, search]);

  useEffect(() => {
    writeStorage("ho_fs_index", String(fsIndex));
  }, [fsIndex]);

  useEffect(() => {
    writeStoredTranslationId(translationId);
  }, [translationId]);

  return (
    <Shell
      dark={dark}
      headerActions={
        <>
          <ReadingSettingsButton
            open={settingsOpen}
            controlsId="home-reading-settings"
            onClick={() => setSettingsOpen((open) => !open)}
          />
          <ReadingSettingsPopover
            id="home-reading-settings"
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            top={68}
            right={12}
            fsIndex={fsIndex}
            onChangeFsIndex={setFsIndex}
            dark={dark}
            onChangeDark={setDark}
            translationId={translationId}
            onChangeTranslationId={setTranslationId}
          />
        </>
      }
    >
      <section className="relative rise pt-14 pb-10">
        <img
          src="/logo-rosette.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute -left-8 top-0 h-[340px] w-[340px] object-contain opacity-85 sm:h-[420px] sm:w-[420px]"
          style={{ opacity: dark ? 0.1 : 0.85 }}
        />
        <div className="relative z-10">
          <p
            className="text-[12px] font-medium uppercase tracking-[0.16em]"
            style={{ color: "var(--ho-link)" }}
          >
            Structure in the Quran
          </p>
          <h1 className="mt-4 font-serif text-[40px] leading-[1.08] tracking-tight sm:text-[52px]">
            Why does a <em>sūrah</em> start and end the way it does?
          </h1>
          <p
            className="mt-5 max-w-xl font-serif leading-relaxed"
            style={{ fontSize: fontSize + 1, color: "var(--ho-muted)" }}
          >
            Across the Quran, ideas return in a deliberate order. A passage at
            the opening of a <em>sūrah</em> is answered at its close, and themes
            repeat a few <em>āyāt</em> apart. These patterns are known as ring,
            mirror and parallel structures.
          </p>
          <p
            className="mt-4 max-w-xl font-serif leading-relaxed"
            style={{ fontSize: fontSize + 1, color: "var(--ho-muted)" }}
          >
            Heavenly Order lays out these structures one <em>sūrah</em> at a
            time. Choose a <em>sūrah</em> to see its shape, read it in order,
            and open the connections between each pair of sections.
          </p>
          <p
            className="mt-5 max-w-xl font-serif leading-relaxed"
            style={{ fontSize: fontSize - 3, color: "var(--ho-muted)" }}
          >
            The Quran’s order is often called disjointed or random. These pages
            show what is there instead.
          </p>
          <div className="mt-8 flex gap-1.5" aria-hidden>
            {["#2B6468", "#8A6420", "#6E4A73", "#33598C", "#97462F", "#4E6B2F"].map(
              (c) => (
                <span
                  key={c}
                  className="h-1.5 w-8 rounded-full"
                  style={{ background: c }}
                />
              ),
            )}
          </div>
        </div>
      </section>

      <section className="rise" style={{ animationDelay: "120ms" }}>
        <div
          role="group"
          aria-label="Filter sūrahs"
          className="mb-4 inline-flex rounded-full p-1"
          style={{ background: "var(--ho-well)" }}
        >
          <button
            type="button"
            aria-pressed={surahFilter === "all"}
            data-testid="filter-surahs-all"
            onClick={() => setSurahFilter("all")}
            className={`min-h-10 rounded-full px-5 font-medium transition-colors ${
              surahFilter === "all" ? "shadow-sm" : ""
            }`}
            style={{
              fontSize: fontSize - 4,
              background:
                surahFilter === "all" ? "var(--ho-link)" : "transparent",
              color:
                surahFilter === "all"
                  ? "var(--ho-on-accent)"
                  : "var(--ho-muted)",
            }}
          >
            All
          </button>
          <button
            type="button"
            aria-pressed={surahFilter === "with-structures"}
            data-testid="filter-surahs-structures"
            onClick={() => setSurahFilter("with-structures")}
            className={`min-h-10 rounded-full px-4 font-medium transition-colors ${
              surahFilter === "with-structures" ? "shadow-sm" : ""
            }`}
            style={{
              fontSize: fontSize - 4,
              background:
                surahFilter === "with-structures"
                  ? "var(--ho-link)"
                  : "transparent",
              color:
                surahFilter === "with-structures"
                  ? "var(--ho-on-accent)"
                  : "var(--ho-muted)",
            }}
          >
            With structures
          </button>
        </div>
        {isLoading && (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skel h-[84px]" />
            ))}
          </div>
        )}
        {isError && (
          <div
            className="rounded-xl border p-6"
            style={{
              borderColor: "var(--ho-line)",
              background: "var(--ho-card)",
            }}
          >
            <p className="font-serif text-lg">
              The list of sūrahs could not be loaded.
            </p>
            <button
              onClick={() => refetch()}
              data-testid="button-retry"
              className="mt-4 min-h-[44px] rounded-lg px-5 text-sm font-medium"
              style={{
                background: "var(--ho-ink)",
                color: "var(--ho-card)",
                fontSize: fontSize - 4,
              }}
            >
              Try again
            </button>
          </div>
        )}
        {data && data.length === 0 && (
          <div
            className="rounded-xl border border-dashed p-8 text-center"
            style={{
              borderColor: "var(--ho-line)",
              background: "var(--ho-card)",
            }}
          >
            <p className="font-serif text-lg">No sūrahs are ready yet.</p>
            <p
              className="mt-1"
              style={{ fontSize: fontSize - 4, color: "var(--ho-muted)" }}
            >
              Structures are added one at a time. Check back soon.
            </p>
          </div>
        )}
        {data && visibleSurahs.length === 0 && surahFilter === "with-structures" && (
          <div
            className="rounded-xl border border-dashed p-8 text-center"
            style={{
              borderColor: "var(--ho-line)",
              background: "var(--ho-card)",
            }}
          >
            <p className="font-serif text-lg">No structures are available yet.</p>
          </div>
        )}
        {data && visibleSurahs.length > 0 && (
          <ul className="space-y-3">
            {visibleSurahs.map((s) => {
              const displayName = getSurahMeta(s.surah)?.name ?? s.name;
              return (
              <li key={s.surah}>
                <Link
                  href={`/${s.surah}`}
                  data-testid={`link-surah-${s.surah}`}
                  className="group flex min-h-[44px] items-center gap-4 rounded-xl border px-4 py-4 transition-colors"
                  style={{
                    borderColor: "var(--ho-line)",
                    background: "var(--ho-card)",
                    color: "var(--ho-ink)",
                  }}
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-sm font-medium tabular-nums"
                    style={{
                      borderColor: "var(--ho-line)",
                      color: "var(--ho-muted)",
                    }}
                  >
                    {s.surah}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block font-serif leading-tight ${
                        /[ʿʾ]/u.test(displayName) ? "quran-name-diacritics" : ""
                      }`}
                      style={{ fontSize: fontSize + 2, color: "var(--ho-ink)" }}
                    >
                      {displayName}
                    </span>
                    <span
                      className="mt-0.5 block"
                      style={{
                        fontSize: fontSize - 5,
                        color: "var(--ho-muted)",
                      }}
                    >
                      {s.englishName} · {s.ayahCount} āyāt · {s.revelation}
                      {s.hasStructure && (
                        <span
                          className="ml-1.5 inline-flex whitespace-nowrap rounded-[4px] px-1.5 py-0.5 text-[11px] leading-none"
                          style={{
                            background: "var(--ho-well)",
                            color: "var(--ho-link)",
                          }}
                        >
                          Structure
                        </span>
                      )}
                    </span>
                  </span>
                  <span
                    dir="rtl"
                    lang="ar"
                    className="font-arabic"
                    style={{ fontSize: fontSize + 6, color: "var(--ho-ink)" }}
                  >
                    {s.arabicName}
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                    style={{ color: "var(--ho-muted)" }}
                  />
                </Link>
              </li>
              );
            })}
          </ul>
        )}
      </section>
    </Shell>
  );
}
