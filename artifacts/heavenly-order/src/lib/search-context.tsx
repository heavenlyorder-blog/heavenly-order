import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { parseAyahReference, type ParsedAyahRef } from "./surah-names";

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

export interface SearchLocalHit {
  surah: number;
  ayah: number;
  surahName: string;
  ref: string;
  sectionLabel: string;
  sectionPair: string;
  sectionTitle: string;
  isArabic?: boolean;
  segments: HighlightSegment[];
  translation?: string;
}

export interface SearchExternalHit {
  surah: number;
  ayah: number;
  verseKey: string;
  href: string;
  isArabic?: boolean;
  segments: HighlightSegment[];
}

export interface CatalogSection {
  label: string;
  pair: string;
  title: string;
  from: number;
  to: number;
}

export interface CatalogSurah {
  surah: number;
  name: string;
  englishName: string;
  ayahCount: number;
  readings: Array<{
    id: string;
    label: string;
    sections: CatalogSection[];
  }>;
}

export interface PendingAyahJump {
  surah: number;
  ayah: number;
  nonce: number;
}

interface SearchContextValue {
  isOpen: boolean;
  query: string;
  parsedRef: ParsedAyahRef | null;
  catalog: CatalogSurah[];
  localResults: SearchLocalHit[];
  externalResults: SearchExternalHit[];
  loading: boolean;
  error: string | null;
  readingBySurah: Record<string, string>;
  dark: boolean;
  backToSearchVisible: boolean;
  pendingJump: PendingAyahJump | null;
  openSearch: () => void;
  closeSearch: () => void;
  reopenSearch: () => void;
  setQuery: (q: string) => void;
  clearQuery: () => void;
  setReadingForSurah: (surahNumber: number, readingId: string) => void;
  setSearchThemeDark: (isDark: boolean) => void;
  jumpToAyahFromSearch: (surahNumber: number, ayahNumber: number) => void;
  clearPendingJump: () => void;
  dismissBackToSearch: () => void;
}

const SearchContext = createContext<SearchContextValue | null>(null);

function apiBase(): string {
  const base = import.meta.env.BASE_URL || "/";
  return base.endsWith("/") ? base : `${base}/`;
}

async function fetchSearchCatalog(): Promise<CatalogSurah[]> {
  const res = await fetch(`${apiBase()}api/search/catalog`);
  if (!res.ok) return [];
  const data = (await res.json()) as { surahs?: CatalogSurah[] };
  return data.surahs ?? [];
}

export function SearchProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQueryState] = useState("");
  const [readingBySurah, setReadingBySurah] = useState<Record<string, string>>(
    {},
  );
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem("ho_dark") === "1";
    } catch {
      return false;
    }
  });
  const [localResults, setLocalResults] = useState<SearchLocalHit[]>([]);
  const [externalResults, setExternalResults] = useState<SearchExternalHit[]>(
    [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backToSearchVisible, setBackToSearchVisible] = useState(false);
  const [pendingJump, setPendingJump] = useState<PendingAyahJump | null>(null);

  const backTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const jumpNonceRef = useRef(0);

  const { data: catalog = [] } = useQuery({
    queryKey: ["search-catalog"],
    queryFn: fetchSearchCatalog,
    staleTime: 1000 * 60 * 10,
  });

  const parsedRef = useMemo(() => parseAyahReference(query), [query]);

  // Debounced server-side search for words/phrases (>= 2 chars, not a direct āyah ref)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 || parsedRef) {
      abortRef.current?.abort();
      setLocalResults([]);
      setExternalResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(`${apiBase()}api/search`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            query: trimmed,
            readingBySurah,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error("Could not complete search right now.");
        }
        const data = (await res.json()) as {
          local?: SearchLocalHit[];
          external?: SearchExternalHit[];
        };
        setLocalResults(data.local ?? []);
        setExternalResults(data.external ?? []);
        setError(null);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError("Could not complete search right now.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [query, parsedRef, readingBySurah]);

  const clearBackTimer = useCallback(() => {
    if (backTimerRef.current !== null) {
      window.clearTimeout(backTimerRef.current);
      backTimerRef.current = null;
    }
  }, []);

  const openSearch = useCallback(() => {
    clearBackTimer();
    setBackToSearchVisible(false);
    setIsOpen(true);
  }, [clearBackTimer]);

  const closeSearch = useCallback(() => {
    setIsOpen(false);
  }, []);

  const reopenSearch = useCallback(() => {
    clearBackTimer();
    setBackToSearchVisible(false);
    setIsOpen(true);
  }, [clearBackTimer]);

  const setQuery = useCallback((q: string) => {
    setQueryState(q);
  }, []);

  const clearQuery = useCallback(() => {
    setQueryState("");
  }, []);

  const setReadingForSurah = useCallback(
    (surahNumber: number, readingId: string) => {
      setReadingBySurah((prev) => {
        const key = String(surahNumber);
        if (prev[key] === readingId) return prev;
        return { ...prev, [key]: readingId };
      });
    },
    [],
  );

  const setSearchThemeDark = useCallback((isDark: boolean) => {
    setDark(isDark);
  }, []);

  const jumpToAyahFromSearch = useCallback(
    (surahNumber: number, ayahNumber: number) => {
      setIsOpen(false);
      clearBackTimer();
      jumpNonceRef.current += 1;
      setPendingJump({
        surah: surahNumber,
        ayah: ayahNumber,
        nonce: jumpNonceRef.current,
      });
      setBackToSearchVisible(true);
      backTimerRef.current = window.setTimeout(() => {
        setBackToSearchVisible(false);
        backTimerRef.current = null;
      }, 8000);

      const targetPath = `/${surahNumber}`;
      if (location !== targetPath) {
        setLocation(targetPath);
      }
    },
    [clearBackTimer, location, setLocation],
  );

  const clearPendingJump = useCallback(() => {
    setPendingJump(null);
  }, []);

  const dismissBackToSearch = useCallback(() => {
    clearBackTimer();
    setBackToSearchVisible(false);
  }, [clearBackTimer]);

  useEffect(() => {
    return () => {
      clearBackTimer();
      abortRef.current?.abort();
    };
  }, [clearBackTimer]);

  const value = useMemo<SearchContextValue>(
    () => ({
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
      backToSearchVisible,
      pendingJump,
      openSearch,
      closeSearch,
      reopenSearch,
      setQuery,
      clearQuery,
      setReadingForSurah,
      setSearchThemeDark,
      jumpToAyahFromSearch,
      clearPendingJump,
      dismissBackToSearch,
    }),
    [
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
      backToSearchVisible,
      pendingJump,
      openSearch,
      closeSearch,
      reopenSearch,
      setQuery,
      clearQuery,
      setReadingForSurah,
      setSearchThemeDark,
      jumpToAyahFromSearch,
      clearPendingJump,
      dismissBackToSearch,
    ],
  );

  return (
    <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
  );
}

export function useSearch(): SearchContextValue {
  const ctx = useContext(SearchContext);
  if (!ctx) {
    throw new Error("useSearch must be used inside SearchProvider");
  }
  return ctx;
}
