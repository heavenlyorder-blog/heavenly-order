import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { keepPreviousData, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import {
  useGetSurah,
  useGetSurahAudio,
  getGetSurahQueryKey,
  getGetSurahAudioQueryKey,
} from "@workspace/api-client-react";
import type {
  AyahText,
  ReciterInfo,
  SurahSection,
} from "@workspace/api-client-react";
import { AccountMenu } from "@/components/AccountMenu";
import {
  ReadingSettingsButton,
  ReadingSettingsPopover,
} from "@/components/ReadingSettings";
import { SearchTriggerButton } from "@/components/SearchOverlay";
import { SurahPicker } from "@/components/SurahPicker";
import { useSearch } from "@/lib/search-context";
import { getSurahMeta } from "@/lib/surah-names";
import {
  DEFAULT_TRANSLATION_ID,
  readStoredTranslationId,
  writeStoredTranslationId,
} from "@/lib/translations";
import {
  ConnectionsPanel,
  ConnectionsSheet,
} from "@/components/ConnectionsSheet";
import { DesktopSidebar } from "@/components/DesktopSidebar";
import { HowToReadSheet } from "@/components/HowToReadSheet";
import { MapSheet } from "@/components/MapSheet";
import { ReciterSheet } from "@/components/ReciterSheet";
import { ShareShapeModal } from "@/components/ShareShapeModal";
import {
  buildShapeRows,
  findTwinIndex,
  isParallelReading,
  sectionConnectionKey,
} from "@/lib/shape-layout";
import {
  AUTH_ME_QUERY_KEY,
  surahBookmarksQueryKey,
  toggleAyahBookmarkApi,
  useAuth,
  useSurahBookmarks,
} from "@/lib/auth";
import {
  formatAyahRange,
  formatSectionAyahRange,
  HO_THEME,
  pairColor,
} from "@/lib/pairs";
import { sliceAyahForPart } from "@/lib/partial-ayah";
import {
  renderInlineItalics,
  renderTextWithQuranicSymbols,
} from "@/lib/rich-text";

const DEFAULT_RECITER_ID = 6;
const DEFAULT_RECITER: ReciterInfo = {
  id: 6,
  name: "Mahmoud Khalil Al-Husary",
  style: "Murattal",
};

type TextMode = "translation" | "arabic" | "both";
const FONT_SIZES = [16, 18, 20, 22, 24] as const;

const MODE_OPTIONS: Array<{ value: TextMode; label: string }> = [
  { value: "translation", label: "Translation" },
  { value: "arabic", label: "Arabic" },
  { value: "both", label: "Both" },
];

function normalizeCredit(credit: string | null | undefined): string {
  return credit?.trim().replace(/\.+$/u, "") ?? "";
}

function readStorage(key: string, fallback: string): string {
  try {
    const val = window.localStorage.getItem(key);
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage errors in private browsing
  }
}

function useViewportWidth(): number {
  const [width, setWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 390,
  );
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return width;
}

interface AyahPopoverState {
  number: number;
  pair: string;
  x: number;
  y: number;
  h: number;
}

export default function SurahPage() {
  const params = useParams<{ surahNumber: string }>();
  const surahNumber = Number(params.surahNumber);
  const valid =
    Number.isInteger(surahNumber) && surahNumber >= 1 && surahNumber <= 114;

  const [translationId, setTranslationId] = useState<number>(() =>
    readStoredTranslationId(),
  );

  const { data, isLoading, isFetching, isError, error, refetch } = useGetSurah(
    surahNumber,
    { translationId },
    {
      query: {
        enabled: valid,
        queryKey: getGetSurahQueryKey(surahNumber, { translationId }),
        placeholderData: keepPreviousData,
      },
    },
  );
  const isDefaultTranslation =
    (data?.attribution.translationId ?? translationId) ===
    DEFAULT_TRANSLATION_ID;
  const displayName = data
    ? (getSurahMeta(data.surah)?.name ?? data.name)
    : "";

  // Responsive layout breakpoints matching the canvas:
  // < 768px: Phone v4
  // 768–1023px: Tablet upright
  // 1024–1299px: Tablet sideways (left 300px, right 360px)
  // 1300–1399px: Desktop (left 360px, right 420px)
  // 1400px+: Three-column desktop (left 360px, text, right 380px)
  const vw = useViewportWidth();
  const isWide = vw >= 1024;
  const isTabletUpright = vw >= 768 && vw < 1024;
  const isExtraWide = vw >= 1400;
  const leftW = vw >= 1300 ? 360 : 300;
  const rightW = isExtraWide ? 380 : vw >= 1300 ? 420 : 360;

  // Persisted reading preferences (browser localStorage only)
  const [dark, setDark] = useState<boolean>(
    () => readStorage("ho_theme", "light") === "dark",
  );
  const [fsIndex, setFsIndex] = useState<number>(() => {
    const stored = Number(readStorage("ho_fs_index", "1"));
    return Number.isInteger(stored) &&
      stored >= 0 &&
      stored < FONT_SIZES.length
      ? stored
      : 1;
  });
  const [mode, setMode] = useState<TextMode>(() => {
    const stored = readStorage("ho_mode", "translation");
    return stored === "arabic" || stored === "both" ? stored : "translation";
  });
  const [showIntro, setShowIntro] = useState<boolean>(
    () => readStorage("ho_intro_dismissed", "false") !== "true",
  );
  const [reciterId, setReciterId] = useState<number>(() => {
    const stored = Number(
      readStorage("ho_reciter_id", String(DEFAULT_RECITER_ID)),
    );
    return Number.isInteger(stored) && stored > 0 ? stored : DEFAULT_RECITER_ID;
  });

  const { data: audioData, isFetching: audioLoading } = useGetSurahAudio(
    surahNumber,
    reciterId,
    {
      query: {
        enabled: valid,
        queryKey: getGetSurahAudioQueryKey(surahNumber, reciterId),
        staleTime: 1000 * 60 * 30,
      },
    },
  );

  // Page state
  const [readingId, setReadingId] = useState<string | null>(null);
  const [curIndex, setCurIndex] = useState(0);
  const [sheetPair, setSheetPair] = useState<string | null>(null);
  const [panelSectionOverride, setPanelSectionOverride] = useState<
    number | null
  >(null);
  const [sheetInnerStructureKey, setSheetInnerStructureKey] = useState<
    string | null
  >(null);
  const [sheetTab, setSheetTab] = useState<"text" | "inner">("text");
  const [mapOpen, setMapOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [reciterOpen, setReciterOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareInnerTarget, setShareInnerTarget] = useState<{
    structureKey: string;
    viewId: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [popover, setPopover] = useState<AyahPopoverState | null>(null);
  const [backTarget, setBackTarget] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Audio player state
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playingAyah, setPlayingAyah] = useState<number | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [searchHighlightAyah, setSearchHighlightAyah] = useState<number | null>(
    null,
  );
  const searchHighlightTimerRef = useRef<number | null>(null);
  const [backToCoherence, setBackToCoherence] = useState(false);
  const backCoherenceTimerRef = useRef<number | null>(null);
  const coherenceSectionRef = useRef<HTMLElement | null>(null);
  const search = useSearch();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const resumeAyahRef = useRef<number | null>(null);
  const shouldAutoResumeRef = useRef<boolean>(false);
  const lastScrolledAyahRef = useRef<number | null>(null);
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);
  const midScrollRef = useRef<HTMLDivElement | null>(null);
  const programmaticJumpTimerRef = useRef<number | null>(null);
  const backTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    writeStorage("ho_theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    writeStorage("ho_fs_index", String(fsIndex));
  }, [fsIndex]);

  useEffect(() => {
    writeStorage("ho_mode", mode);
  }, [mode]);

  useEffect(() => {
    writeStorage("ho_reciter_id", String(reciterId));
  }, [reciterId]);

  useEffect(() => {
    writeStoredTranslationId(translationId);
  }, [translationId]);

  // Reset reading & audio selection when navigating to a different sūrah
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlaying(false);
    setBuffering(false);
    setPlayingAyah(null);
    setProgressPct(0);
    lastScrolledAyahRef.current = null;
    resumeAyahRef.current = null;
    shouldAutoResumeRef.current = false;
    setReadingId(null);
    setCurIndex(0);
    if (programmaticJumpTimerRef.current !== null) {
      window.clearTimeout(programmaticJumpTimerRef.current);
      programmaticJumpTimerRef.current = null;
    }
    setSheetPair(null);
    setPanelSectionOverride(null);
    setMapOpen(false);
    setHowOpen(false);
    setReciterOpen(false);
    setShareOpen(false);
    setPopover(null);
    setBackTarget(null);
    if (midScrollRef.current) {
      midScrollRef.current.scrollTo({ top: 0 });
    } else {
      window.scrollTo({ top: 0 });
    }
  }, [surahNumber]);

  const reading = useMemo(() => {
    if (!data?.readings.length) return null;
    return (
      data.readings.find((r) => r.id === readingId) ?? data.readings[0]
    );
  }, [data, readingId]);

  const hasStructure = reading !== null;
  const sections: SurahSection[] =
    reading?.sections ??
    (data
      ? [
          {
            label: "Quran",
            pair: null,
            title: "Quran text",
            from: 1,
            to: data.ayahCount,
          },
        ]
      : []);
  const sectionCount = sections.length;
  const depthSectionCount = sections.filter(
    (section) => section.role !== "opening",
  ).length;
  const half = Math.floor(depthSectionCount / 2);
  const maxDepth =
    depthSectionCount % 2 === 1 ? half + 1 : half;

  const rightOpenW =
    isWide && hasStructure && (isExtraWide || sheetPair !== null) ? rightW : 0;
  const midW = isWide ? vw - leftW - rightOpenW : vw;
  const colW = isWide
    ? Math.min(700, Math.max(320, midW - (isExtraWide ? 48 : 96)))
    : Math.min(660, Math.max(300, vw - (isTabletUpright ? 48 : 40)));
  const sideBySideBoth = mode === "both" && colW >= 560;

  const queryClient = useQueryClient();
  const auth = useAuth();
  const { data: bookmarksData } = useSurahBookmarks(
    surahNumber,
    valid && auth.authenticated,
  );
  const [optimisticBookmarks, setOptimisticBookmarks] = useState<
    Record<number, boolean>
  >({});
  const [bookmarkBusyAyah, setBookmarkBusyAyah] = useState<number | null>(null);

  const bookmarkedSet = useMemo(() => {
    const next = new Set<number>();
    for (const b of bookmarksData?.bookmarks ?? []) {
      next.add(b.ayahNumber);
    }
    for (const [k, v] of Object.entries(optimisticBookmarks)) {
      const n = Number(k);
      if (v) next.add(n);
      else next.delete(n);
    }
    return next;
  }, [bookmarksData, optimisticBookmarks]);

  useEffect(() => {
    setOptimisticBookmarks({});
  }, [surahNumber, auth.authenticated]);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2500);
  }, []);

  // Show a clear toast if returning from a cancelled/failed Quran.com sign-in
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const authError = url.searchParams.get("authError");
    if (!authError) return;
    url.searchParams.delete("authError");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    if (authError === "cancelled") {
      showToast("Quran.com sign-in was cancelled");
    } else {
      showToast("Could not complete Quran.com sign-in");
    }
  }, [showToast]);

  const handleToggleBookmark = useCallback(
    async (ayahNum: number) => {
      if (!auth.authenticated) {
        setPopover(null);
        auth.signIn(`/${surahNumber}#ayah-${ayahNum}`);
        return;
      }
      if (bookmarkBusyAyah !== null) return;

      const wasBookmarked = bookmarkedSet.has(ayahNum);
      setOptimisticBookmarks((prev) => ({ ...prev, [ayahNum]: !wasBookmarked }));
      setBookmarkBusyAyah(ayahNum);

      try {
        const result = await toggleAyahBookmarkApi(surahNumber, ayahNum);
        setOptimisticBookmarks((prev) => ({
          ...prev,
          [ayahNum]: result.bookmarked,
        }));
        queryClient.invalidateQueries({
          queryKey: surahBookmarksQueryKey(surahNumber),
        });
        showToast(
          result.bookmarked
            ? `Bookmarked ${surahNumber}:${ayahNum} on Quran.com`
            : `Removed bookmark ${surahNumber}:${ayahNum}`,
        );
      } catch (err) {
        setOptimisticBookmarks((prev) => ({ ...prev, [ayahNum]: wasBookmarked }));
        if ((err as Error)?.name === "SessionExpired") {
          queryClient.setQueryData(AUTH_ME_QUERY_KEY, {
            authenticated: false,
            user: null,
          });
          showToast("Your Quran.com session expired — please sign in again");
        } else {
          showToast(
            (err as Error)?.message || "Could not update bookmark on Quran.com",
          );
        }
      } finally {
        setBookmarkBusyAyah(null);
      }
    },
    [auth, bookmarkBusyAyah, bookmarkedSet, queryClient, showToast, surahNumber],
  );

  // Track active section while scrolling (aligned with scrollToSection's top offset)
  useEffect(() => {
    if (sectionCount === 0) return;

    const clearProgrammaticLock = () => {
      if (programmaticJumpTimerRef.current !== null) {
        window.clearTimeout(programmaticJumpTimerRef.current);
        programmaticJumpTimerRef.current = null;
      }
    };

    if (isWide) {
      const pane = midScrollRef.current;
      if (!pane) return;

      const handlePaneScroll = () => {
        setPopover((prev) => (prev ? null : prev));
        if (programmaticJumpTimerRef.current !== null) return;

        const paneRect = pane.getBoundingClientRect();
        const triggerOffset = 56;
        let active = 0;
        for (let i = 0; i < sectionCount; i++) {
          const el = sectionRefs.current[i];
          if (!el) continue;
          const topInPane = el.getBoundingClientRect().top - paneRect.top;
          if (topInPane <= triggerOffset) {
            active = i;
          }
        }
        if (
          pane.scrollTop > 4 &&
          pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 12
        ) {
          active = sectionCount - 1;
        }
        setCurIndex((prev) => (prev === active ? prev : active));
        if (isExtraWide) setPanelSectionOverride(null);
      };

      pane.addEventListener("scroll", handlePaneScroll, { passive: true });
      pane.addEventListener("wheel", clearProgrammaticLock, { passive: true });
      pane.addEventListener("touchmove", clearProgrammaticLock, {
        passive: true,
      });
      handlePaneScroll();
      return () => {
        pane.removeEventListener("scroll", handlePaneScroll);
        pane.removeEventListener("wheel", clearProgrammaticLock);
        pane.removeEventListener("touchmove", clearProgrammaticLock);
      };
    }

    const handleWindowScroll = () => {
      setPopover((prev) => (prev ? null : prev));
      if (programmaticJumpTimerRef.current !== null) return;

      const triggerY = 148;
      let active = 0;
      for (let i = 0; i < sectionCount; i++) {
        const el = sectionRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= triggerY) {
          active = i;
        }
      }
      const docHeight = document.documentElement.scrollHeight;
      if (
        window.scrollY > 4 &&
        window.scrollY + window.innerHeight >= docHeight - 12
      ) {
        active = sectionCount - 1;
      }
      setCurIndex((prev) => (prev === active ? prev : active));
    };

    window.addEventListener("scroll", handleWindowScroll, { passive: true });
    window.addEventListener("wheel", clearProgrammaticLock, { passive: true });
    window.addEventListener("touchmove", clearProgrammaticLock, {
      passive: true,
    });
    handleWindowScroll();
    return () => {
      window.removeEventListener("scroll", handleWindowScroll);
      window.removeEventListener("wheel", clearProgrammaticLock);
      window.removeEventListener("touchmove", clearProgrammaticLock);
    };
  }, [sectionCount, reading?.id, isWide, isExtraWide]);

  const scrollToSection = useCallback(
    (index: number) => {
      const el = sectionRefs.current[index];
      if (!el) return;
      setCurIndex(index);
      if (isExtraWide) setPanelSectionOverride(null);
      if (programmaticJumpTimerRef.current !== null) {
        window.clearTimeout(programmaticJumpTimerRef.current);
      }
      programmaticJumpTimerRef.current = window.setTimeout(() => {
        programmaticJumpTimerRef.current = null;
      }, 750);

      if (isWide && midScrollRef.current) {
        const pane = midScrollRef.current;
        const paneRect = pane.getBoundingClientRect();
        const elTop =
          el.getBoundingClientRect().top - paneRect.top + pane.scrollTop;
        pane.scrollTo({
          top: Math.max(0, elTop - 16),
          behavior: "smooth",
        });
      } else {
        const headerOffset = 112;
        const top =
          el.getBoundingClientRect().top + window.scrollY - headerOffset;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      }
    },
    [isWide, isExtraWide],
  );

  const jumpToSection = useCallback(
    (toIndex: number, fromIndex: number) => {
      scrollToSection(toIndex);
      setMapOpen(false);
      setPopover(null);
      if (backTimerRef.current) window.clearTimeout(backTimerRef.current);
      if (toIndex !== fromIndex) {
        setBackTarget(fromIndex);
        backTimerRef.current = window.setTimeout(
          () => setBackTarget(null),
          6000,
        );
      } else {
        setBackTarget(null);
      }
    },
    [scrollToSection],
  );

  const switchReading = useCallback(
    (nextId: string) => {
      if (backTimerRef.current) window.clearTimeout(backTimerRef.current);
      if (programmaticJumpTimerRef.current !== null) {
        window.clearTimeout(programmaticJumpTimerRef.current);
        programmaticJumpTimerRef.current = null;
      }
      setReadingId(nextId);
      setCurIndex(0);
      setSheetPair(null);
      setPanelSectionOverride(null);
      setMapOpen(false);
      setPopover(null);
      setBackTarget(null);
      if (isWide && midScrollRef.current) {
        midScrollRef.current.scrollTo({ top: 0 });
      } else {
        window.scrollTo({ top: 0 });
      }
    },
    [isWide],
  );

  const openConnections = useCallback(
    (
      pair: string,
      tab: "text" | "inner" = "text",
      innerStructureKey: string | null = null,
      sectionIndex: number | null = null,
    ) => {
      setPopover(null);
      setSettingsOpen(false);
      setSheetTab(tab);
      if (isExtraWide) {
        setPanelSectionOverride(sectionIndex);
        setSheetPair(null);
      } else {
        setSheetPair(pair);
      }
      setSheetInnerStructureKey(innerStructureKey);
    },
    [isExtraWide],
  );

  const dismissIntro = useCallback(() => {
    setShowIntro(false);
    writeStorage("ho_intro_dismissed", "true");
  }, []);

  // Scroll smoothly so the currently recited āyah stays cleanly visible (never behind the sticky header)
  const scrollToAyah = useCallback(
    (ayahNum: number) => {
      const stackedBoth = mode === "both" && !sideBySideBoth;
      const arEl = stackedBoth
        ? document.getElementById(`ayah-ar-${ayahNum}`)
        : null;
      const trEl = document.getElementById(`ayah-${ayahNum}`);
      const targetEl = arEl ?? trEl;
      if (!targetEl) return;

      if (isWide && midScrollRef.current) {
        const pane = midScrollRef.current;
        const paneRect = pane.getBoundingClientRect();
        const elRect = targetEl.getBoundingClientRect();
        const desiredOffset = stackedBoth
          ? Math.max(28, pane.clientHeight * 0.16)
          : pane.clientHeight * 0.35;
        const targetTop =
          pane.scrollTop + (elRect.top - paneRect.top) - desiredOffset;
        pane.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
      } else {
        const elRect = targetEl.getBoundingClientRect();
        const minTopClearance = 136; // clears sticky header + pinned bar (~108px) with breathing room
        const desiredOffset = stackedBoth
          ? minTopClearance
          : Math.max(minTopClearance, window.innerHeight * 0.35);
        const targetTop = window.scrollY + elRect.top - desiredOffset;
        window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
      }
    },
    [isWide, mode, sideBySideBoth],
  );

  useEffect(() => {
    if (!data) return;
    const activeReading = reading ?? data.readings[0];
    const surahName = getSurahMeta(data.surah)?.name ?? data.name;
    const pageTitle = `Sūrat ${surahName} (${data.surah}) · Heavenly Order`;
    const pageDesc = activeReading
      ? `The ${(activeReading.shape || activeReading.label || "literary").trim().toLowerCase()} structure of Sūrat ${surahName}, section by section.`
      : `Read the Quran text and Sahih International translation of Sūrat ${surahName}.`;
    const pageUrl = `https://heavenlyorder.app/${data.surah}`;
    const imagePath = activeReading
      ? `/api/share/${data.surah}.png?reading=${encodeURIComponent(activeReading.id)}`
      : null;
    const imageUrl = imagePath ? `https://heavenlyorder.app${imagePath}` : null;

    const setMeta = (attr: "name" | "property", key: string, value: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute("content", value);
    };

    document.title = pageTitle;
    setMeta("name", "description", pageDesc);
    setMeta("property", "og:title", pageTitle);
    setMeta("property", "og:description", pageDesc);
    setMeta("property", "og:url", pageUrl);
    setMeta("name", "twitter:title", pageTitle);
    setMeta("name", "twitter:description", pageDesc);
    const dimensionRequest = new AbortController();
    if (imageUrl && imagePath) {
      setMeta("property", "og:image", imageUrl);
      setMeta("property", "og:image:type", "image/png");
      setMeta("property", "og:image:width", "1080");
      setMeta("property", "og:image:height", "1350");
      setMeta("name", "twitter:image:width", "1080");
      setMeta("name", "twitter:image:height", "1350");
      setMeta("name", "twitter:image", imageUrl);

      void fetch(imagePath, {
        method: "HEAD",
        signal: dimensionRequest.signal,
      })
        .then((response) => {
          const height = response.headers.get("X-Share-Image-Height");
          if (!response.ok || !height || dimensionRequest.signal.aborted) return;
          setMeta("property", "og:image:height", height);
          setMeta("name", "twitter:image:height", height);
        })
        .catch(() => {
          // The default 4:5 dimensions remain valid if the metadata request fails.
        });
    } else {
      for (const selector of [
        'meta[property="og:image"]',
        'meta[property="og:image:type"]',
        'meta[property="og:image:width"]',
        'meta[property="og:image:height"]',
        'meta[name="twitter:image"]',
        'meta[name="twitter:image:width"]',
        'meta[name="twitter:image:height"]',
      ]) {
        document.querySelector(selector)?.remove();
      }
    }

    return () => {
      dimensionRequest.abort();
      document.title = "Heavenly Order";
      const defaultDesc =
        "Explore the ring, mirror, and parallel structures of the Quran, sūrah by sūrah.";
      setMeta("name", "description", defaultDesc);
      setMeta("property", "og:title", "Heavenly Order");
      setMeta("property", "og:description", defaultDesc);
      setMeta("name", "twitter:title", "Heavenly Order");
      setMeta("name", "twitter:description", defaultDesc);
    };
  }, [data, reading]);

  useEffect(() => {
    search.setSearchThemeDark(dark);
  }, [dark, search]);

  useEffect(() => {
    if (reading?.id) {
      search.setReadingForSurah(surahNumber, reading.id);
    }
  }, [reading?.id, search, surahNumber]);

  // Consume pending jump-to-āyah triggered from Search (scroll, 5s highlight, 8s Back to search)
  useEffect(() => {
    const pj = search.pendingJump;
    if (!pj || pj.surah !== surahNumber || !data) return;

    if (backTimerRef.current) window.clearTimeout(backTimerRef.current);
    setBackTarget(null);
    setPopover(null);
    setMapOpen(false);
    setSettingsOpen(false);

    const targetAyah = pj.ayah;
    const secIdx = sections.findIndex(
      (s) => targetAyah >= s.from && targetAyah <= s.to,
    );
    if (secIdx >= 0) {
      setCurIndex(secIdx);
    }

    setSearchHighlightAyah(targetAyah);
    if (searchHighlightTimerRef.current) {
      window.clearTimeout(searchHighlightTimerRef.current);
    }
    searchHighlightTimerRef.current = window.setTimeout(() => {
      setSearchHighlightAyah(null);
    }, 5000);

    const scrollTimer = window.setTimeout(() => {
      scrollToAyah(targetAyah);
    }, 50);

    search.clearPendingJump();
    return () => window.clearTimeout(scrollTimer);
  }, [data, scrollToAyah, search, sections, surahNumber]);

  const scrollToCoherence = useCallback(() => {
    const el = coherenceSectionRef.current;
    if (!el) return;
    if (isWide && midScrollRef.current) {
      const container = midScrollRef.current;
      const top =
        el.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop -
        20;
      container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    } else {
      const top = el.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }
  }, [isWide]);

  const jumpToAyahFromCoherence = useCallback(
    (targetAyah: number) => {
      if (backTimerRef.current) window.clearTimeout(backTimerRef.current);
      setBackTarget(null);
      search.dismissBackToSearch();
      setPopover(null);
      setMapOpen(false);
      setSettingsOpen(false);

      const secIdx = sections.findIndex(
        (s) => targetAyah >= s.from && targetAyah <= s.to,
      );
      if (secIdx >= 0) {
        setCurIndex(secIdx);
      }

      setSearchHighlightAyah(targetAyah);
      if (searchHighlightTimerRef.current) {
        window.clearTimeout(searchHighlightTimerRef.current);
      }
      searchHighlightTimerRef.current = window.setTimeout(() => {
        setSearchHighlightAyah(null);
      }, 5000);

      setBackToCoherence(true);
      if (backCoherenceTimerRef.current) {
        window.clearTimeout(backCoherenceTimerRef.current);
      }
      backCoherenceTimerRef.current = window.setTimeout(() => {
        setBackToCoherence(false);
      }, 8000);

      scrollToAyah(targetAyah);
    },
    [scrollToAyah, search, sections],
  );

  useEffect(() => {
    return () => {
      if (searchHighlightTimerRef.current) {
        window.clearTimeout(searchHighlightTimerRef.current);
      }
      if (backCoherenceTimerRef.current) {
        window.clearTimeout(backCoherenceTimerRef.current);
      }
    };
  }, []);

  // Keep page, pinned bar, and left panel synced as playingAyah advances
  useEffect(() => {
    if (!playing || playingAyah === null) return;
    if (lastScrolledAyahRef.current !== playingAyah) {
      lastScrolledAyahRef.current = playingAyah;
      scrollToAyah(playingAyah);
    }
    const secIdx = sections.findIndex(
      (s) => playingAyah >= s.from && playingAyah <= s.to,
    );
    if (secIdx >= 0) {
      setCurIndex((prev) => (prev === secIdx ? prev : secIdx));
    }
  }, [playing, playingAyah, sections, scrollToAyah]);

  // Sync audio element source when audioData changes (e.g. reciter switched)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioData?.audioUrl) return;
    if (audio.src === audioData.audioUrl) return;

    audio.src = audioData.audioUrl;
    audio.load();

    if (shouldAutoResumeRef.current) {
      shouldAutoResumeRef.current = false;
      const targetAyah = resumeAyahRef.current ?? 1;
      const ts = audioData.timestamps.find((t) => t.ayahNumber === targetAyah);
      const startSec = ts ? ts.startMs / 1000 : 0;

      const onCanPlay = () => {
        audio.removeEventListener("canplay", onCanPlay);
        audio.currentTime = startSec;
        setPlayingAyah(targetAyah);
        audio
          .play()
          .then(() => {
            setPlaying(true);
            setBuffering(false);
          })
          .catch(() => {
            setPlaying(false);
            setBuffering(false);
          });
      };
      setBuffering(true);
      audio.addEventListener("canplay", onCanPlay);
      return () => audio.removeEventListener("canplay", onCanPlay);
    }
    return undefined;
  }, [audioData]);

  // Poll audio currentTime smoothly while playing for accurate āyah transitions
  useEffect(() => {
    if (!playing || !audioData?.timestamps.length) return;
    const syncTime = () => {
      const audio = audioRef.current;
      if (!audio) return;
      const ms = audio.currentTime * 1000;
      const timestamps = audioData.timestamps;
      let matched: number | null = null;
      for (let i = 0; i < timestamps.length; i++) {
        const t = timestamps[i];
        if (ms >= t.startMs && ms < t.endMs) {
          matched = t.ayahNumber;
          break;
        }
      }
      if (matched === null && timestamps.length > 0) {
        if (ms < timestamps[0].startMs) {
          matched = timestamps[0].ayahNumber;
        } else if (ms >= timestamps[timestamps.length - 1].startMs) {
          matched = timestamps[timestamps.length - 1].ayahNumber;
        }
      }
      if (matched !== null) {
        setPlayingAyah((prev) => (prev === matched ? prev : matched));
      }
      if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
        setProgressPct(
          Math.min(100, Math.max(0, (audio.currentTime / audio.duration) * 100)),
        );
      } else if (matched !== null && data?.ayahCount) {
        setProgressPct(Math.round((matched / data.ayahCount) * 100));
      }
    };

    syncTime();
    const timer = window.setInterval(syncTime, 120);
    return () => window.clearInterval(timer);
  }, [playing, audioData, data?.ayahCount]);

  const playFromAyah = useCallback(
    (ayahNum: number) => {
      setPopover(null);
      const audio = audioRef.current;
      if (!audio || !audioData?.audioUrl) {
        showToast("Recitation is still loading");
        return;
      }

      const ts = audioData.timestamps.find((t) => t.ayahNumber === ayahNum);
      const seekSec = ts ? ts.startMs / 1000 : 0;

      const seekAndPlay = () => {
        try {
          audio.currentTime = seekSec;
        } catch {
          // ignore if metadata not yet loaded
        }
        setPlayingAyah(ayahNum);
        lastScrolledAyahRef.current = null;
        setBuffering(true);
        audio
          .play()
          .then(() => {
            setPlaying(true);
            setBuffering(false);
          })
          .catch(() => {
            setPlaying(false);
            setBuffering(false);
            showToast("Could not start recitation audio");
          });
      };

      if (audio.src !== audioData.audioUrl) {
        audio.src = audioData.audioUrl;
        audio.load();
      }

      if (audio.readyState >= 1) {
        seekAndPlay();
      } else {
        const onMeta = () => {
          audio.removeEventListener("loadedmetadata", onMeta);
          seekAndPlay();
        };
        setBuffering(true);
        audio.addEventListener("loadedmetadata", onMeta);
      }
    },
    [audioData, showToast],
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audioData?.audioUrl) {
      showToast("Recitation is still loading");
      return;
    }

    if (playing) {
      audio.pause();
      setPlaying(false);
      setBuffering(false);
      return;
    }

    setPopover(null);
    const totalAyahs = data?.ayahCount ?? 42;
    const currentSec =
      sections[Math.min(curIndex, Math.max(0, sections.length - 1))];
    const startAyah =
      playingAyah && playingAyah < totalAyahs
        ? playingAyah
        : (currentSec?.from ?? 1);

    const ts = audioData.timestamps.find((t) => t.ayahNumber === startAyah);
    const seekSec = ts ? ts.startMs / 1000 : 0;

    if (audio.src !== audioData.audioUrl) {
      audio.src = audioData.audioUrl;
      audio.load();
    }

    const startPlayback = () => {
      if (!playingAyah || playingAyah >= totalAyahs) {
        try {
          audio.currentTime = seekSec;
        } catch {
          // ignore if metadata not yet loaded
        }
      }
      setPlayingAyah(startAyah);
      lastScrolledAyahRef.current = null;
      setBuffering(true);
      audio
        .play()
        .then(() => {
          setPlaying(true);
          setBuffering(false);
        })
        .catch(() => {
          setPlaying(false);
          setBuffering(false);
          showToast("Could not start recitation audio");
        });
    };

    if (audio.readyState >= 1) {
      startPlayback();
    } else {
      const onMeta = () => {
        audio.removeEventListener("loadedmetadata", onMeta);
        startPlayback();
      };
      setBuffering(true);
      audio.addEventListener("loadedmetadata", onMeta);
    }
  }, [audioData, curIndex, data?.ayahCount, playing, playingAyah, sections, showToast]);

  const handleSelectReciter = useCallback(
    (nextId: number) => {
      if (nextId === reciterId) return;
      resumeAyahRef.current = playingAyah;
      shouldAutoResumeRef.current = playing;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlaying(false);
      setReciterId(nextId);
    },
    [playing, playingAyah, reciterId],
  );

  const fontSize = FONT_SIZES[fsIndex];
  const themeVars = {
    ...(dark ? HO_THEME.dark : HO_THEME.light),
    "--ho-fs": `${fontSize}px`,
    "--ho-fs2": `${Math.max(15, fontSize - (isWide ? 2 : 1))}px`,
  } as unknown as CSSProperties;

  const status = (error as { status?: number } | null)?.status;

  if (!valid || (isError && status === 404)) {
    return (
      <div
        style={{
          ...themeVars,
          background: "var(--ho-bg)",
          color: "var(--ho-ink)",
        }}
        className="min-h-[100dvh] flex flex-col"
      >
        <header
          className="px-5 py-3 flex items-center gap-3"
          style={{
            background: "var(--ho-card)",
            borderBottom: "1px solid var(--ho-line)",
          }}
        >
          <Link
            href="/"
            className="font-serif text-[18px] font-medium no-underline"
            style={{ color: "var(--ho-ink)" }}
          >
            Heavenly Order
          </Link>
          <SurahPicker className="min-w-0 flex-1" />
        </header>
        <main className="mx-auto w-full max-w-[660px] flex-1 px-5 py-16">
          <h1 className="font-serif text-[30px] font-medium">
            This sūrah is not available yet.
          </h1>
          <p
            className="mt-3 font-sans text-[15px] leading-relaxed"
            style={{ color: "var(--ho-muted)" }}
          >
            Structures are added one sūrah at a time.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[44px] items-center rounded-[22px] px-5 font-sans text-[14px] font-semibold no-underline"
            style={{ background: "var(--ho-ink)", color: "var(--ho-card)" }}
          >
            See available sūrahs
          </Link>
        </main>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div
        style={{
          ...themeVars,
          background: "var(--ho-bg)",
          color: "var(--ho-ink)",
        }}
        className="min-h-[100dvh]"
      >
        <header
          className="px-5 py-3 flex items-center gap-3"
          style={{
            background: "var(--ho-card)",
            borderBottom: "1px solid var(--ho-line)",
          }}
        >
          <Link
            href="/"
            className="font-serif text-[18px] font-medium no-underline"
            style={{ color: "var(--ho-ink)" }}
          >
            Heavenly Order
          </Link>
          <SurahPicker currentSurah={surahNumber} className="min-w-0 flex-1" />
        </header>
        <div className="mx-auto max-w-[660px] px-5 pt-8 space-y-5">
          <div className="skel h-4 w-36" />
          <div className="skel h-10 w-56" />
          <div className="skel h-44 w-full rounded-[14px]" />
          <div className="skel h-11 w-full rounded-[22px]" />
          <div className="skel h-40 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div
        style={{
          ...themeVars,
          background: "var(--ho-bg)",
          color: "var(--ho-ink)",
        }}
        className="min-h-[100dvh] flex flex-col"
      >
        <header
          className="px-5 py-3 flex items-center gap-3"
          style={{
            background: "var(--ho-card)",
            borderBottom: "1px solid var(--ho-line)",
          }}
        >
          <Link
            href="/"
            className="font-serif text-[18px] font-medium no-underline"
            style={{ color: "var(--ho-ink)" }}
          >
            Heavenly Order
          </Link>
          <SurahPicker currentSurah={surahNumber} className="min-w-0 flex-1" />
        </header>
        <main className="mx-auto w-full max-w-[660px] flex-1 px-5 py-14">
          <div
            className="rounded-[14px] p-6"
            style={{
              background: "var(--ho-card)",
              border: "1px solid var(--ho-line)",
            }}
          >
            <h1 className="font-serif text-[24px] font-medium">
              The sūrah could not be loaded.
            </h1>
            <p
              className="mt-2 font-sans text-[14px]"
              style={{ color: "var(--ho-muted)" }}
            >
              Quran text is fetched live from Quran Foundation. Check your
              connection and try again.
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              data-testid="button-retry"
              className="mt-5 min-h-[44px] rounded-[22px] border-0 px-5 font-sans text-[14px] font-semibold cursor-pointer"
              style={{ background: "var(--ho-ink)", color: "var(--ho-card)" }}
            >
              Try again
            </button>
          </div>
        </main>
      </div>
    );
  }

  const currentSection =
    sections[Math.min(curIndex, Math.max(0, sectionCount - 1))] ?? null;
  const backSection =
    backTarget !== null && backTarget < sectionCount
      ? sections[backTarget]
      : null;

  const getDepth = (index: number) => {
    const depthIndex = sections
      .slice(0, index)
      .filter((section) => section.role !== "opening").length;
    const level = Math.min(
      depthIndex,
      depthSectionCount - 1 - depthIndex,
    ) + 1;
    let label: string;
    if (
      depthSectionCount % 2 === 1
        ? depthIndex === half
        : depthIndex === half - 1 || depthIndex === half
    ) {
      label = "The turn";
    } else {
      label = depthIndex < half ? "Going in" : "Coming out";
    }
    return { level, label };
  };

  const isParallel = isParallelReading(reading);
  const foldShapeRows = reading ? buildShapeRows(reading) : [];

  const getTwinIndex = (index: number): number | null => {
    return findTwinIndex(sections, index);
  };

  const panelSectionIndex = Math.min(
    Math.max(0, panelSectionOverride ?? curIndex),
    Math.max(0, sections.length - 1),
  );
  const panelSection = sections[panelSectionIndex] ?? null;
  const panelTwinIndex = panelSection ? getTwinIndex(panelSectionIndex) : null;
  const panelTwinSection =
    panelTwinIndex !== null ? sections[panelTwinIndex] : null;
  const panelPairKey = panelSection
    ? (sectionConnectionKey(panelSection) ?? panelSection.label)
    : null;

  const renderFoldCell = (sec: SurahSection, key = sec.label) => {
    const { color, tint } = pairColor(sec.pair, dark);
    return (
      <span
        key={key}
        className="flex-1 min-w-0 flex items-center gap-[7px] text-left px-[9px] py-[7px] rounded-[8px] font-serif text-[14px] font-medium leading-[1.25]"
        style={{ background: tint, color: "var(--ho-ink)" }}
      >
        <span
          className="flex-none font-sans text-[11px] font-semibold rounded-[4px] px-[6px] py-[2px]"
          style={{ background: color, color: "var(--ho-on-accent)" }}
        >
          {sec.label}
        </span>
        <span className="min-w-0 whitespace-nowrap overflow-hidden text-ellipsis">
          {sec.title}
        </span>
      </span>
    );
  };

  const handleAyahTap = (
    e: React.MouseEvent<HTMLButtonElement>,
    ayahNum: number,
    pair: string,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSettingsOpen(false);
    setPopover({
      number: ayahNum,
      pair,
      x: rect.left + rect.width / 2,
      y: rect.top,
      h: rect.height,
    });
  };

  const handleShareAyah = async (ayahNum: number) => {
    const url = `${window.location.origin}/${data.surah}#ayah-${ayahNum}`;
    setPopover(null);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      showToast(`Link to ${data.surah}:${ayahNum} copied`);
    } catch {
      showToast(`Link to ${data.surah}:${ayahNum} ready`);
    }
  };

  // Compute popover position safely within viewport
  let popoverStyle: CSSProperties | undefined;
  if (popover) {
    const width = 240;
    const height = 278;
    const vh = typeof window !== "undefined" ? window.innerHeight : 844;
    const left = Math.max(12, Math.min(vw - width - 12, popover.x - width / 2));
    let top = popover.y + popover.h + 6;
    if (top + height > vh - 96) {
      top = Math.max(64, popover.y - height - 6);
    }
    popoverStyle = {
      position: "fixed",
      zIndex: 50,
      left,
      top,
      width,
      background: "var(--ho-card)",
      border: "1px solid var(--ho-line)",
      borderRadius: 14,
      boxShadow: "0 10px 30px rgba(20, 18, 15, 0.25)",
      overflow: "hidden",
    };
  }

  const renderArabicMarker = (
    v: AyahText,
    pair: string,
    color: string,
    tint: string,
  ) => {
    if (!v.arabicEndMarker) return null;
    const activePop = popover?.number === v.number;
    const isBookmarked = bookmarkedSet.has(v.number);
    const highlighted = activePop || isBookmarked;
    return (
      <>
        {" "}
        <button
          type="button"
          dir="ltr"
          aria-label={`Āyah ${v.number}${isBookmarked ? ", bookmarked" : ""}. Options`}
          onClick={(e) => handleAyahTap(e, v.number, pair)}
          data-testid={`ayah-ar-marker-${v.number}`}
          className="inline border-0 px-0 py-[2px] m-0 bg-transparent cursor-pointer font-arabic rounded-[6px]"
          style={{
            fontSize: "0.85em",
            lineHeight: 1,
            color: highlighted ? color : "var(--ho-muted)",
            background: highlighted ? tint : "transparent",
            boxShadow: activePop ? `inset 0 0 0 1px ${color}` : undefined,
          }}
        >
          ﴾{v.arabicEndMarker}﴿
        </button>
      </>
    );
  };

  const renderEnglishMarker = (
    v: AyahText,
    pair: string,
    color: string,
    tint: string,
  ) => {
    const activePop = popover?.number === v.number;
    const isBookmarked = bookmarkedSet.has(v.number);
    const highlighted = activePop || isBookmarked;
    return (
      <button
        type="button"
        aria-label={`Āyah ${v.number}${isBookmarked ? ", bookmarked" : ""}. Options`}
        onClick={(e) => handleAyahTap(e, v.number, pair)}
        data-testid={`ayah-marker-${v.number}`}
        className="inline border-0 px-0 py-[4px] m-0 cursor-pointer font-arabic text-[17px] leading-none rounded-[6px]"
        style={{
          color: highlighted ? color : "var(--ho-muted)",
          background: highlighted ? tint : "transparent",
          boxShadow: activePop ? `inset 0 0 0 1px ${color}` : undefined,
        }}
      >
        ﴾{v.number}﴿
      </button>
    );
  };

  const prefaceAyah = data.preface
    ? data.ayahs.find((a) => a.number === data.preface?.ayah) ?? null
    : null;
  const prefacePlaying =
    prefaceAyah !== null &&
    (playingAyah === prefaceAyah.number ||
      searchHighlightAyah === prefaceAyah.number);
  const prefaceNeutral = pairColor("A", dark);

  // Shared sections + footer content used in both narrow and wide layouts
  const sectionsAndFooter = (
    <>
      <div
        className={isWide ? "flex flex-col" : "flex flex-col gap-[18px]"}
        key={reading?.id}
      >
        {data.preface && prefaceAyah && (
          <div
            id={`ayah-${prefaceAyah.number}`}
            data-testid="surah-preface"
            className={isWide ? "pt-2 pb-6 mb-2" : "pt-1 pb-4"}
            style={{ borderBottom: "1px solid var(--ho-line)" }}
          >
            {sideBySideBoth ? (
              <div
                className="grid grid-cols-2 items-start py-2 rounded-[6px] transition-colors"
                style={{
                  gap: isWide ? 28 : 24,
                  background: prefacePlaying
                    ? prefaceNeutral.tint
                    : "transparent",
                  paddingLeft: prefacePlaying ? 8 : 0,
                  paddingRight: prefacePlaying ? 8 : 0,
                }}
              >
                <p
                  className="m-0 font-serif leading-[1.6]"
                  style={{
                    fontSize: "var(--ho-fs)",
                    color: "var(--ho-text)",
                  }}
                >
                  {renderTextWithQuranicSymbols(prefaceAyah.translation.trim())}{" "}
                  {renderEnglishMarker(
                    prefaceAyah,
                    "A",
                    prefaceNeutral.color,
                    prefaceNeutral.tint,
                  )}
                </p>
                <div
                  lang="ar"
                  dir="rtl"
                  className="font-arabic text-right"
                  style={{
                    fontSize: `calc(var(--ho-fs) * 1.4)`,
                    lineHeight: 1.95,
                    color: "var(--ho-ink)",
                  }}
                >
                  {prefaceAyah.arabic}
                  {renderArabicMarker(
                    prefaceAyah,
                    "A",
                    prefaceNeutral.color,
                    prefaceNeutral.tint,
                  )}
                </div>
              </div>
            ) : (
              <div
                className="rounded-[6px] transition-colors"
                style={
                  prefacePlaying
                    ? {
                        background: prefaceNeutral.tint,
                        padding: "6px 8px",
                      }
                    : undefined
                }
              >
                <div
                  lang="ar"
                  dir="rtl"
                  className="font-arabic text-right"
                  style={{
                    fontSize: `calc(var(--ho-fs) * 1.45)`,
                    lineHeight: 2.0,
                    color: "var(--ho-ink)",
                  }}
                >
                  {prefaceAyah.arabic}
                  {renderArabicMarker(
                    prefaceAyah,
                    "A",
                    prefaceNeutral.color,
                    prefaceNeutral.tint,
                  )}
                </div>
                <p
                  className="m-0 mt-2 font-serif leading-[1.65]"
                  style={{
                    fontSize: "var(--ho-fs)",
                    color: "var(--ho-text)",
                  }}
                >
                  {renderTextWithQuranicSymbols(prefaceAyah.translation.trim())}{" "}
                  {renderEnglishMarker(
                    prefaceAyah,
                    "A",
                    prefaceNeutral.color,
                    prefaceNeutral.tint,
                  )}
                </p>
              </div>
            )}
            {data.preface.note && (
              <p
                className="m-0 mt-2.5 font-sans text-[12px] leading-[1.5]"
                style={{ color: "var(--ho-muted)" }}
              >
                {renderInlineItalics(data.preface.note)}
              </p>
            )}
          </div>
        )}

        {sections.map((sec, idx) => {
          const { color, tint } = pairColor(sec.pair, dark);
          const depth = getDepth(idx);
          const twinIdx = getTwinIndex(idx);
          const twinSec = twinIdx !== null ? sections[twinIdx] : null;
          const verses: AyahText[] = data.ayahs.filter(
            (a) => a.number >= sec.from && a.number <= sec.to,
          );
          const hasInner = Boolean(
            sec.innerStructure &&
              reading?.innerStructures?.[sec.innerStructure],
          );

          const showStackedAr =
            mode === "arabic" || (mode === "both" && !sideBySideBoth);
          const showStackedTr =
            mode === "translation" || (mode === "both" && !sideBySideBoth);

          return (
            <article
              key={`${sec.label}-${sec.from}`}
              ref={(el) => {
                sectionRefs.current[idx] = el;
              }}
              id={`sec-${idx}`}
              data-testid={`section-${sec.label}`}
              className={isWide ? "pt-3 pb-[26px]" : "pt-2 pb-[14px]"}
              style={
                isWide
                  ? { borderBottom: "1px solid var(--ho-line)" }
                  : undefined
              }
            >
              {!hasStructure && idx === 0 && (
                <div
                  data-testid="research-progress-note"
                  className="mb-5 rounded-[10px] px-3.5 py-3"
                  style={{
                    border: "1px solid var(--ho-line)",
                    background: "var(--ho-card)",
                  }}
                >
                  <p
                    className="m-0 font-sans text-[14px] leading-[1.5]"
                    style={{ color: "var(--ho-text)" }}
                  >
                    Research in progress. Submit your own structure proposals{" "}
                    <a
                      href={`mailto:heavenlyorder.blog@gmail.com?subject=${encodeURIComponent(
                        `Structure proposal: Sūrah ${data.surah}, ${getSurahMeta(data.surah)?.name ?? data.name}`,
                      )}`}
                      style={{ color: "var(--ho-link)" }}
                    >
                      here
                    </a>
                    .
                  </p>
                  <p
                    className="m-0 mt-1.5 font-sans text-[12px]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    heavenlyorder.blog@gmail.com
                  </p>
                </div>
              )}

              {/* Depth line (hidden for parallel readings) */}
              {hasStructure && !isParallel && sec.role !== "opening" && (
                <div
                  className={
                    isWide
                      ? "flex items-center gap-2 my-3"
                      : "flex items-center gap-2 mb-[10px]"
                  }
                >
                  <span
                    className="flex-none h-[3px] w-[28px] rounded-[2px]"
                    style={{ background: color }}
                  />
                  <span
                    className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    {depth.label}
                  </span>
                  <span aria-hidden="true" className="flex gap-[3px]">
                    {Array.from({ length: maxDepth }).map((_, q) => {
                      const filled = q + 1 <= depth.level;
                      return (
                        <span
                          key={q}
                          className="w-[6px] h-[6px] rounded-[2px]"
                          style={
                            filled
                              ? { background: color }
                              : {
                                  boxShadow: "inset 0 0 0 1px var(--ho-line2)",
                                }
                          }
                        />
                      );
                    })}
                  </span>
                </div>
              )}

              {/* Solid colour letter chip, title, āyah range, Inner structure tag */}
              {hasStructure && (
              <div
                className={
                  isWide
                    ? "flex items-start gap-3"
                    : "flex items-start gap-[10px]"
                }
              >
                <span
                  data-testid={`chip-pair-${sec.label}`}
                  className={
                    isWide
                      ? "flex-none font-sans text-[14px] font-semibold rounded-[5px] px-[9px] py-[3px] mt-1"
                      : "flex-none font-sans text-[13px] font-semibold rounded-[5px] px-2 py-[3px] mt-[2px]"
                  }
                  style={{
                    background: color,
                    color: "var(--ho-on-accent)",
                  }}
                >
                  {sec.label}
                </span>
                <div className="min-w-0">
                  <h3
                    className={
                      isWide
                        ? "m-0 font-serif text-[24px] font-medium leading-[1.2]"
                        : isTabletUpright
                          ? "m-0 font-serif text-[22px] font-medium leading-[1.25]"
                          : "m-0 font-serif text-[19px] font-medium leading-[1.25]"
                    }
                  >
                    {sec.title}
                  </h3>
                  <div
                    className={
                      isWide
                        ? "flex items-center flex-wrap gap-x-2.5 gap-y-1 mt-1"
                        : "flex items-center flex-wrap gap-x-2 gap-y-1 mt-[2px]"
                    }
                  >
                    <span
                      className={
                        isWide
                          ? "font-sans text-[13px] font-medium"
                          : "font-sans text-[12px] font-medium"
                      }
                      style={{ color: "var(--ho-muted)" }}
                    >
                      {formatSectionAyahRange(sections, idx)}
                    </span>
                    {hasInner && (
                      <button
                        type="button"
                        onClick={() =>
                          openConnections(
                            sectionConnectionKey(sec) ?? sec.label,
                            "inner",
                            sec.innerStructure ?? null,
                            idx,
                          )
                        }
                        data-testid={`button-inner-tag-${sec.label}`}
                        className="min-h-[28px] pl-[7px] pr-[9px] inline-flex items-center gap-[5px] rounded-[14px] border-0 cursor-pointer font-sans text-[11px] font-semibold"
                        style={{ color, background: tint }}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="9.2" />
                          <circle cx="12" cy="12" r="4.4" />
                        </svg>
                        Inner structure
                      </button>
                    )}
                  </div>
                </div>
              </div>
              )}

              {/* Side-by-side "Both" mode when text column >= 560px */}
              {sideBySideBoth && (
                <div
                  className="mt-4 flex flex-col"
                  data-testid={`both-grid-${sec.label}`}
                >
                  {verses.map((v) => {
                    const sliced = sliceAyahForPart(sections, sec, v, [], {
                      fullAyahFallback: !isDefaultTranslation,
                    });
                    const isFirstPartOfAyah =
                      sections.findIndex(
                        (s) => v.number >= s.from && v.number <= s.to,
                      ) === idx;
                    const isPlayingVerse =
                      playingAyah === v.number ||
                      searchHighlightAyah === v.number;
                    return (
                      <div
                        key={`${sec.label}-${v.verseKey}`}
                        id={isFirstPartOfAyah ? `ayah-${v.number}` : undefined}
                        data-testid={
                          isFirstPartOfAyah ? `ayah-${v.number}` : undefined
                        }
                        className="grid grid-cols-2 items-start py-[10px] rounded-[6px] transition-colors"
                        style={{
                          gap: isWide ? 28 : 24,
                          borderTop: "1px solid var(--ho-line)",
                          background: isPlayingVerse ? tint : "transparent",
                          paddingLeft: isPlayingVerse ? 8 : 0,
                          paddingRight: isPlayingVerse ? 8 : 0,
                        }}
                      >
                        <p
                          className="m-0 font-serif leading-[1.6]"
                          style={{
                            fontSize: "var(--ho-fs)",
                            color: "var(--ho-text)",
                          }}
                        >
                          {renderTextWithQuranicSymbols(
                            sliced.translation.trim(),
                          )}
                          {sliced.isFallbackPart && (
                            <span
                              className="font-sans text-[12px] ml-1"
                              style={{ color: "var(--ho-muted)" }}
                            >
                              English split unavailable
                            </span>
                          )}
                          {sliced.showEndMarker && (
                            <>
                              {" "}
                              {renderEnglishMarker(
                                v,
                                sec.pair ?? "Opening",
                                color,
                                tint,
                              )}
                            </>
                          )}
                        </p>
                        <div
                          lang="ar"
                          dir="rtl"
                          className="font-arabic text-right"
                          style={{
                            fontSize: `calc(var(--ho-fs) * 1.4)`,
                            lineHeight: 1.95,
                            color: "var(--ho-ink)",
                          }}
                        >
                          {sliced.arabic}
                          {sliced.showEndMarker &&
                            renderArabicMarker(
                              v,
                              sec.pair ?? "Opening",
                              color,
                              tint,
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Stacked Arabic text (Arabic-only mode, or narrow "Both" mode) */}
              {showStackedAr && (
                <div
                  lang="ar"
                  dir="rtl"
                  className={
                    isWide
                      ? "mt-4 mb-[2px] font-arabic text-right"
                      : "mt-3 mb-[2px] font-arabic text-right"
                  }
                  style={{
                    fontSize: `calc(var(--ho-fs) * 1.45)`,
                    lineHeight: 2.0,
                    color: "var(--ho-ink)",
                  }}
                >
                  {verses.map((v, vIdx) => {
                    const sliced = sliceAyahForPart(sections, sec, v, [], {
                      fullAyahFallback: !isDefaultTranslation,
                    });
                    const isFirstPartOfAyah =
                      sections.findIndex(
                        (s) => v.number >= s.from && v.number <= s.to,
                      ) === idx;
                    const isPlayingVerse =
                      playingAyah === v.number ||
                      searchHighlightAyah === v.number;
                    return (
                      <span
                        key={`${sec.label}-${v.verseKey}`}
                        id={
                          isFirstPartOfAyah
                            ? mode === "arabic"
                              ? `ayah-${v.number}`
                              : `ayah-ar-${v.number}`
                            : undefined
                        }
                        className="transition-colors"
                        style={
                          isPlayingVerse
                            ? {
                                background: tint,
                                boxShadow: `0 0 0 3px ${tint}`,
                                borderRadius: 3,
                                WebkitBoxDecorationBreak: "clone",
                                boxDecorationBreak: "clone",
                              }
                            : undefined
                        }
                      >
                        {sliced.arabic}
                        {sliced.showEndMarker &&
                          renderArabicMarker(
                            v,
                            sec.pair ?? "Opening",
                            color,
                            tint,
                          )}
                        {mode === "arabic" && sliced.isFallbackPart && (
                          <span
                            lang="en"
                            dir="ltr"
                            className="font-sans text-[10px] align-middle mx-1"
                            style={{
                              color: "var(--ho-muted)",
                              unicodeBidi: "isolate",
                            }}
                          >
                            English split unavailable
                          </span>
                        )}
                        {vIdx < verses.length - 1 ? " " : ""}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Stacked English translation (Translation-only mode, or narrow "Both" mode) */}
              {showStackedTr && (
                <p
                  className={
                    isWide
                      ? "m-0 mt-[14px] font-serif leading-[1.65]"
                      : "m-0 mt-[10px] font-serif leading-[1.65]"
                  }
                  style={{
                    fontSize: "var(--ho-fs)",
                    color: "var(--ho-text)",
                  }}
                >
                  {verses.map((v, vIdx) => {
                    const sliced = sliceAyahForPart(sections, sec, v, [], {
                      fullAyahFallback: !isDefaultTranslation,
                    });
                    const isFirstPartOfAyah =
                      !sec.words ||
                      sections.findIndex(
                        (s) => s.from === v.number && s.to === v.number,
                      ) === idx;
                    const isPlayingVerse =
                      playingAyah === v.number ||
                      searchHighlightAyah === v.number;
                    return (
                      <span
                        key={`${sec.label}-${v.verseKey}`}
                        id={isFirstPartOfAyah ? `ayah-${v.number}` : undefined}
                        data-testid={
                          isFirstPartOfAyah ? `ayah-${v.number}` : undefined
                        }
                        className="transition-colors"
                        style={
                          isPlayingVerse
                            ? {
                                background: tint,
                                boxShadow: `0 0 0 3px ${tint}`,
                                borderRadius: 3,
                                WebkitBoxDecorationBreak: "clone",
                                boxDecorationBreak: "clone",
                              }
                            : undefined
                        }
                      >
                        {sliced.isFallbackPart && mode === "translation" ? (
                          <span
                            lang="ar"
                            dir="rtl"
                            className="font-arabic"
                            style={{
                              fontSize: `calc(var(--ho-fs) * 1.45)`,
                              unicodeBidi: "isolate",
                            }}
                          >
                            {sliced.arabic}
                          </span>
                        ) : (
                          renderTextWithQuranicSymbols(
                            sliced.translation.trim(),
                          )
                        )}
                        {sliced.isFallbackPart && (
                          <span
                            className="font-sans text-[12px] ml-1"
                            style={{ color: "var(--ho-muted)" }}
                          >
                            English split unavailable
                          </span>
                        )}
                        {sliced.showEndMarker && (
                          <>
                            {" "}
                            {renderEnglishMarker(
                              v,
                              sec.pair ?? "Opening",
                              color,
                              tint,
                            )}
                          </>
                        )}
                        {vIdx < verses.length - 1 ? " " : ""}
                      </span>
                    );
                  })}
                </p>
              )}

              {/* Twin and Connections buttons */}
              {hasStructure && (
              <div
                className={
                  isWide
                    ? "flex gap-2 flex-wrap mt-4"
                    : "flex gap-2 flex-wrap mt-3"
                }
              >
                {twinSec && twinIdx !== null && (
                  <button
                    type="button"
                    onClick={() => jumpToSection(twinIdx, idx)}
                    data-testid={`button-twin-${sec.label}`}
                    className={
                      isWide
                        ? "min-h-[38px] px-[14px] rounded-[19px] cursor-pointer font-sans text-[13px] font-semibold"
                        : "min-h-[36px] px-3 rounded-[18px] cursor-pointer font-sans text-[12px] font-semibold"
                    }
                    style={{
                      border: `1px solid ${color}`,
                      color,
                      background: "var(--ho-card)",
                    }}
                  >
                    Twin: {twinSec.label}
                    {twinIdx > idx ? " ↓" : " ↑"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openConnections(
                      sectionConnectionKey(sec) ?? sec.label,
                      "text",
                      null,
                      idx,
                    )
                  }
                  data-testid={`button-connections-${sec.label}`}
                  className={
                    isWide
                      ? "min-h-[38px] px-[14px] rounded-[19px] cursor-pointer font-sans text-[13px] font-semibold"
                      : "min-h-[36px] px-3 rounded-[18px] cursor-pointer font-sans text-[12px] font-semibold"
                  }
                  style={{
                    border: `1px solid ${color}`,
                    color,
                    background: "var(--ho-card)",
                  }}
                >
                  Connections
                </button>
              </div>
              )}
            </article>
          );
        })}

        {/* Optional coherence section (e.g. Integrative coherence) */}
        {data.coherence && data.coherence.items.length > 0 && (
          <section
            ref={coherenceSectionRef}
            id="coherence-section"
            data-testid="surah-coherence"
            className={isWide ? "pt-6 pb-4" : "pt-4 pb-2"}
            style={{ borderTop: "1px solid var(--ho-line)" }}
          >
            <h2
              className={
                isWide
                  ? "m-0 font-serif text-[24px] font-medium leading-[1.2]"
                  : "m-0 font-serif text-[21px] font-medium leading-[1.25]"
              }
              style={{ color: "var(--ho-ink)" }}
            >
              {data.coherence.title}
            </h2>
            {data.coherence.credit && (
              <p
                className="m-0 mt-1 font-sans text-[13px]"
                style={{ color: "var(--ho-muted)" }}
              >
                Observed by {normalizeCredit(data.coherence.credit)}
              </p>
            )}
            {data.coherence.intro && (
              <p
                className="m-0 mt-3 font-serif leading-[1.6]"
                style={{
                  fontSize: "var(--ho-fs2)",
                  color: "var(--ho-text)",
                }}
              >
                {renderInlineItalics(data.coherence.intro)}
              </p>
            )}

            <div className="mt-4 flex flex-col gap-3">
              {data.coherence.items.map((item, itemIdx) => (
                <div
                  key={itemIdx}
                  data-testid={`coherence-item-${itemIdx}`}
                  className="rounded-[12px] px-4 py-3.5 flex flex-col gap-2.5"
                  style={{
                    background: "var(--ho-card)",
                    border: "1px solid var(--ho-line)",
                  }}
                >
                  <p
                    className="m-0 font-serif leading-[1.6]"
                    style={{
                      fontSize: "var(--ho-fs2)",
                      color: "var(--ho-text)",
                    }}
                  >
                    {renderInlineItalics(item.text)}
                  </p>
                  {item.ayat.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.ayat.map((ayahNum) => (
                        <button
                          key={ayahNum}
                          type="button"
                          onClick={() => jumpToAyahFromCoherence(ayahNum)}
                          data-testid={`button-coherence-ayah-${itemIdx}-${ayahNum}`}
                          className="min-h-[32px] px-2.5 rounded-[16px] cursor-pointer font-sans text-[12px] font-semibold"
                          style={{
                            border: "1px solid var(--ho-line2)",
                            background: "var(--ho-bg)",
                            color: "var(--ho-ink)",
                          }}
                        >
                          {data.surah}:{ayahNum}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Previous and next sūrah links */}
      <nav
        aria-label="Other sūrahs"
        className={isWide ? "flex gap-3 mt-7" : "flex gap-[10px]"}
      >
        {data.neighbors.previous ? (
          <Link
            href={`/${data.neighbors.previous.surah}`}
            data-testid="link-previous"
            className={
              isWide
                ? "flex-1 min-w-0 px-[14px] py-3 rounded-[12px] no-underline flex flex-col gap-[2px]"
                : "flex-1 min-w-0 px-3 py-[10px] rounded-[12px] no-underline flex flex-col gap-[2px]"
            }
            style={{
              border: "1px solid var(--ho-line)",
              background: "var(--ho-card)",
              color: "var(--ho-ink)",
            }}
          >
            <span
              className={
                isWide
                  ? "font-sans text-[12px] font-medium"
                  : "font-sans text-[11px] font-medium"
              }
              style={{ color: "var(--ho-muted)" }}
            >
              ← Previous · {data.neighbors.previous.surah}
            </span>
            <span
              className={
                isWide
                  ? "font-serif text-[19px] font-medium"
                  : "font-serif text-[17px] font-medium"
              }
            >
              {getSurahMeta(data.neighbors.previous.surah)?.name ??
                data.neighbors.previous.name}
            </span>
          </Link>
        ) : (
          <div className="flex-1" />
        )}

        {data.neighbors.next ? (
          <Link
            href={`/${data.neighbors.next.surah}`}
            data-testid="link-next"
            className={
              isWide
                ? "flex-1 min-w-0 px-[14px] py-3 rounded-[12px] no-underline flex flex-col gap-[2px] text-right"
                : "flex-1 min-w-0 px-3 py-[10px] rounded-[12px] no-underline flex flex-col gap-[2px] text-right"
            }
            style={{
              border: "1px solid var(--ho-line)",
              background: "var(--ho-card)",
              color: "var(--ho-ink)",
            }}
          >
            <span
              className={
                isWide
                  ? "font-sans text-[12px] font-medium"
                  : "font-sans text-[11px] font-medium"
              }
              style={{ color: "var(--ho-muted)" }}
            >
              Next · {data.neighbors.next.surah} →
            </span>
            <span
              className={
                isWide
                  ? "font-serif text-[19px] font-medium"
                  : "font-serif text-[17px] font-medium"
              }
            >
              {getSurahMeta(data.neighbors.next.surah)?.name ??
                data.neighbors.next.name}
            </span>
          </Link>
        ) : (
          <div className="flex-1" />
        )}
      </nav>

      {/* Footer attribution */}
      <footer
        className={
          isWide
            ? "m-0 mt-[18px] font-sans text-[12px] leading-[1.5]"
            : "m-0 mb-4 font-sans text-[12px] leading-[1.5]"
        }
        style={{ color: "var(--ho-muted)" }}
      >
        Quran data provided by{" "}
        <a
          href={data.attribution.providerUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "var(--ho-link)" }}
        >
          {data.attribution.provider}
        </a>
        . Translation: {data.attribution.translationName}. Recitation:{" "}
        {(audioData?.reciter ?? DEFAULT_RECITER).name}.
        {normalizeCredit(reading?.credit)
          ? ` Structure: ${normalizeCredit(reading?.credit)}`
          : ""}
      </footer>
    </>
  );

  const activeReciter = audioData?.reciter ?? DEFAULT_RECITER;
  const availableReciters = audioData?.reciters ?? [DEFAULT_RECITER];
  const playingSection =
    playingAyah !== null
      ? sections.find((s) => playingAyah >= s.from && playingAyah <= s.to) ??
        null
      : null;

  // Floating position helper for Back button & Toast (sits cleanly above the Player bar)
  const floatingCenterStyle: CSSProperties = isWide
    ? {
        position: "fixed",
        left: leftW + 24,
        right: rightOpenW + 24,
        margin: "0 auto",
        width: "max-content",
        bottom: 92,
        transition: "left 0.25s ease, right 0.25s ease",
      }
    : {
        position: "fixed",
        left: "50%",
        transform: "translateX(-50%)",
        bottom: isTabletUpright ? 96 : 88,
      };

  const playerBarStyle: CSSProperties = isWide
    ? {
        position: "fixed",
        left: leftW + 24,
        right: rightOpenW + 24,
        bottom: 20,
        maxWidth: 560,
        margin: "0 auto",
        zIndex: 30,
        background: "var(--ho-player)",
        color: "var(--ho-player-ink)",
        borderRadius: 16,
        padding: "8px 12px 8px 8px",
        display: "flex",
        alignItems: "center",
        gap: 12,
        overflow: "hidden",
        boxShadow: "0 8px 24px rgba(20, 18, 15, 0.2)",
        transition: "left 0.25s ease, right 0.25s ease",
      }
    : isTabletUpright
      ? {
          position: "fixed",
          left: 24,
          right: 24,
          bottom: 20,
          maxWidth: 560,
          margin: "0 auto",
          zIndex: 30,
          background: "var(--ho-player)",
          color: "var(--ho-player-ink)",
          borderRadius: 16,
          padding: "8px 12px 8px 8px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          overflow: "hidden",
          boxShadow: "0 8px 24px rgba(20, 18, 15, 0.2)",
        }
      : {
          position: "fixed",
          left: 12,
          right: 12,
          bottom: 14,
          zIndex: 30,
          background: "var(--ho-player)",
          color: "var(--ho-player-ink)",
          borderRadius: 16,
          padding: "8px 10px 8px 8px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          overflow: "hidden",
          boxShadow: "0 8px 24px rgba(20, 18, 15, 0.2)",
        };

  return (
    <div
      style={{
        ...themeVars,
        background: "var(--ho-bg)",
        color: "var(--ho-ink)",
      }}
      className="min-h-[100dvh] font-serif transition-colors"
    >
      {isWide ? (
        /* ========== TABLET SIDEWAYS & DESKTOP (1024px+) ========== */
        <>
          <header
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              height: 60,
              zIndex: 40,
              background: "var(--ho-card)",
              borderBottom: "1px solid var(--ho-line)",
            }}
            className="grid grid-cols-[1fr_auto_1fr] items-center pl-7 pr-3"
          >
            <div className="flex min-w-0 items-center justify-self-start">
              <Link
                href="/"
                data-testid="link-home"
                className="no-underline font-serif text-[20px] font-medium flex items-center gap-2.5 whitespace-nowrap"
                style={{ color: "var(--ho-ink)" }}
              >
                <img
                  src="/logo-rosette.png"
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-6 object-contain"
                />
                Heavenly Order
              </Link>
            </div>
            <div className="justify-self-center max-w-[260px] min-w-0">
              <SurahPicker
                currentSurah={surahNumber}
                currentName={displayName}
                onBeforeOpen={() => {
                  setPopover(null);
                  setSettingsOpen(false);
                }}
              />
            </div>
            <div className="flex items-center gap-1 justify-self-end">
              <SearchTriggerButton
                onBeforeOpen={() => {
                  setPopover(null);
                  setSettingsOpen(false);
                }}
              />
              <ReadingSettingsButton
                open={settingsOpen}
                onClick={() => {
                  setPopover(null);
                  setSettingsOpen((prev) => !prev);
                }}
                className="w-[44px] h-[44px] border-0 bg-transparent cursor-pointer flex items-center justify-center rounded-full"
              />
              <AccountMenu
                authenticated={auth.authenticated}
                user={auth.user}
                isWide={true}
                onSignIn={() => auth.signIn(`/${surahNumber}`)}
                onSignOut={auth.signOut}
                onDeleteData={auth.deleteMyData}
                onToast={showToast}
                onOpenMenu={() => {
                  setPopover(null);
                  setSettingsOpen(false);
                }}
              />
            </div>
          </header>

          <DesktopSidebar
            width={leftW}
            data={data}
            displayName={displayName}
            reading={reading}
            currentIndex={curIndex}
            activeSheetPair={sheetPair}
            dark={dark}
            showIntro={showIntro}
            mode={mode}
            onDismissIntro={dismissIntro}
            onOpenHow={() => setHowOpen(true)}
            onOpenShare={() => {
              setPopover(null);
              setSettingsOpen(false);
              setShareInnerTarget(null);
              setShareOpen(true);
            }}
            onJumpSection={(idx) => jumpToSection(idx, curIndex)}
            onSwitchReading={switchReading}
            onChangeMode={(m) => {
              setMode(m);
              setPopover(null);
            }}
          />

          <main
            ref={midScrollRef}
            data-testid="desktop-middle-column"
            style={{
              position: "fixed",
              top: 60,
              bottom: 0,
              left: leftW,
              right: rightOpenW,
              overflowY: "auto",
              transition: "right 0.25s ease",
            }}
          >
            <div
              style={{
                maxWidth: colW,
                margin: "0 auto",
                padding: "20px 24px 150px",
              }}
            >
              {sectionsAndFooter}
            </div>
          </main>

          {reading && <ConnectionsPanel
            open={isExtraWide || sheetPair !== null}
            onClose={() => {
              setSheetPair(null);
              setSheetInnerStructureKey(null);
            }}
            pairKey={isExtraWide ? panelPairKey : sheetPair}
            innerStructureKey={
              isExtraWide
                ? (panelSection?.innerStructure ?? null)
                : sheetInnerStructureKey
            }
            initialTab={sheetTab}
            reading={reading}
            ayahs={data.ayahs}
            dark={dark}
            onShareInnerView={(structureKey, viewId) => {
              setShareInnerTarget({ structureKey, viewId });
              setShareOpen(true);
            }}
            width={rightW}
            sticky={isExtraWide}
            activeSection={panelSection}
            activeSectionIndex={panelSectionIndex}
            twinSection={panelTwinSection}
            twinIndex={panelTwinIndex}
            onJumpToTwin={() => {
              if (panelTwinIndex !== null) {
                jumpToSection(panelTwinIndex, panelSectionIndex);
              }
            }}
          />}
        </>
      ) : (
        /* ========== PHONE (< 768px) & TABLET UPRIGHT (768–1023px) ========== */
        <>
          <header
            className="sticky top-0 z-40"
            style={{
              background: "var(--ho-card)",
              borderBottom: "1px solid var(--ho-line)",
            }}
          >
            <div className={isTabletUpright ? "w-full" : "mx-auto max-w-[660px]"}>
              <div
                className={
                  isTabletUpright
                    ? "flex flex-nowrap items-center justify-between pt-1.5 pr-3 pl-8"
                    : "flex flex-nowrap items-center gap-1 pt-1 pr-1 pl-2.5"
                }
              >
                <Link
                  href="/"
                  data-testid="link-home"
                  className="min-h-[44px] shrink-0 whitespace-nowrap font-serif text-[16px] font-medium no-underline flex items-center sm:text-[18px]"
                  style={{ color: "var(--ho-ink)" }}
                >
                  Heavenly Order
                </Link>
                <SurahPicker
                  currentSurah={surahNumber}
                  currentName={displayName}
                  className="mx-1 min-w-0 flex-1"
                  onBeforeOpen={() => {
                    setPopover(null);
                    setSettingsOpen(false);
                  }}
                />
                <div className="flex shrink-0 items-center">
                  <SearchTriggerButton
                    onBeforeOpen={() => {
                      setPopover(null);
                      setSettingsOpen(false);
                    }}
                  />
                  <ReadingSettingsButton
                    open={settingsOpen}
                    onClick={() => {
                      setPopover(null);
                      setSettingsOpen((prev) => !prev);
                    }}
                    className="w-[44px] h-[44px] max-[360px]:h-10 max-[360px]:w-10 border-0 bg-transparent cursor-pointer flex items-center justify-center rounded-full"
                  />
                  <AccountMenu
                    authenticated={auth.authenticated}
                    user={auth.user}
                    isWide={false}
                    onSignIn={() => auth.signIn(`/${surahNumber}`)}
                    onSignOut={auth.signOut}
                    onDeleteData={auth.deleteMyData}
                    onToast={showToast}
                    onOpenMenu={() => {
                      setPopover(null);
                      setSettingsOpen(false);
                    }}
                  />
                </div>
              </div>

              {hasStructure && sectionCount > 0 && currentSection && (
                <button
                  type="button"
                  onClick={() => {
                    setPopover(null);
                    setSettingsOpen(false);
                    setMapOpen(true);
                  }}
                  aria-label="Show the shape of the sūrah"
                  data-testid="button-pinned-bar"
                  className={
                    isTabletUpright
                      ? "block w-full min-h-[44px] border-0 bg-transparent px-8 pt-1 pb-2.5 cursor-pointer text-left"
                      : "block w-full min-h-[44px] border-0 bg-transparent px-5 pt-[2px] pb-2 cursor-pointer text-left"
                  }
                  style={{ color: "inherit" }}
                >
                  <span aria-hidden="true" className="flex gap-[2px]">
                    {sections.map((sec, idx) => {
                      const { color, tint } = pairColor(sec.pair, dark);
                      const active = idx === curIndex;
                      const weight = Math.max(1, sec.to - sec.from + 1);
                      return (
                        <span
                          key={`${sec.label}-${idx}`}
                          style={{
                            flex: `${weight} 1 0`,
                            minWidth: 3,
                            height: 8,
                            borderRadius: 2,
                            background: active ? color : tint,
                            boxShadow: active
                              ? undefined
                              : `inset 0 0 0 1px ${color}66`,
                          }}
                        />
                      );
                    })}
                  </span>
                  <span className="flex items-center justify-between gap-2 mt-[6px]">
                    <span
                      className="min-w-0 font-sans text-[12px] font-medium whitespace-nowrap overflow-hidden text-ellipsis"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      {data.name} · {currentSection.label} ·{" "}
                      {currentSection.title}
                    </span>
                    <span
                      className="flex-none flex items-center gap-[3px] font-sans text-[12px] font-semibold"
                      style={{ color: "var(--ho-ink)" }}
                    >
                      Shape
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        aria-hidden="true"
                      >
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </span>
                  </span>
                </button>
              )}
            </div>
          </header>

          <main
            className={
              isTabletUpright
                ? "mx-auto max-w-[660px] px-6 pt-7 pb-32 flex flex-col gap-[22px]"
                : "mx-auto max-w-[660px] px-5 pt-5 pb-28 flex flex-col gap-[18px]"
            }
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
                  className="mt-[6px] mb-[2px] font-serif text-[34px] font-medium leading-[1.05]"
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

            {/* Compact fold map card */}
            {reading && (
              <section
                className="rounded-[14px] p-3 flex flex-col gap-[6px]"
                style={{
                  background: "var(--ho-card)",
                  border: "1px solid var(--ho-line)",
                }}
                data-testid="fold-map"
              >
                <div className="flex justify-between items-center">
                  <h2
                    className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                    style={{ color: "var(--ho-muted)" }}
                  >
                    The shape
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPopover(null);
                        setSettingsOpen(false);
                        setShareInnerTarget(null);
                        setShareOpen(true);
                      }}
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
                      onClick={() => setHowOpen(true)}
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
                      onClick={dismissIntro}
                      data-testid="button-dismiss-intro"
                      className="flex-none min-h-[40px] px-[10px] border-0 bg-transparent cursor-pointer font-sans text-[12px] font-semibold"
                      style={{ color: "var(--ho-ink)" }}
                    >
                      Got it
                    </button>
                  </div>
                )}

                {/* Fold pair rows */}
                {foldShapeRows.map((row, rowIdx) => {
                  if (row.sectionIndexes.length === 1) {
                    const centerIndex = row.sectionIndexes[0];
                    const centerSec = sections[centerIndex];
                    return (
                      <button
                        key={`center-${centerSec.label}-${rowIdx}`}
                        type="button"
                        aria-label={
                          row.fullWidth
                            ? `Open section ${centerSec.label}`
                            : `Open the center, ${centerSec.label}`
                        }
                        onClick={() =>
                          openConnections(
                            sectionConnectionKey(centerSec) ?? centerSec.label,
                            "text",
                            null,
                            centerIndex,
                          )
                        }
                        data-testid={
                          row.fullWidth
                            ? `fold-opening-${centerIndex}`
                            : `fold-center-${centerSec.pair}`
                        }
                        className={`flex w-full min-h-[40px] border-0 bg-transparent cursor-pointer ${
                          row.fullWidth ? "" : "px-[48px]"
                        }`}
                      >
                        {renderFoldCell(centerSec)}
                      </button>
                    );
                  }
                  const rowSections = row.sectionIndexes.map((index) => sections[index]);
                  const firstSection = rowSections[0];
                  const pad = Math.min(row.indentLevel * 6, 24);
                  return (
                    <button
                      key={`${firstSection.pair}-${rowIdx}`}
                      type="button"
                      aria-label={`Compare ${rowSections.map((section) => section.label).join(", ")}`}
                      onClick={() =>
                        openConnections(
                          sectionConnectionKey(firstSection) ?? firstSection.label,
                          "text",
                          null,
                          row.sectionIndexes[0],
                        )
                      }
                      data-testid={`fold-row-${firstSection.pair ?? firstSection.label}`}
                      className="grid gap-[6px] w-full min-h-[40px] border-0 bg-transparent cursor-pointer"
                      style={{
                        paddingLeft: pad,
                        paddingRight: pad,
                        gridTemplateColumns: `repeat(${rowSections.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {rowSections.map((section, index) =>
                        renderFoldCell(section, `${section.label}-${index}`),
                      )}
                    </button>
                  );
                })}

                {/* Reading switch */}
                {data.readings.length > 1 && (
                  <div className="flex gap-2 mt-1">
                    {data.readings.map((r) => {
                      const active = r.id === reading?.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => switchReading(r.id)}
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

                {reading?.note && (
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
            <div className="flex items-center gap-[10px]">
              <span
                id="rd-lab"
                className="flex-none font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{ color: "var(--ho-muted)" }}
              >
                Show
              </span>
              <div
                role="group"
                aria-labelledby="rd-lab"
                className="flex-1 flex gap-[2px] rounded-[22px] p-[3px]"
                style={{ background: "var(--ho-well)" }}
              >
                {MODE_OPTIONS.map((opt) => {
                  const active = mode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setMode(opt.value);
                        setPopover(null);
                      }}
                      data-testid={`toggle-mode-${opt.value}`}
                      className="flex-1 min-h-[38px] rounded-[19px] border-0 cursor-pointer font-sans text-[13px] font-semibold transition-colors"
                      style={
                        active
                          ? {
                              background: "var(--ho-ink)",
                              color: "var(--ho-card)",
                            }
                          : {
                              background: "transparent",
                              color: "var(--ho-ink)",
                            }
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {sectionsAndFooter}
          </main>

          {reading && <ConnectionsSheet
            open={sheetPair !== null}
            onClose={() => {
              setSheetPair(null);
              setSheetInnerStructureKey(null);
            }}
            pairKey={sheetPair}
            innerStructureKey={sheetInnerStructureKey}
            initialTab={sheetTab}
            reading={reading}
            ayahs={data.ayahs}
            dark={dark}
            onShareInnerView={(structureKey, viewId) => {
              setShareInnerTarget({ structureKey, viewId });
              setShareOpen(true);
            }}
          />}

          {reading && (
            <MapSheet
              open={mapOpen}
              onClose={() => setMapOpen(false)}
              readings={data.readings}
              activeReading={reading}
              currentIndex={curIndex}
              dark={dark}
              onSelectSection={(idx) => jumpToSection(idx, curIndex)}
              onSelectReading={switchReading}
              onOpenShare={() => {
                setMapOpen(false);
                setPopover(null);
                setShareInnerTarget(null);
                setShareOpen(true);
              }}
            />
          )}
        </>
      )}

      {/* Floating "Back to Integrative coherence" button after tapping a coherence āyah */}
      {backToCoherence && data.coherence && !backSection && !search.isOpen && (
        <button
          type="button"
          onClick={() => {
            scrollToCoherence();
            if (backCoherenceTimerRef.current) {
              window.clearTimeout(backCoherenceTimerRef.current);
            }
            setBackToCoherence(false);
          }}
          data-testid="button-back-to-coherence"
          className="z-30 min-h-[44px] pl-[14px] pr-4 flex items-center gap-2 rounded-[22px] cursor-pointer font-sans text-[13px] font-semibold whitespace-nowrap"
          style={{
            ...floatingCenterStyle,
            border: "1px solid var(--ho-line2)",
            background: "var(--ho-card)",
            color: "var(--ho-ink)",
            boxShadow: "0 4px 14px rgba(20, 18, 15, 0.22)",
          }}
        >
          <span>↓ Back to {data.coherence.title}</span>
        </button>
      )}

      {/* Floating "Back to search" button for 8s after jumping from Search */}
      {search.backToSearchVisible && !search.isOpen && !backSection && (
        <button
          type="button"
          onClick={() => {
            setSearchHighlightAyah(null);
            search.reopenSearch();
          }}
          data-testid="button-back-to-search"
          className="z-30 min-h-[44px] pl-[14px] pr-4 flex items-center gap-2 rounded-[22px] cursor-pointer font-sans text-[13px] font-semibold whitespace-nowrap"
          style={{
            ...floatingCenterStyle,
            border: "1px solid var(--ho-line2)",
            background: "var(--ho-card)",
            color: "var(--ho-ink)",
            boxShadow: "0 4px 14px rgba(20, 18, 15, 0.22)",
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <span>Back to search</span>
        </button>
      )}

      {/* Floating "Back to X" button after a twin or map jump */}
      {backSection && backTarget !== null && (
        <button
          type="button"
          onClick={() => {
            scrollToSection(backTarget);
            if (backTimerRef.current) window.clearTimeout(backTimerRef.current);
            setBackTarget(null);
          }}
          data-testid="button-back-jump"
          className="z-30 min-h-[44px] pl-[14px] pr-4 flex items-center gap-2 rounded-[22px] cursor-pointer font-sans text-[13px] font-semibold whitespace-nowrap"
          style={{
            ...floatingCenterStyle,
            border: "1px solid var(--ho-line2)",
            background: "var(--ho-card)",
            color: "var(--ho-ink)",
            boxShadow: "0 4px 14px rgba(20, 18, 15, 0.22)",
          }}
        >
          <span>{backTarget < curIndex ? "↑ Back to" : "↓ Back to"}</span>
          <span
            className="font-sans text-[12px] font-semibold rounded-[4px] px-[7px] py-[2px]"
            style={{
              background: pairColor(backSection.pair, dark).color,
              color: "var(--ho-on-accent)",
            }}
          >
            {backSection.label}
          </span>
        </button>
      )}

      {/* Āyah pop-up */}
      {popover && popoverStyle && (
        <>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setPopover(null)}
            className="fixed inset-0 z-40 border-0 bg-transparent cursor-default"
          />
          <div
            role="dialog"
            aria-label={`${displayName} ${data.surah}:${popover.number}`}
            style={popoverStyle}
          >
            <p
              className="m-0 px-[14px] pt-[10px] pb-1 font-sans text-[11px] font-semibold uppercase tracking-[0.1em]"
              style={{ color: "var(--ho-muted)" }}
            >
              {displayName} {data.surah}:{popover.number}
            </p>
            <button
              type="button"
              disabled={bookmarkBusyAyah === popover.number}
              onClick={() => handleToggleBookmark(popover.number)}
              data-testid="button-bookmark-ayah"
              className="w-full min-h-[44px] px-[14px] flex items-center gap-3 border-0 bg-transparent cursor-pointer font-sans text-[15px] font-medium text-left disabled:opacity-60"
              style={{
                color: bookmarkedSet.has(popover.number)
                  ? "var(--ho-link)"
                  : "var(--ho-ink)",
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={bookmarkedSet.has(popover.number) ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M6 3h12v18l-6-4-6 4z" />
              </svg>
              {bookmarkedSet.has(popover.number) ? "Bookmarked" : "Bookmark"}
            </button>
            <button
              type="button"
              onClick={() => playFromAyah(popover.number)}
              data-testid="button-recite-from-here"
              className="w-full min-h-[44px] px-[14px] flex items-center gap-3 border-0 bg-transparent cursor-pointer font-sans text-[15px] font-medium text-left"
              style={{ color: "var(--ho-ink)" }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
              Recite from here
            </button>
            <a
              href={`https://quran.com/${data.surah}/${popover.number}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setPopover(null)}
              className="min-h-[44px] px-[14px] flex items-center gap-3 no-underline font-sans text-[15px] font-medium"
              style={{ color: "var(--ho-ink)" }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
              </svg>
              Open on Quran.com
            </a>
            <button
              type="button"
              onClick={() => handleShareAyah(popover.number)}
              className="w-full min-h-[44px] px-[14px] flex items-center gap-3 border-0 bg-transparent cursor-pointer font-sans text-[15px] font-medium text-left"
              style={{ color: "var(--ho-ink)" }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M12 15V3M7 8l5-5 5 5M5 13v8h14v-8" />
              </svg>
              Share
            </button>
            <p
              className="m-0 px-[14px] pt-1 pb-[10px] font-sans text-[11px] leading-[1.4]"
              style={{ color: "var(--ho-muted)" }}
            >
              Bookmarks save to your Quran.com account.
            </p>
          </div>
        </>
      )}

      {/* Reading settings popover */}
      <ReadingSettingsPopover
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        top={isWide ? 58 : 52}
        right={isWide ? 24 : 12}
        fsIndex={fsIndex}
        onChangeFsIndex={setFsIndex}
        dark={dark}
        onChangeDark={setDark}
        translationId={translationId}
        onChangeTranslationId={setTranslationId}
        translationLoading={isFetching && !isLoading}
      />

      <HowToReadSheet open={howOpen} onClose={() => setHowOpen(false)} />

      <ReciterSheet
        open={reciterOpen}
        onClose={() => setReciterOpen(false)}
        reciters={availableReciters}
        selectedId={activeReciter.id}
        onSelect={handleSelectReciter}
      />

      {reading && (
        <ShareShapeModal
          open={shareOpen}
          onClose={() => {
            setShareOpen(false);
            setShareInnerTarget(null);
          }}
          data={data}
          initialReadingId={reading.id}
          innerStructureKey={shareInnerTarget?.structureKey}
          innerViewId={shareInnerTarget?.viewId}
          onToast={showToast}
        />
      )}

      {/* Hidden HTML5 audio element streaming live from Quran Foundation */}
      <audio
        ref={audioRef}
        preload="none"
        onWaiting={() => setBuffering(true)}
        onPlaying={() => {
          setBuffering(false);
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onEnded={() => {
          setPlaying(false);
          setBuffering(false);
          setPlayingAyah(null);
          setProgressPct(0);
          lastScrolledAyahRef.current = null;
        }}
        onError={() => {
          setPlaying(false);
          setBuffering(false);
          showToast("Recitation audio could not be played");
        }}
      />

      {/* Floating Recitation Player bar */}
      <div style={playerBarStyle} data-testid="recitation-player">
        <button
          type="button"
          aria-label={playing ? "Pause recitation" : "Play recitation"}
          onClick={togglePlay}
          disabled={audioLoading && !audioData}
          data-testid="button-play-pause"
          className="flex-none w-[44px] h-[44px] rounded-full border-0 flex items-center justify-center cursor-pointer disabled:opacity-60"
          style={{
            background: "var(--ho-player-ink)",
            color: "var(--ho-player)",
          }}
        >
          {buffering ? (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              aria-hidden="true"
              className="animate-spin"
            >
              <circle cx="12" cy="12" r="9" opacity="0.25" />
              <path d="M21 12a9 9 0 0 0-9-9" />
            </svg>
          ) : playing ? (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M7 4l13 8-13 8z" />
            </svg>
          )}
        </button>

        <div className="flex-1 min-w-0 font-sans text-[13px] font-medium leading-[1.35]">
          <span
            className="block whitespace-nowrap overflow-hidden text-ellipsis"
            data-testid="player-status-top"
          >
            {playingAyah !== null
              ? `Āyah ${playingAyah} of ${data.ayahCount}${
                  playingSection ? ` · ${playingSection.label}` : ""
                }`
              : "Listen along"}
          </span>
          <span
            className="block text-[12px] whitespace-nowrap overflow-hidden text-ellipsis"
            style={{ color: "var(--ho-player-sub)" }}
            data-testid="player-status-sub"
          >
            {activeReciter.name}
            {playing ? " · page follows along" : ""}
          </span>
        </div>

        <button
          type="button"
          aria-label="Choose reciter"
          onClick={() => {
            setPopover(null);
            setSettingsOpen(false);
            setReciterOpen(true);
          }}
          data-testid="button-choose-reciter"
          className="flex-none min-h-[38px] px-2.5 rounded-[19px] border-0 cursor-pointer font-sans text-[12px] font-semibold flex items-center gap-1"
          style={{
            background: "rgba(255, 253, 248, 0.12)",
            color: "var(--ho-player-ink)",
          }}
        >
          <span>Reciter</span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>

        {/* Thin bottom progress line */}
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 0,
            bottom: 0,
            height: 3,
            background: "var(--ho-player-sub)",
            width: `${progressPct}%`,
            transition: "width 0.3s linear",
          }}
        />
      </div>

      {/* Brief toast notification */}
      {toast && (
        <p
          role="status"
          className="z-50 m-0 px-4 py-3 rounded-[22px] font-sans text-[13px] font-medium whitespace-nowrap"
          style={{
            ...floatingCenterStyle,
            background: "var(--ho-ink)",
            color: "var(--ho-card)",
          }}
        >
          {toast}
        </p>
      )}
    </div>
  );
}
