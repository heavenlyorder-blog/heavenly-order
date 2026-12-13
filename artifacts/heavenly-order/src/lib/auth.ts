import { useQuery, useQueryClient } from "@tanstack/react-query";

export interface AuthUser {
  id: string;
  name: string | null;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: AuthUser | null;
}

export interface AyahBookmarkItem {
  id: string;
  surahNumber: number;
  ayahNumber: number;
}

export interface SurahBookmarksResponse {
  authenticated: boolean;
  bookmarks: AyahBookmarkItem[];
}

function apiPath(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base : `${base}/`;
  const cleanPath = path.startsWith("/") ? path.slice(1) : path;
  return `${cleanBase}${cleanPath}`;
}

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

export function surahBookmarksQueryKey(surahNumber: number) {
  return ["bookmarks", "surah", surahNumber] as const;
}

async function fetchAuthMe(): Promise<AuthMeResponse> {
  const res = await fetch(apiPath("api/auth/me"), {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    return { authenticated: false, user: null };
  }
  return (await res.json()) as AuthMeResponse;
}

export function useAuth() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: fetchAuthMe,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const signIn = (returnTo?: string) => {
    const target =
      returnTo ??
      (typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.hash}`
        : "/");
    window.location.assign(
      apiPath(`api/auth/login?returnTo=${encodeURIComponent(target)}`),
    );
  };

  const signOut = async (): Promise<void> => {
    await fetch(apiPath("api/auth/logout"), {
      method: "POST",
      credentials: "include",
    });
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, {
      authenticated: false,
      user: null,
    });
    queryClient.removeQueries({ queryKey: ["bookmarks"] });
  };

  const deleteMyData = async (): Promise<void> => {
    await fetch(apiPath("api/auth/delete-data"), {
      method: "POST",
      credentials: "include",
    });
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, {
      authenticated: false,
      user: null,
    });
    queryClient.removeQueries({ queryKey: ["bookmarks"] });
  };

  return {
    authenticated: query.data?.authenticated ?? false,
    user: query.data?.user ?? null,
    isLoading: query.isLoading,
    signIn,
    signOut,
    deleteMyData,
  };
}

export function useSurahBookmarks(surahNumber: number, enabled: boolean) {
  return useQuery({
    queryKey: surahBookmarksQueryKey(surahNumber),
    enabled,
    staleTime: 1000 * 60 * 2,
    retry: false,
    queryFn: async (): Promise<SurahBookmarksResponse> => {
      const res = await fetch(apiPath(`api/bookmarks/surah/${surahNumber}`), {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (res.status === 401) {
        return { authenticated: false, bookmarks: [] };
      }
      if (!res.ok) {
        throw new Error("Could not load bookmarks");
      }
      return (await res.json()) as SurahBookmarksResponse;
    },
  });
}

export async function toggleAyahBookmarkApi(
  surahNumber: number,
  ayahNumber: number,
): Promise<{ bookmarked: boolean; bookmarkId: string | null }> {
  const res = await fetch(apiPath("api/bookmarks/toggle"), {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ surahNumber, ayahNumber }),
  });

  if (res.status === 401) {
    const err = new Error("SESSION_EXPIRED");
    err.name = "SessionExpired";
    throw err;
  }

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Could not update bookmark");
  }

  return (await res.json()) as {
    bookmarked: boolean;
    bookmarkId: string | null;
  };
}
