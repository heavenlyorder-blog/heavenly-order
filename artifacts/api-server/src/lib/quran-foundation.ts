import { logger } from "./logger";

export interface TranslationOption {
  id: number;
  name: string;
}

export const DEFAULT_TRANSLATION_ID = 20;

export const AVAILABLE_TRANSLATIONS: TranslationOption[] = [
  { id: 20, name: "Sahih International" },
  { id: 85, name: "M.A.S. Abdel Haleem" },
  { id: 84, name: "Mufti Taqi Usmani" },
];

export function resolveTranslation(requestedId?: number): TranslationOption {
  return (
    AVAILABLE_TRANSLATIONS.find((t) => t.id === requestedId) ??
    AVAILABLE_TRANSLATIONS[0]
  );
}

const SAHIH_INTERNATIONAL_TRANSLATION_ID = DEFAULT_TRANSLATION_ID;

const ENV_URLS = {
  production: {
    authBaseUrl: "https://oauth2.quran.foundation",
    apiBaseUrl: "https://apis.quran.foundation",
  },
  prelive: {
    authBaseUrl: "https://prelive-oauth2.quran.foundation",
    apiBaseUrl: "https://apis-prelive.quran.foundation",
  },
} as const;

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

interface QfVerseResponse {
  verses: Array<{
    id: number;
    verse_number: number;
    verse_key: string;
    text_uthmani?: string;
    words?: Array<{
      position?: number;
      char_type_name?: string;
      text_uthmani?: string;
      text?: string;
    }>;
    translations?: Array<{
      id: number;
      resource_id: number;
      text: string;
    }>;
  }>;
  pagination?: {
    per_page: number;
    current_page: number;
    next_page: number | null;
    total_pages: number;
    total_records: number;
  };
}

interface QfChapterListResponse {
  chapters?: Array<{
    id: number;
    revelation_place: string;
    name_complex: string;
    name_arabic: string;
    verses_count: number;
    translated_name?: {
      name?: string;
    };
  }>;
}

export interface SurahChapterMetadata {
  surah: number;
  name: string;
  englishName: string;
  arabicName: string;
  ayahCount: number;
  revelation: string;
}

export interface LiveAyahWord {
  position: number;
  text: string;
}

export interface LiveAyahText {
  number: number;
  verseKey: string;
  arabic: string;
  arabicEndMarker: string;
  translation: string;
  words?: LiveAyahWord[];
}

export interface ReciterInfo {
  id: number;
  name: string;
  style: string;
}

export interface AyahTimestamp {
  ayahNumber: number;
  verseKey: string;
  startMs: number;
  endMs: number;
}

export interface SurahAudioData {
  surah: number;
  reciter: ReciterInfo;
  reciters: ReciterInfo[];
  audioUrl: string;
  timestamps: AyahTimestamp[];
}

export const DEFAULT_RECITER_ID = 6;

export const AVAILABLE_RECITERS: ReciterInfo[] = [
  { id: 3, name: "Abdur-Rahman as-Sudais", style: "Murattal" },
  { id: 2, name: "AbdulBaset AbdulSamad", style: "Murattal" },
  { id: 1, name: "AbdulBaset AbdulSamad", style: "Mujawwad" },
  { id: 6, name: "Mahmoud Khalil Al-Husary", style: "Murattal" },
  { id: 4, name: "Abu Bakr al-Shatri", style: "Murattal" },
  { id: 5, name: "Hani ar-Rifai", style: "Murattal" },
  { id: 9, name: "Mohamed Siddiq al-Minshawi", style: "Murattal" },
  { id: 10, name: "Saʿud ash-Shuraym", style: "Murattal" },
];

let cachedToken: CachedToken | null = null;
let cachedSearchToken: CachedToken | null = null;
let cachedChapterMetadata: {
  chapters: SurahChapterMetadata[];
  expiresAtMs: number;
} | null = null;
let preferredScope: string =
  "content.quran.read content.translations.read content.audio.read";

function getEnvConfig() {
  const envName =
    process.env["QF_ENV"] === "prelive" ? "prelive" : "production";
  return ENV_URLS[envName];
}

function getCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env["QF_CLIENT_ID"];
  const clientSecret = process.env["QF_CLIENT_SECRET"];

  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing Quran Foundation credentials (QF_CLIENT_ID / QF_CLIENT_SECRET).",
    );
  }
  return { clientId, clientSecret };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRetryDelayMs(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (!Number.isNaN(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 15_000);
    }
    const parsedDate = Date.parse(retryAfter);
    if (!Number.isNaN(parsedDate)) {
      return Math.min(Math.max(parsedDate - Date.now(), 500), 15_000);
    }
  }
  const baseMs = 500 * Math.pow(2, attempt);
  const jitterMs = Math.floor(Math.random() * 250);
  return Math.min(baseMs + jitterMs, 10_000);
}

async function fetchWithRateLimitRetry(
  url: string,
  init: RequestInit,
  maxRetries = 2,
): Promise<Response> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, init);
    if (response.status !== 429 || attempt === maxRetries) {
      return response;
    }
    const delayMs = getRetryDelayMs(response, attempt);
    logger.warn(
      { status: response.status, attempt, delayMs },
      "Quran Foundation API rate-limited; backing off",
    );
    await sleep(delayMs);
  }
  throw new Error("Unexpected retry termination");
}

async function requestTokenWithScope(scope: string): Promise<Response> {
  const { authBaseUrl } = getEnvConfig();
  const { clientId, clientSecret } = getCredentials();
  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
    "base64",
  );

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope,
  });

  return fetchWithRateLimitRetry(`${authBaseUrl}/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && cachedToken && cachedToken.expiresAtMs - 60_000 > now) {
    return cachedToken.accessToken;
  }

  let response = await requestTokenWithScope(preferredScope);

  if (response.status === 400) {
    const errorText = await response.text();
    if (errorText.includes("invalid_scope")) {
      const fallbackScope =
        preferredScope === "content"
          ? "content.quran.read content.translations.read content.audio.read"
          : "content";
      logger.info(
        { fallbackScope },
        "Retrying Quran Foundation token request with fallback scope",
      );
      response = await requestTokenWithScope(fallbackScope);
      if (response.ok) {
        preferredScope = fallbackScope;
      }
    } else {
      throw new Error(
        `Quran Foundation token request failed (${response.status}): ${errorText.slice(0, 200)}`,
      );
    }
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Quran Foundation token request failed (${response.status}): ${errorText.slice(0, 200)}`,
    );
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in?: number;
  };

  if (!data.access_token) {
    throw new Error("Quran Foundation token response missing access_token");
  }

  const expiresInSec = typeof data.expires_in === "number" ? data.expires_in : 3600;
  cachedToken = {
    accessToken: data.access_token,
    expiresAtMs: Date.now() + expiresInSec * 1000,
  };

  return cachedToken.accessToken;
}

export async function fetchSurahChapterMetadata(
  allowTokenRetry = true,
): Promise<SurahChapterMetadata[]> {
  if (cachedChapterMetadata && cachedChapterMetadata.expiresAtMs > Date.now()) {
    return cachedChapterMetadata.chapters;
  }

  const { apiBaseUrl } = getEnvConfig();
  const { clientId } = getCredentials();
  const accessToken = await getAccessToken(false);
  const url = new URL(`${apiBaseUrl}/content/api/v4/chapters`);
  url.searchParams.set("language", "en");

  const response = await fetchWithRateLimitRetry(url.toString(), {
    method: "GET",
    headers: {
      "x-auth-token": accessToken,
      "x-client-id": clientId,
      Accept: "application/json",
    },
  });

  if (response.status === 401 && allowTokenRetry) {
    logger.info("Quran Foundation chapters API returned 401; refreshing token once");
    cachedToken = null;
    await getAccessToken(true);
    return fetchSurahChapterMetadata(false);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Quran Foundation chapters request failed (${response.status}): ${errorText.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as QfChapterListResponse;
  const chapters = (payload.chapters ?? [])
    .filter(
      (chapter) =>
        Number.isInteger(chapter.id) &&
        chapter.id >= 1 &&
        chapter.id <= 114 &&
        typeof chapter.name_complex === "string" &&
        typeof chapter.name_arabic === "string" &&
        Number.isInteger(chapter.verses_count) &&
        typeof chapter.translated_name?.name === "string",
    )
    .map((chapter) => ({
      surah: chapter.id,
      name: chapter.name_complex.normalize("NFC"),
      englishName: chapter.translated_name!.name!.normalize("NFC"),
      arabicName: chapter.name_arabic.normalize("NFC"),
      ayahCount: chapter.verses_count,
      revelation:
        chapter.revelation_place.toLowerCase() === "makkah"
          ? "Makkan"
          : "Medinan",
    }))
    .sort((a, b) => a.surah - b.surah);

  if (chapters.length !== 114) {
    throw new Error(
      `Quran Foundation chapter list returned ${chapters.length} of 114 chapters.`,
    );
  }

  cachedChapterMetadata = {
    chapters,
    expiresAtMs: Date.now() + 6 * 60 * 60 * 1000,
  };
  return chapters;
}

function cleanTranslationText(raw: string): string {
  return raw
    .replace(/<sup[^>]*>.*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchChapterPage(
  surahNumber: number,
  page: number,
  translationId: number = DEFAULT_TRANSLATION_ID,
  allowTokenRetry = true,
): Promise<QfVerseResponse> {
  const { apiBaseUrl } = getEnvConfig();
  const { clientId } = getCredentials();
  const accessToken = await getAccessToken(false);

  const url = new URL(
    `${apiBaseUrl}/content/api/v4/verses/by_chapter/${surahNumber}`,
  );
  url.searchParams.set("translations", String(translationId));
  url.searchParams.set("fields", "text_uthmani");
  url.searchParams.set("words", "true");
  url.searchParams.set("word_fields", "text_uthmani,position");
  url.searchParams.set("per_page", "50");
  url.searchParams.set("page", String(page));

  const response = await fetchWithRateLimitRetry(url.toString(), {
    method: "GET",
    headers: {
      "x-auth-token": accessToken,
      "x-client-id": clientId,
      Accept: "application/json",
    },
  });

  if (response.status === 401 && allowTokenRetry) {
    logger.info("Quran Foundation API returned 401; refreshing token once");
    cachedToken = null;
    await getAccessToken(true);
    return fetchChapterPage(surahNumber, page, translationId, false);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Quran Foundation verses request failed (${response.status}): ${errorText.slice(0, 200)}`,
    );
  }

  return (await response.json()) as QfVerseResponse;
}

export async function fetchSurahVerses(
  surahNumber: number,
  translationId: number = DEFAULT_TRANSLATION_ID,
): Promise<LiveAyahText[]> {
  const resolved = resolveTranslation(translationId);
  const ayahs: LiveAyahText[] = [];
  let page = 1;

  while (true) {
    const payload = await fetchChapterPage(surahNumber, page, resolved.id);
    for (const verse of payload.verses ?? []) {
      const translationEntry =
        verse.translations?.find((t) => t.resource_id === resolved.id) ??
        verse.translations?.[0];

      const endWord = verse.words?.find((w) => w.char_type_name === "end");
      const arabicEndMarker = endWord?.text_uthmani ?? endWord?.text ?? "";
      const words: LiveAyahWord[] = (verse.words ?? [])
        .filter((w) => w.char_type_name === "word")
        .map((w, idx) => ({
          position: typeof w.position === "number" ? w.position : idx + 1,
          text: w.text_uthmani ?? w.text ?? "",
        }))
        .sort((a, b) => a.position - b.position);

      ayahs.push({
        number: verse.verse_number,
        verseKey: verse.verse_key,
        arabic: verse.text_uthmani ?? "",
        arabicEndMarker,
        translation: cleanTranslationText(translationEntry?.text ?? ""),
        words,
      });
    }

    const nextPage = payload.pagination?.next_page;
    if (!nextPage || nextPage <= page) {
      break;
    }
    page = nextPage;
  }

  return ayahs.sort((a, b) => a.number - b.number);
}

interface QfChapterRecitationResponse {
  audio_file?: {
    id: number;
    chapter_id: number;
    audio_url: string;
    timestamps?: Array<{
      verse_key: string;
      timestamp_from: number;
      timestamp_to: number;
    }>;
  };
}

export async function fetchSurahAudio(
  surahNumber: number,
  requestedReciterId?: number,
  allowTokenRetry = true,
): Promise<SurahAudioData> {
  const reciter =
    AVAILABLE_RECITERS.find((r) => r.id === requestedReciterId) ??
    AVAILABLE_RECITERS.find((r) => r.id === DEFAULT_RECITER_ID) ??
    AVAILABLE_RECITERS[0];

  const { apiBaseUrl } = getEnvConfig();
  const { clientId } = getCredentials();
  const accessToken = await getAccessToken(false);

  const url = `${apiBaseUrl}/content/api/v4/chapter_recitations/${reciter.id}/${surahNumber}?segments=true`;
  const response = await fetchWithRateLimitRetry(url, {
    method: "GET",
    headers: {
      "x-auth-token": accessToken,
      "x-client-id": clientId,
      Accept: "application/json",
    },
  });

  if (response.status === 401 && allowTokenRetry) {
    logger.info(
      "Quran Foundation audio API returned 401; refreshing token once",
    );
    cachedToken = null;
    await getAccessToken(true);
    return fetchSurahAudio(surahNumber, reciter.id, false);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Quran Foundation audio request failed (${response.status}): ${errorText.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as QfChapterRecitationResponse;
  const audioUrl = payload.audio_file?.audio_url;
  if (!audioUrl) {
    throw new Error("Quran Foundation audio response missing audio_url");
  }

  const timestamps: AyahTimestamp[] = (payload.audio_file?.timestamps ?? [])
    .map((ts) => {
      const parts = ts.verse_key.split(":");
      const ayahNumber = Number(parts[1]);
      return {
        ayahNumber,
        verseKey: ts.verse_key,
        startMs: Math.max(0, Math.round(ts.timestamp_from)),
        endMs: Math.max(0, Math.round(ts.timestamp_to)),
      };
    })
    .filter((ts) => Number.isInteger(ts.ayahNumber) && ts.ayahNumber > 0)
    .sort((a, b) => a.ayahNumber - b.ayahNumber);

  return {
    surah: surahNumber,
    reciter,
    reciters: AVAILABLE_RECITERS,
    audioUrl,
    timestamps,
  };
}

export interface QfSearchVerseHit {
  surah: number;
  ayah: number;
  verseKey: string;
  arabic: string;
  isArabic: boolean;
  hasHighlight: boolean;
  highlightedText: string;
}

async function getSearchAccessToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedSearchToken &&
    cachedSearchToken.expiresAtMs - 60_000 > now
  ) {
    return cachedSearchToken.accessToken;
  }

  const response = await requestTokenWithScope("search");
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Quran Foundation search token request failed (${response.status}): ${errorText.slice(0, 200)}`,
    );
  }

  const data = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) {
    throw new Error(
      "Quran Foundation search token response missing access_token",
    );
  }

  const expiresInSec =
    typeof data.expires_in === "number" ? data.expires_in : 3600;
  cachedSearchToken = {
    accessToken: data.access_token,
    expiresAtMs: Date.now() + expiresInSec * 1000,
  };
  return cachedSearchToken.accessToken;
}

export async function searchQuranContent(
  query: string,
  size = 30,
  allowTokenRetry = true,
): Promise<QfSearchVerseHit[]> {
  const { apiBaseUrl } = getEnvConfig();
  const { clientId } = getCredentials();
  const accessToken = await getSearchAccessToken(false);

  const url = new URL(`${apiBaseUrl}/search/api/v1/search`);
  url.searchParams.set("mode", "advanced");
  url.searchParams.set("query", query);
  url.searchParams.set("page", "1");
  url.searchParams.set("size", String(Math.min(50, Math.max(1, size))));
  url.searchParams.set(
    "filter_translations",
    String(SAHIH_INTERNATIONAL_TRANSLATION_ID),
  );
  url.searchParams.set(
    "translation_ids",
    String(SAHIH_INTERNATIONAL_TRANSLATION_ID),
  );
  url.searchParams.set("get_text", "1");
  url.searchParams.set("highlight", "1");

  const response = await fetchWithRateLimitRetry(url.toString(), {
    method: "GET",
    headers: {
      "x-auth-token": accessToken,
      "x-client-id": clientId,
      Accept: "application/json",
    },
  });

  if (response.status === 401 && allowTokenRetry) {
    logger.info("Quran Foundation search API returned 401; refreshing token once");
    cachedSearchToken = null;
    await getSearchAccessToken(true);
    return searchQuranContent(query, size, false);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Quran Foundation search request failed (${response.status}): ${errorText.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as {
    result?: {
      verses?: Array<{
        key?: string;
        result_type?: string;
        arabic?: string;
        isArabic?: boolean;
        name?: string;
      }>;
    };
  };

  const hits: QfSearchVerseHit[] = [];
  for (const v of payload.result?.verses ?? []) {
    if (!v.key) continue;
    const parts = String(v.key).split(":");
    const surah = Number(parts[0]);
    const ayah = Number(parts[1]);
    if (!Number.isInteger(surah) || !Number.isInteger(ayah)) continue;
    const highlightedText = v.name ?? "";
    hits.push({
      surah,
      ayah,
      verseKey: `${surah}:${ayah}`,
      arabic: v.arabic ?? "",
      isArabic: v.isArabic === true,
      hasHighlight: highlightedText.includes("<em>"),
      highlightedText,
    });
  }
  return hits;
}
