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
import type { ReciterInfo } from "@workspace/api-client-react";
import { AccountMenu } from "@/components/AccountMenu";
import {
  PreviewPanel,
  type PreviewPanelState,
  type PreviewTextMode,
} from "@/components/PreviewPanel";
import {
  ReadingSettingsButton,
  ReadingSettingsPopover,
} from "@/components/ReadingSettings";
import { ReciterSheet } from "@/components/ReciterSheet";
import { SearchTriggerButton } from "@/components/SearchOverlay";
import { ShareShapeModal } from "@/components/ShareShapeModal";
import { StructureBands } from "@/components/StructureBands";
import { SurahPicker } from "@/components/SurahPicker";
import {
  AUTH_ME_QUERY_KEY,
  surahBookmarksQueryKey,
  toggleAyahBookmarkApi,
  useAuth,
  useSurahBookmarks,
} from "@/lib/auth";
import { HO_THEME } from "@/lib/pairs";
import { renderInlineItalics } from "@/lib/rich-text";
import { useSearch } from "@/lib/search-context";
import {
  buildTopLevelForReading,
  formatSummaryLine,
  type StructureLevel,
  type StructureNode,
} from "@/lib/structure-tree";
import { getSurahMeta } from "@/lib/surah-names";
import {
  DEFAULT_TRANSLATION_ID,
  readStoredTranslationId,
  writeStoredTranslationId,
} from "@/lib/translations";
import SurahPage from "@/pages/surah";

const DEFAULT_RECITER_ID = 6;
const DEFAULT_RECITER: ReciterInfo = {
  id: 6,
  name: "Mahmoud Khalil Al-Husary",
  style: "Murattal",
};

const FONT_SIZES = [16, 18, 20, 22, 24] as const;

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
    // ignore private browsing errors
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

interface LevelStackEntry {
  level: StructureLevel;
  viewId: string;
}

export default function SurahPreviewPage() {
  const params = useParams<{ surahNumber: string }>();
  const surahNumber = Number(params.surahNumber);
  const valid =
    Number.isInteger(surahNumber) && surahNumber >= 1 && surahNumber <= 114;

  const [translationId, setTranslationId] = useState<number>(() =>
    readStoredTranslationId(),
  );

  const { data, isLoading, isFetching, isError, refetch } = useGetSurah(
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

  const vw = useViewportWidth();
  const isWide = vw >= 1024;

  // Shared persisted reading preferences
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
  const [mode, setMode] = useState<PreviewTextMode>(() => {
    const stored = readStorage("ho_mode", "translation");
    return stored === "arabic" || stored === "both" ? stored : "translation";
  });
  const [showTip, setShowTip] = useState<boolean>(
    () => readStorage("ho_preview_tip_dismissed", "false") !== "true",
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

  // Navigation & panel state
  const [readingId, setReadingId] = useState<string | null>(null);
  const [levelStack, setLevelStack] = useState<LevelStackEntry[]>([]);
  const [panelState, setPanelState] = useState<PreviewPanelState>({
    kind: "empty",
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reciterOpen, setReciterOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [popover, setPopover] = useState<AyahPopoverState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [highlightAyah, setHighlightAyah] = useState<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const search = useSearch();

  // Audio state
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playingAyah, setPlayingAyah] = useState<number | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [boundedPartKey, setBoundedPartKey] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const panelContainerRef = useRef<HTMLDivElement | null>(null);
  const rangeStopMsRef = useRef<number | null>(null);
  const resumeAyahRef = useRef<number | null>(null);
  const shouldAutoResumeRef = useRef<boolean>(false);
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

  // Reset when changing sūrah
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    rangeStopMsRef.current = null;
    setBoundedPartKey(null);
    setPlaying(false);
    setBuffering(false);
    setPlayingAyah(null);
    setProgressPct(0);
    setReadingId(null);
    setLevelStack([]);
    setPanelState({ kind: "empty" });
    setPopover(null);
    setSettingsOpen(false);
    setReciterOpen(false);
    window.scrollTo({ top: 0 });
  }, [surahNumber]);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2500);
  }, []);

  const displayName = data
    ? (getSurahMeta(data.surah)?.name ?? data.name)
    : "";

  const activeReading = useMemo(() => {
    if (!data?.readings.length) return null;
    return data.readings.find((r) => r.id === readingId) ?? data.readings[0];
  }, [data, readingId]);

  const topLevel = useMemo(() => {
    if (!activeReading || !displayName || !data) return null;
    return buildTopLevelForReading(activeReading, displayName, data.ayahs);
  }, [activeReading, displayName, data]);

  // Support deep-link query params (?reading=...&path=A/A2&tab=1&dot=A1&read=A1&ayah=N) and #ayah-N hash links
  const appliedQueryKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!topLevel || typeof window === "undefined") return;
    const key = `${surahNumber}:${window.location.search}:${window.location.hash}`;
    if (appliedQueryKeyRef.current === key) return;
    appliedQueryKeyRef.current = key;

    const searchParams = new URLSearchParams(window.location.search);
    const readingParam = searchParams.get("reading");
    const pathParam = searchParams.get("path");
    const tabParam = searchParams.get("tab");
    const dotParam = searchParams.get("dot");
    const readParam = searchParams.get("read");
    const ayahQueryParam = searchParams.get("ayah");
    const hashMatch = window.location.hash.match(/^#ayah-(\d+)$/i);
    const ayahNumParam = hashMatch
      ? Number(hashMatch[1])
      : ayahQueryParam
        ? Number(ayahQueryParam)
        : null;

    if (
      readingParam &&
      data?.readings.some((r) => r.id === readingParam) &&
      readingParam !== activeReading?.id
    ) {
      setReadingId(readingParam);
      return;
    }
    if (!pathParam && !tabParam && !dotParam && !readParam && !ayahNumParam) {
      return;
    }

    const nextStack: LevelStackEntry[] = [];
    let cursorLevel: StructureLevel = topLevel;
    if (pathParam) {
      const segments = pathParam
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const seg of segments) {
        const view = cursorLevel.views[0];
        const match = view?.parts.find(
          (p) =>
            p.childLevel &&
            (p.label === seg ||
              p.rawLabel === seg ||
              p.pair === seg ||
              p.childLevel.crumbLabel === seg),
        );
        if (!match?.childLevel) break;
        cursorLevel = match.childLevel;
        nextStack.push({
          level: cursorLevel,
          viewId: cursorLevel.views[0]?.id ?? "",
        });
      }
    }

    let selectedView = cursorLevel.views[0];
    if (tabParam && nextStack.length > 0) {
      const tabIdx = Number(tabParam);
      const foundByIndex =
        Number.isInteger(tabIdx) &&
        tabIdx >= 0 &&
        tabIdx < cursorLevel.views.length
          ? cursorLevel.views[tabIdx]
          : undefined;
      const foundById = cursorLevel.views.find((v) => v.id === tabParam);
      selectedView = foundById ?? foundByIndex ?? selectedView;
      if (selectedView) {
        nextStack[nextStack.length - 1] = {
          ...nextStack[nextStack.length - 1],
          viewId: selectedView.id,
        };
      }
    }

    if (nextStack.length > 0) {
      setLevelStack(nextStack);
    }
    const targetParts = selectedView?.parts ?? [];
    if (dotParam) {
      const matchedPart = targetParts.find(
        (p) =>
          p.connectionKey === dotParam ||
          p.label === dotParam ||
          p.pair === dotParam ||
          p.rawLabel === dotParam,
      );
      setPanelState({
        kind: "connections",
        connectionKey: matchedPart?.connectionKey ?? dotParam,
      });
    } else if (readParam) {
      const idx = targetParts.findIndex(
        (p) => p.label === readParam || p.rawLabel === readParam,
      );
      if (idx >= 0) {
        setPanelState({ kind: "reading", partIndex: idx });
      }
    } else if (ayahNumParam && Number.isInteger(ayahNumParam)) {
      let idx = targetParts.findIndex(
        (p) => ayahNumParam >= p.from && ayahNumParam <= p.to,
      );
      if (idx < 0 && data?.preface?.ayah === ayahNumParam && targetParts.length > 0) {
        idx = 0;
      }
      if (idx >= 0) {
        setPanelState({ kind: "reading", partIndex: idx });
        setHighlightAyah(ayahNumParam);
        if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = window.setTimeout(() => setHighlightAyah(null), 4500);
      }
    }
  }, [surahNumber, topLevel, data?.preface?.ayah, data?.readings, activeReading?.id]);

  const currentEntry =
    levelStack.length > 0 ? levelStack[levelStack.length - 1] : null;
  const currentLevel = currentEntry ? currentEntry.level : topLevel;
  const activeView = useMemo(() => {
    if (!currentLevel) return null;
    if (currentEntry) {
      return (
        currentLevel.views.find((v) => v.id === currentEntry.viewId) ??
        currentLevel.views[0]
      );
    }
    return currentLevel.views[0] ?? null;
  }, [currentEntry, currentLevel]);

  const currentParts: StructureNode[] = activeView?.parts ?? [];
  const currentConnections = currentLevel?.connections ?? {};

  const openAyahInReadingPanel = useCallback(
    (ayahNum: number, preferCurrentLevel = true) => {
      setPopover(null);
      if (preferCurrentLevel && currentParts.length > 0) {
        let idx = currentParts.findIndex(
          (p) => ayahNum >= p.from && ayahNum <= p.to,
        );
        if (idx < 0 && data?.preface?.ayah === ayahNum) idx = 0;
        if (idx >= 0) {
          setPanelState({ kind: "reading", partIndex: idx });
          setHighlightAyah(ayahNum);
          if (highlightTimerRef.current)
            window.clearTimeout(highlightTimerRef.current);
          highlightTimerRef.current = window.setTimeout(
            () => setHighlightAyah(null),
            4500,
          );
          if (!isWide) {
            window.requestAnimationFrame(() => {
              panelContainerRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            });
          }
          return;
        }
      }
      // Fall back to top-level section containing this āyah
      const topParts = topLevel?.views[0]?.parts ?? [];
      let topIdx = topParts.findIndex(
        (p) => ayahNum >= p.from && ayahNum <= p.to,
      );
      if (topIdx < 0 && data?.preface?.ayah === ayahNum && topParts.length > 0) {
        topIdx = 0;
      }
      if (topIdx >= 0) {
        setLevelStack([]);
        setPanelState({ kind: "reading", partIndex: topIdx });
        setHighlightAyah(ayahNum);
        if (highlightTimerRef.current)
          window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = window.setTimeout(
          () => setHighlightAyah(null),
          4500,
        );
        if (!isWide) {
          window.requestAnimationFrame(() => {
            panelContainerRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            });
          });
        }
      }
    },
    [currentParts, data?.preface?.ayah, isWide, topLevel],
  );

  // Handle pending āyah jump from SearchOverlay
  useEffect(() => {
    const jump = search.pendingJump;
    if (!jump || jump.surah !== surahNumber || !topLevel) return;
    openAyahInReadingPanel(jump.ayah, true);
    search.clearPendingJump();
  }, [search.pendingJump, surahNumber, topLevel, openAyahInReadingPanel, search]);

  // Keep search context aware of the active reading for this sūrah
  useEffect(() => {
    if (activeReading) {
      search.setReadingForSurah(surahNumber, activeReading.id);
    }
  }, [activeReading, surahNumber, search]);

  // Update document title
  useEffect(() => {
    if (!data) return;
    document.title = `Sūrat ${displayName} · Heavenly Order`;
  }, [data, displayName]);

  // Auth & bookmarks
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

  const handleToggleBookmark = useCallback(
    async (ayahNum: number) => {
      if (!auth.authenticated) {
        setPopover(null);
        auth.signIn(`/${surahNumber}#ayah-${ayahNum}`);
        return;
      }
      if (bookmarkBusyAyah !== null) return;
      const wasBookmarked = bookmarkedSet.has(ayahNum);
      setOptimisticBookmarks((prev) => ({
        ...prev,
        [ayahNum]: !wasBookmarked,
      }));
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
      } catch {
        setOptimisticBookmarks((prev) => ({
          ...prev,
          [ayahNum]: wasBookmarked,
        }));
        queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
        showToast("Could not update bookmark right now");
      } finally {
        setBookmarkBusyAyah(null);
      }
    },
    [auth, bookmarkBusyAyah, bookmarkedSet, queryClient, showToast, surahNumber],
  );

  // Sync audio element source when reciter changes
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
        audio
          .play()
          .then(() => {
            setPlaying(true);
            setPlayingAyah(targetAyah);
          })
          .catch(() => {
            setPlaying(false);
            showToast("Could not start recitation audio");
          });
      };
      audio.addEventListener("canplay", onCanPlay);
      return () => audio.removeEventListener("canplay", onCanPlay);
    }
    return undefined;
  }, [audioData, showToast]);

  // Poll audio currentTime for āyah tracking + section-bounded stop
  useEffect(() => {
    if (!playing || !audioData?.timestamps.length) return;
    const id = window.setInterval(() => {
      const audio = audioRef.current;
      if (!audio) return;
      const ms = audio.currentTime * 1000;

      // Stop cleanly if playing a bounded section ("Listen to B")
      if (rangeStopMsRef.current !== null && ms >= rangeStopMsRef.current) {
        audio.pause();
        rangeStopMsRef.current = null;
        setBoundedPartKey(null);
        setPlaying(false);
        return;
      }

      const timestamps = audioData.timestamps;
      let currentAyah = timestamps[0]?.ayahNumber ?? 1;
      for (let i = 0; i < timestamps.length; i++) {
        if (ms >= timestamps[i].startMs) {
          currentAyah = timestamps[i].ayahNumber;
        } else {
          break;
        }
      }
      setPlayingAyah((prev) => (prev === currentAyah ? prev : currentAyah));

      if (
        audio.duration &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        setProgressPct(
          Math.min(100, Math.max(0, (audio.currentTime / audio.duration) * 100)),
        );
      }
    }, 140);
    return () => window.clearInterval(id);
  }, [playing, audioData]);

  // Panel follows along as audio plays
  useEffect(() => {
    if (!playing || playingAyah === null || currentParts.length === 0) return;
    const matchingIdx = currentParts.findIndex(
      (p) => playingAyah >= p.from && playingAyah <= p.to,
    );
    if (matchingIdx < 0) return;
    setPanelState((prev) => {
      if (prev.kind === "connections") return prev;
      if (prev.kind === "reading" && prev.partIndex === matchingIdx) {
        return prev;
      }
      return { kind: "reading", partIndex: matchingIdx };
    });
  }, [playing, playingAyah, currentParts]);

  const startPlaybackAt = useCallback(
    (ayahNum: number, stopAtAyah: number | null, partKey: string | null) => {
      const audio = audioRef.current;
      if (!audio || !audioData?.audioUrl) {
        showToast("Recitation audio is still loading");
        return;
      }
      const startTs = audioData.timestamps.find(
        (t) => t.ayahNumber === ayahNum,
      );
      const stopTs =
        stopAtAyah !== null
          ? audioData.timestamps.find((t) => t.ayahNumber === stopAtAyah)
          : null;
      rangeStopMsRef.current = stopTs ? stopTs.endMs : null;
      setBoundedPartKey(partKey);

      const seekSec = startTs ? startTs.startMs / 1000 : 0;
      const playNow = () => {
        try {
          audio.currentTime = seekSec;
        } catch {
          // ignore if not seekable yet
        }
        setBuffering(true);
        audio
          .play()
          .then(() => {
            setBuffering(false);
            setPlaying(true);
            setPlayingAyah(ayahNum);
          })
          .catch(() => {
            setBuffering(false);
            setPlaying(false);
            showToast("Could not start recitation audio");
          });
      };

      if (audio.src !== audioData.audioUrl) {
        audio.src = audioData.audioUrl;
        audio.load();
      }
      if (audio.readyState >= 1) {
        playNow();
      } else {
        const onMeta = () => {
          audio.removeEventListener("loadedmetadata", onMeta);
          playNow();
        };
        audio.addEventListener("loadedmetadata", onMeta);
      }
    },
    [audioData, showToast],
  );

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audioData?.audioUrl) {
      showToast("Recitation audio is still loading");
      return;
    }
    if (playing) {
      audio.pause();
      setPlaying(false);
      rangeStopMsRef.current = null;
      setBoundedPartKey(null);
      return;
    }
    const startAyah =
      playingAyah ??
      (panelState.kind === "reading"
        ? currentParts[panelState.partIndex]?.from
        : undefined) ??
      currentParts[0]?.from ??
      1;
    startPlaybackAt(startAyah, null, null);
  }, [
    audioData,
    currentParts,
    panelState,
    playing,
    playingAyah,
    showToast,
    startPlaybackAt,
  ]);

  const handleListenToSection = useCallback(
    (part: StructureNode) => {
      const key = `${part.label}-${part.from}-${part.to}`;
      if (playing && boundedPartKey === key) {
        audioRef.current?.pause();
        rangeStopMsRef.current = null;
        setBoundedPartKey(null);
        setPlaying(false);
        return;
      }
      startPlaybackAt(part.from, part.to, key);
    },
    [boundedPartKey, playing, startPlaybackAt],
  );

  const isSectionPlaying = useCallback(
    (part: StructureNode) => {
      const key = `${part.label}-${part.from}-${part.to}`;
      return playing && boundedPartKey === key;
    },
    [boundedPartKey, playing],
  );

  const handleSelectReciter = useCallback(
    (nextId: number) => {
      if (nextId === reciterId) return;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (playing) {
        resumeAyahRef.current = playingAyah ?? 1;
        shouldAutoResumeRef.current = true;
      }
      setReciterId(nextId);
    },
    [playing, playingAyah, reciterId],
  );

  const scrollPanelIntoViewOnPhone = useCallback(() => {
    if (isWide) return;
    window.requestAnimationFrame(() => {
      panelContainerRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }, [isWide]);

  const handleSelectConnection = useCallback(
    (key: string) => {
      setPopover(null);
      setPanelState({ kind: "connections", connectionKey: key });
      scrollPanelIntoViewOnPhone();
    },
    [scrollPanelIntoViewOnPhone],
  );

  const handleSelectReading = useCallback(
    (index: number) => {
      setPopover(null);
      setPanelState({ kind: "reading", partIndex: index });
      scrollPanelIntoViewOnPhone();
    },
    [scrollPanelIntoViewOnPhone],
  );

  // Sync current reading, level path, and tab to the URL so every level has its own link
  const buildLevelSearchParams = useCallback(
    (
      stack: LevelStackEntry[],
      readingOverride?: string | null,
    ): URLSearchParams => {
      const sp = new URLSearchParams();
      const targetReading = readingOverride ?? activeReading?.id ?? null;
      if (
        targetReading &&
        data?.readings.length &&
        data.readings.length > 1 &&
        targetReading !== data.readings[0].id
      ) {
        sp.set("reading", targetReading);
      }
      if (stack.length > 0) {
        const pathSegments = stack.map((entry) => entry.level.crumbLabel);
        sp.set("path", pathSegments.join("/"));
        const last = stack[stack.length - 1];
        const tabIdx = last.level.views.findIndex((v) => v.id === last.viewId);
        if (tabIdx > 0) {
          sp.set("tab", last.viewId);
        }
      }
      return sp;
    },
    [activeReading?.id, data?.readings],
  );

  const syncUrlToLevel = useCallback(
    (stack: LevelStackEntry[], readingOverride?: string | null) => {
      if (typeof window === "undefined") return;
      const sp = buildLevelSearchParams(stack, readingOverride);
      const qs = sp.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
      window.history.replaceState({}, "", nextUrl);
    },
    [buildLevelSearchParams],
  );

  const handleDrillInto = useCallback(
    (childLevel: StructureLevel) => {
      setPopover(null);
      setLevelStack((prev) => {
        const next = [
          ...prev,
          { level: childLevel, viewId: childLevel.views[0]?.id ?? "" },
        ];
        syncUrlToLevel(next);
        return next;
      });
      setPanelState({ kind: "empty" });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [syncUrlToLevel],
  );

  const handleBreadcrumbJump = useCallback(
    (targetDepth: number) => {
      setPopover(null);
      setLevelStack((prev) => {
        const next = prev.slice(0, targetDepth);
        syncUrlToLevel(next);
        return next;
      });
      setPanelState({ kind: "empty" });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [syncUrlToLevel],
  );

  const handleSwitchTopReading = useCallback(
    (nextId: string) => {
      setReadingId(nextId);
      setLevelStack([]);
      syncUrlToLevel([], nextId);
      setPanelState({ kind: "empty" });
      setPopover(null);
    },
    [syncUrlToLevel],
  );

  const handleSwitchInnerView = useCallback(
    (nextViewId: string) => {
      setLevelStack((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        copy[copy.length - 1] = {
          ...copy[copy.length - 1],
          viewId: nextViewId,
        };
        syncUrlToLevel(copy);
        return copy;
      });
      setPanelState({ kind: "empty" });
      setPopover(null);
    },
    [syncUrlToLevel],
  );

  const dismissTip = useCallback(() => {
    setShowTip(false);
    writeStorage("ho_preview_tip_dismissed", "true");
  }, []);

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
    if (!data) return;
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

  const fontSize = FONT_SIZES[fsIndex];
  const themeVars: CSSProperties = {
    ...(dark ? HO_THEME.dark : HO_THEME.light),
    ["--ho-fs" as string]: `${fontSize}px`,
    ["--ho-fs2" as string]: `${Math.max(14, fontSize - 2)}px`,
  } as CSSProperties;

  // Fallback to today's page if the sūrah has no structure file
  if (!isLoading && !isError && data && data.readings.length === 0) {
    return <SurahPage />;
  }

  if (!valid) {
    return (
      <div
        style={themeVars}
        className="min-h-[100dvh] flex items-center justify-center p-6"
      >
        <div
          className="max-w-md w-full rounded-2xl p-6 text-center"
          style={{
            background: "var(--ho-card)",
            border: "1px solid var(--ho-line)",
            color: "var(--ho-ink)",
          }}
        >
          <h1 className="font-serif text-2xl font-medium m-0">
            Sūrah not found
          </h1>
          <p className="mt-2 text-sm" style={{ color: "var(--ho-muted)" }}>
            Choose a sūrah between 1 and 114.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-semibold no-underline"
            style={{ background: "var(--ho-ink)", color: "var(--ho-card)" }}
          >
            Back to all sūrahs
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading || !data || !currentLevel || !activeView) {
    return (
      <div
        style={{
          ...themeVars,
          background: "var(--ho-bg)",
          color: "var(--ho-ink)",
        }}
        className="min-h-[100dvh]"
      >
        <div className="mx-auto max-w-[1120px] px-5 pt-10 flex flex-col gap-4">
          <div className="skel h-6 w-48" />
          <div className="skel h-10 w-64" />
          <div className="skel h-16 w-full" />
          <div className="skel h-16 w-full" />
          <div className="skel h-16 w-full" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div
        style={{
          ...themeVars,
          background: "var(--ho-bg)",
          color: "var(--ho-ink)",
        }}
        className="min-h-[100dvh] flex items-center justify-center p-6"
      >
        <div
          className="max-w-md w-full rounded-2xl p-6 text-center"
          style={{
            background: "var(--ho-card)",
            border: "1px solid var(--ho-line)",
          }}
        >
          <h1 className="font-serif text-2xl font-medium m-0">
            Could not load Sūrah {surahNumber}
          </h1>
          <p className="mt-2 text-sm" style={{ color: "var(--ho-muted)" }}>
            Quran text is fetched live from Quran Foundation. Please try again.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 min-h-[44px] rounded-full border-0 px-5 text-sm font-semibold cursor-pointer"
            style={{ background: "var(--ho-ink)", color: "var(--ho-card)" }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const activeReciter = audioData?.reciter ?? DEFAULT_RECITER;
  const availableReciters = audioData?.reciters ?? [DEFAULT_RECITER];
  const playingSection =
    playingAyah !== null
      ? currentParts.find((p) => playingAyah >= p.from && playingAyah <= p.to) ??
        null
      : null;

  // Popover geometry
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

  const isTopLevel = levelStack.length === 0;
  const showTopReadingsSwitch = isTopLevel && data.readings.length > 1;
  const showInnerViewsSwitch = !isTopLevel && currentLevel.views.length > 1;

  const selectedConnectionKey =
    panelState.kind === "connections" ? panelState.connectionKey : null;
  const activeReadingIndex =
    panelState.kind === "reading" ? panelState.partIndex : null;

  const playerBarStyle: CSSProperties = {
    position: "fixed",
    left: "50%",
    transform: "translateX(-50%)",
    bottom: "calc(12px + env(safe-area-inset-bottom))",
    width: isWide ? "min(560px, calc(100vw - 48px))" : "calc(100vw - 24px)",
    maxWidth: 580,
    zIndex: 35,
    background: "var(--ho-player)",
    color: "var(--ho-player-ink)",
    borderRadius: 20,
    padding: "8px 12px 10px 8px",
    display: "flex",
    alignItems: "center",
    gap: 10,
    boxShadow: "0 10px 28px rgba(20, 18, 15, 0.28)",
    overflow: "hidden",
  };

  return (
    <div
      style={{
        ...themeVars,
        background: "var(--ho-bg)",
        color: "var(--ho-ink)",
      }}
      className="min-h-[100dvh] flex flex-col"
    >
      {/* Sticky site header */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md"
        style={{
          background: dark
            ? "rgba(22, 20, 17, 0.92)"
            : "rgba(246, 242, 234, 0.92)",
          borderBottom: "1px solid var(--ho-line)",
        }}
      >
        <div className="mx-auto flex max-w-[1160px] flex-nowrap items-center gap-1 px-3 py-1.5 sm:gap-2 sm:px-6">
          <Link
            href="/"
            data-testid="link-home"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 no-underline"
            style={{ color: "var(--ho-ink)" }}
          >
            <span className="whitespace-nowrap font-serif text-[17px] font-medium tracking-tight sm:text-[19px]">
              Heavenly Order
            </span>
          </Link>

          <SurahPicker
            currentSurah={data.surah}
            currentName={displayName}
            basePath=""
            className="mx-0.5 min-w-0 flex-1 sm:mx-2 sm:flex-none sm:max-w-[260px]"
            onBeforeOpen={() => {
              setPopover(null);
              setSettingsOpen(false);
            }}
          />

          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <SearchTriggerButton />
            <ReadingSettingsButton
              open={settingsOpen}
              onClick={() => {
                setPopover(null);
                setSettingsOpen((v) => !v);
              }}
              className="w-[40px] h-[40px] rounded-full border-0 bg-transparent inline-flex items-center justify-center cursor-pointer"
            />
            <AccountMenu
              authenticated={auth.authenticated}
              user={auth.user}
              onSignIn={() => auth.signIn(`/${data.surah}`)}
              onSignOut={auth.signOut}
              onDeleteData={auth.deleteMyData}
            />
          </div>
        </div>

        {/* Trail (breadcrumb) under the site header when inside an inner level */}
        {levelStack.length > 0 && (
          <nav
            aria-label="Structure trail"
            data-testid="structure-trail"
            className="border-t"
            style={{
              borderColor: "var(--ho-line)",
              background: "var(--ho-card)",
            }}
          >
            <ol className="m-0 mx-auto max-w-[1160px] list-none flex flex-wrap items-center gap-1.5 px-4 py-2 sm:px-6 font-sans text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={() => handleBreadcrumbJump(0)}
                  data-testid="trail-root"
                  className="border-0 bg-transparent p-0 cursor-pointer font-sans text-[13px] font-medium underline-offset-4 hover:underline"
                  style={{ color: "var(--ho-link)" }}
                >
                  {displayName}
                </button>
              </li>
              {levelStack.map((entry, idx) => {
                const isLast = idx === levelStack.length - 1;
                return (
                  <li
                    key={`${entry.level.id}-${idx}`}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span
                      aria-hidden="true"
                      style={{ color: "var(--ho-muted)" }}
                    >
                      ›
                    </span>
                    {isLast ? (
                      <span
                        aria-current="page"
                        className="font-semibold"
                        style={{ color: "var(--ho-ink)" }}
                        data-testid={`trail-current`}
                      >
                        Section {entry.level.crumbLabel}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleBreadcrumbJump(idx + 1)}
                        data-testid={`trail-step-${idx + 1}`}
                        className="border-0 bg-transparent p-0 cursor-pointer font-sans text-[13px] font-medium underline-offset-4 hover:underline"
                        style={{ color: "var(--ho-link)" }}
                      >
                        Section {entry.level.crumbLabel}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
      </header>

      {/* Main layout: single column on phone/tablet (<1024px), 2 columns with sticky panel on desktop (>=1024px) */}
      <main
        className={
          isWide
            ? "mx-auto w-full max-w-[1160px] flex-1 px-6 pt-6 pb-[160px] grid grid-cols-[minmax(0,1fr)_minmax(380px,460px)] gap-8 items-start"
            : "mx-auto w-full max-w-[660px] flex-1 px-4 sm:px-5 pt-5 pb-[160px] flex flex-col gap-5"
        }
      >
        {/* Left / primary column: Header, Readings switch, Tip, Structure bands + brackets */}
        <div className="min-w-0 flex flex-col gap-4">
          {/* Header block */}
          {isTopLevel ? (
            <section
              className="flex justify-between items-end gap-3"
              data-testid="preview-header-top"
            >
              <div className="min-w-0">
                <p
                  className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                  style={{ color: "var(--ho-muted)" }}
                >
                  Sūrah {data.surah} · {data.ayahCount} āyāt · {data.revelation}
                </p>
                <h1
                  className="mt-[6px] mb-[2px] font-serif text-[32px] sm:text-[36px] font-medium leading-[1.06]"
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
                className="m-0 flex-none font-arabic text-[30px] sm:text-[34px] leading-none"
              >
                {data.arabicName}
              </p>
            </section>
          ) : (
            <section data-testid="preview-header-inner">
              <p
                className="m-0 font-sans text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{ color: "var(--ho-muted)" }}
                data-testid="inner-level-eyebrow"
              >
                {currentLevel.eyebrow}
              </p>
              <h1
                className="mt-[6px] mb-0 font-serif text-[26px] sm:text-[30px] font-medium leading-[1.15]"
                data-testid="inner-level-title"
              >
                {renderInlineItalics(currentLevel.title)}
              </h1>
            </section>
          )}

          {/* Readings switch (top-level readings or inner-level views) + one-line summary */}
          <div className="flex flex-col gap-2">
            {showTopReadingsSwitch && (
              <div
                role="tablist"
                aria-label="Readings"
                className="flex flex-wrap gap-2"
              >
                {data.readings.map((r) => {
                  const active = r.id === activeReading?.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSwitchTopReading(r.id)}
                      data-testid={`tab-reading-${r.id}`}
                      className="min-h-[40px] px-4 rounded-full cursor-pointer font-sans text-[13px] font-semibold transition-colors"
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

            {showInnerViewsSwitch && (
              <div
                role="tablist"
                aria-label="Inner structure readings"
                className="flex flex-wrap gap-2"
              >
                {currentLevel.views.map((v) => {
                  const active = v.id === activeView.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSwitchInnerView(v.id)}
                      data-testid={`tab-inner-view-${v.id}`}
                      className="min-h-[38px] px-4 rounded-full cursor-pointer font-sans text-[13px] font-semibold transition-colors"
                      style={{
                        border: "1px solid var(--ho-ink)",
                        background: active ? "var(--ho-ink)" : "transparent",
                        color: active ? "var(--ho-card)" : "var(--ho-ink)",
                      }}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <p
                className="m-0 min-w-0 font-sans text-[13px] leading-[1.4]"
                style={{ color: "var(--ho-muted)" }}
                data-testid="structure-summary-line"
              >
                {formatSummaryLine(activeView)}
              </p>
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  setSettingsOpen(false);
                  setShareOpen(true);
                }}
                data-testid="button-share-level"
                className="flex-none min-h-[34px] px-2.5 rounded-full inline-flex items-center gap-1.5 border-0 bg-transparent cursor-pointer font-sans text-[12px] font-semibold whitespace-nowrap transition-colors hover:bg-black/5"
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
                {isTopLevel ? "Share" : `Share ${currentLevel.crumbLabel}`}
              </button>
            </div>
          </div>

          {/* First-visit tip (top level only; stays hidden once dismissed) */}
          {isTopLevel && showTip && (
            <div
              data-testid="preview-first-visit-tip"
              className="flex items-center gap-2 rounded-[12px] py-2.5 pl-3.5 pr-2"
              style={{
                background: "var(--ho-card)",
                border: "1px solid var(--ho-line)",
              }}
            >
              <p
                className="m-0 flex-1 font-sans text-[13px] leading-[1.45]"
                style={{ color: "var(--ho-ink)" }}
              >
                Tap a section with › to look inside it. Tap a dot on a line to
                see why sections match. Tap the book to read.
              </p>
              <button
                type="button"
                onClick={dismissTip}
                data-testid="button-dismiss-tip"
                className="flex-none min-h-[36px] px-3 rounded-full border-0 cursor-pointer font-sans text-[12px] font-semibold"
                style={{
                  background: "var(--ho-well)",
                  color: "var(--ho-ink)",
                }}
              >
                Got it
              </button>
            </div>
          )}

          {/* Structure bands + right-side nested bracket lines */}
          <StructureBands
            parts={currentParts}
            connections={currentConnections}
            dark={dark}
            selectedConnectionKey={selectedConnectionKey}
            activeReadingIndex={activeReadingIndex}
            playingAyah={playingAyah}
            onSelectConnection={handleSelectConnection}
            onSelectReading={handleSelectReading}
            onDrillInto={handleDrillInto}
          />

          {/* Panel on phone (<1024px) sits directly under the structure */}
          {!isWide && (
            <div ref={panelContainerRef} className="scroll-mt-[112px] pt-1">
              <PreviewPanel
                state={panelState}
                parts={currentParts}
                connections={currentConnections}
                ayahs={data.ayahs}
                preface={isTopLevel ? data.preface : null}
                highlightAyah={highlightAyah}
                mode={mode}
                onModeChange={(next) => {
                  setMode(next);
                  setPopover(null);
                }}
                dark={dark}
                isDefaultTranslation={isDefaultTranslation}
                bookmarkedSet={bookmarkedSet}
                activePopoverAyah={popover?.number ?? null}
                playingAyah={playingAyah}
                isPlaying={playing}
                isSectionPlaying={isSectionPlaying}
                onListenToSection={handleListenToSection}
                onAyahTap={handleAyahTap}
                onStepReading={(idx) =>
                  setPanelState({ kind: "reading", partIndex: idx })
                }
                onClose={() => setPanelState({ kind: "empty" })}
              />
            </div>
          )}

          {/* Optional coherence section (e.g. an-Nāziʿāt Integrative coherence) */}
          {isTopLevel && data.coherence && data.coherence.items.length > 0 && (
            <section
              id="coherence-section"
              data-testid="surah-coherence"
              className="pt-5 mt-2"
              style={{ borderTop: "1px solid var(--ho-line)" }}
            >
              <h2
                className="m-0 font-serif text-[22px] font-medium leading-[1.25]"
                style={{ color: "var(--ho-ink)" }}
              >
                {data.coherence.title}
              </h2>
              {data.coherence.credit && (
                <p
                  className="m-0 mt-1 font-sans text-[13px]"
                  style={{ color: "var(--ho-muted)" }}
                >
                  {/^observed by\b/iu.test(data.coherence.credit.trim())
                    ? data.coherence.credit.trim()
                    : `Observed by ${data.coherence.credit.trim()}`}
                </p>
              )}
              {data.coherence.intro && (
                <p
                  className="m-0 mt-2.5 font-serif text-[16px] leading-[1.6]"
                  style={{ color: "var(--ho-text)" }}
                >
                  {renderInlineItalics(data.coherence.intro)}
                </p>
              )}
              <div className="mt-3.5 flex flex-col gap-3">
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
                      className="m-0 font-serif text-[15.5px] leading-[1.6]"
                      style={{ color: "var(--ho-text)" }}
                    >
                      {renderInlineItalics(item.text)}
                    </p>
                    {item.ayat.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.ayat.map((ayahNum) => (
                          <button
                            key={ayahNum}
                            type="button"
                            onClick={() => openAyahInReadingPanel(ayahNum, false)}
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

          {/* Previous / Next sūrah navigation */}
          <nav
            aria-label="Other sūrahs"
            className="flex gap-3 mt-4"
          >
            {data.neighbors.previous ? (
              <Link
                href={`/${data.neighbors.previous.surah}`}
                data-testid="link-previous"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[12px] no-underline flex flex-col gap-[2px]"
                style={{
                  border: "1px solid var(--ho-line)",
                  background: "var(--ho-card)",
                  color: "var(--ho-ink)",
                }}
              >
                <span
                  className="font-sans text-[11px] font-medium"
                  style={{ color: "var(--ho-muted)" }}
                >
                  ← Previous · {data.neighbors.previous.surah}
                </span>
                <span className="font-serif text-[17px] font-medium truncate">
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
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[12px] no-underline flex flex-col gap-[2px] text-right"
                style={{
                  border: "1px solid var(--ho-line)",
                  background: "var(--ho-card)",
                  color: "var(--ho-ink)",
                }}
              >
                <span
                  className="font-sans text-[11px] font-medium"
                  style={{ color: "var(--ho-muted)" }}
                >
                  Next · {data.neighbors.next.surah} →
                </span>
                <span className="font-serif text-[17px] font-medium truncate">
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
            className="m-0 mt-1 font-sans text-[12px] leading-[1.55]"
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
            {activeReciter.name}.{" "}
            <a
              href={`https://quran.com/${data.surah}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--ho-link)" }}
            >
              Read on Quran.com
            </a>
          </footer>
        </div>

        {/* Right sticky column on desktop (>=1024px), capped above the bottom player */}
        {isWide && (
          <div
            ref={panelContainerRef}
            className={
              isTopLevel
                ? "sticky top-[72px] max-h-[calc(100dvh-176px)] overflow-y-auto pr-0.5"
                : "sticky top-[108px] max-h-[calc(100dvh-212px)] overflow-y-auto pr-0.5"
            }
          >
            <PreviewPanel
              state={panelState}
              parts={currentParts}
              connections={currentConnections}
              ayahs={data.ayahs}
              preface={isTopLevel ? data.preface : null}
              highlightAyah={highlightAyah}
              mode={mode}
              onModeChange={(next) => {
                setMode(next);
                setPopover(null);
              }}
              dark={dark}
              isDefaultTranslation={isDefaultTranslation}
              bookmarkedSet={bookmarkedSet}
              activePopoverAyah={popover?.number ?? null}
              playingAyah={playingAyah}
              isPlaying={playing}
              isSectionPlaying={isSectionPlaying}
              onListenToSection={handleListenToSection}
              onAyahTap={handleAyahTap}
              onStepReading={(idx) =>
                setPanelState({ kind: "reading", partIndex: idx })
              }
              onClose={() => setPanelState({ kind: "empty" })}
            />
          </div>
        )}
      </main>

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
                fill={
                  bookmarkedSet.has(popover.number) ? "currentColor" : "none"
                }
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
              onClick={() => {
                const n = popover.number;
                setPopover(null);
                startPlaybackAt(n, null, null);
              }}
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
        top={56}
        right={isWide ? 24 : 12}
        fsIndex={fsIndex}
        onChangeFsIndex={setFsIndex}
        dark={dark}
        onChangeDark={setDark}
        translationId={translationId}
        onChangeTranslationId={setTranslationId}
        translationLoading={isFetching && !isLoading}
      />

      <ReciterSheet
        open={reciterOpen}
        onClose={() => setReciterOpen(false)}
        reciters={availableReciters}
        selectedId={activeReciter.id}
        onSelect={handleSelectReciter}
      />

      {activeReading && (
        <ShareShapeModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          data={data}
          initialReadingId={activeReading.id}
          customPreviewUrl={(() => {
            const sp = new URLSearchParams();
            sp.set("v", "2");
            sp.set("reading", activeReading.id);
            if (levelStack.length > 0) {
              sp.set(
                "path",
                levelStack.map((e) => e.level.crumbLabel).join("/"),
              );
              sp.set("tab", activeView.id);
            }
            return `/api/share/${encodeURIComponent(String(data.surah))}.png?${sp.toString()}`;
          })()}
          customShareUrl={(() => {
            const sp = buildLevelSearchParams(levelStack);
            const qs = sp.toString();
            return `https://heavenlyorder.app/${data.surah}${qs ? `?${qs}` : ""}`;
          })()}
          customFileSuffix={
            isTopLevel
              ? activeReading.id
              : `${currentLevel.crumbLabel.replace(/[^a-zA-Z0-9]+/g, "-")}-${activeView.id}`
          }
          customShareLabel={
            isTopLevel
              ? activeReading.label
              : `${currentLevel.crumbLabel} · ${activeView.label}`
          }
          onToast={showToast}
        />
      )}

      {/* Hidden HTML5 audio element */}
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
          rangeStopMsRef.current = null;
          setBoundedPartKey(null);
          setPlaying(false);
          setBuffering(false);
          setPlayingAyah(null);
          setProgressPct(0);
        }}
        onError={() => {
          rangeStopMsRef.current = null;
          setBoundedPartKey(null);
          setPlaying(false);
          setBuffering(false);
          showToast("Recitation audio could not be played");
        }}
      />

      {/* Floating Recitation Player bar pinned at the bottom */}
      <div style={playerBarStyle} data-testid="recitation-player">
        <button
          type="button"
          aria-label={playing ? "Pause recitation" : "Play recitation"}
          onClick={handleTogglePlay}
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
            {playing ? " · panel follows along" : ""}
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

      {/* Toast */}
      {toast && (
        <p
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-[84px] z-50 m-0 px-4 py-3 rounded-[22px] font-sans text-[13px] font-medium whitespace-nowrap"
          style={{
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
