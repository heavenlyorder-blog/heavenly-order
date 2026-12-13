import { eq } from "drizzle-orm";
import { db, userSessionsTable } from "@workspace/db";
import { logger } from "./logger";
import {
  decryptString,
  encryptString,
  generateRandomBase64Url,
  sha256Hex,
} from "./session-crypto";

const UTHMANI_HAFS_MUSHAF_ID = 4;

const AUTH_ENDPOINTS = {
  production: {
    authorizeUrl: "https://oauth2.quran.com/oauth2/auth",
    tokenUrl: "https://oauth2.quran.foundation/oauth2/token",
    userinfoUrl: "https://oauth2.quran.foundation/userinfo",
    revokeUrl: "https://oauth2.quran.foundation/oauth2/revoke",
    userApiBaseUrl: "https://apis.quran.foundation/auth",
  },
  prelive: {
    authorizeUrl: "https://prelive-oauth2.quran.foundation/oauth2/auth",
    tokenUrl: "https://prelive-oauth2.quran.foundation/oauth2/token",
    userinfoUrl: "https://prelive-oauth2.quran.foundation/userinfo",
    revokeUrl: "https://prelive-oauth2.quran.foundation/oauth2/revoke",
    userApiBaseUrl: "https://apis-prelive.quran.foundation/auth",
  },
} as const;

export const DEFAULT_USER_SCOPES = "openid profile bookmark collection";

export function getAuthEndpoints() {
  const envName =
    process.env["QF_ENV"] === "prelive" ? "prelive" : "production";
  return AUTH_ENDPOINTS[envName];
}

export function getRequestedUserScopes(): string {
  return process.env["QF_USER_SCOPES"]?.trim() || DEFAULT_USER_SCOPES;
}

export function getQfCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env["QF_CLIENT_ID"];
  const clientSecret = process.env["QF_CLIENT_SECRET"];
  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing Quran Foundation credentials (QF_CLIENT_ID / QF_CLIENT_SECRET).",
    );
  }
  return { clientId, clientSecret };
}

function getBasicAuthHeader(): string {
  const { clientId, clientSecret } = getQfCredentials();
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

export class SessionExpiredError extends Error {
  constructor(message = "Quran.com session expired") {
    super(message);
    this.name = "SessionExpiredError";
  }
}

export interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  expiresInSec: number;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<TokenExchangeResult> {
  const { tokenUrl } = getAuthEndpoints();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      Authorization: getBasicAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(
      `Quran ID token exchange failed (${response.status}): ${errText.slice(0, 240)}`,
    );
  }

  const data = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
    expires_in?: number;
  };

  if (!data.access_token) {
    throw new Error("Quran ID token response missing access_token");
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    idToken: data.id_token ?? null,
    expiresInSec: typeof data.expires_in === "number" ? data.expires_in : 3600,
  };
}

export async function refreshUserTokens(
  refreshToken: string,
): Promise<TokenExchangeResult | null> {
  const { tokenUrl } = getAuthEndpoints();
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      Authorization: getBasicAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
  });

  if (!response.ok) {
    logger.warn(
      { status: response.status },
      "Quran ID refresh_token exchange failed",
    );
    return null;
  }

  const data = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
    expires_in?: number;
  };

  if (!data.access_token) return null;

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? refreshToken,
    idToken: data.id_token ?? null,
    expiresInSec: typeof data.expires_in === "number" ? data.expires_in : 3600,
  };
}

export async function revokeToken(token: string): Promise<void> {
  const { revokeUrl } = getAuthEndpoints();
  try {
    const body = new URLSearchParams({ token });
    const response = await fetch(revokeUrl, {
      method: "POST",
      headers: {
        Authorization: getBasicAuthHeader(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    if (!response.ok) {
      logger.warn(
        { status: response.status },
        "Quran Foundation token revocation returned non-200",
      );
    }
  } catch (err) {
    logger.warn({ err }, "Quran Foundation token revocation request error");
  }
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split(".");
  if (parts.length < 2) return null;
  try {
    const decoded = Buffer.from(parts[1], "base64url").toString("utf8");
    return JSON.parse(decoded) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function pickDisplayName(claims: Record<string, unknown> | null): string | null {
  if (!claims) return null;
  const first =
    typeof claims["first_name"] === "string" ? claims["first_name"].trim() : "";
  const last =
    typeof claims["last_name"] === "string" ? claims["last_name"].trim() : "";
  const combined = [first, last].filter(Boolean).join(" ").trim();
  if (combined) return combined;

  for (const key of ["name", "given_name", "preferred_username", "nickname"]) {
    const val = claims[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return null;
}

export async function extractUserProfile(
  idToken: string | null,
  accessToken: string,
): Promise<{ qfUserId: string; displayName: string | null }> {
  const idClaims = idToken ? decodeJwtPayload(idToken) : null;
  let sub = typeof idClaims?.["sub"] === "string" ? idClaims["sub"] : "";
  let displayName = pickDisplayName(idClaims);

  if (!sub || !displayName) {
    try {
      const { userinfoUrl } = getAuthEndpoints();
      const response = await fetch(userinfoUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      });
      if (response.ok) {
        const info = (await response.json()) as Record<string, unknown>;
        if (!sub && typeof info["sub"] === "string") {
          sub = info["sub"];
        }
        if (!displayName) {
          displayName = pickDisplayName(info);
        }
      }
    } catch (err) {
      logger.warn({ err }, "Optional Quran ID userinfo fetch failed");
    }
  }

  return {
    qfUserId: sub || `qf-${generateRandomBase64Url(12)}`,
    displayName,
  };
}

export interface DecryptedSession {
  sessionHash: string;
  qfUserId: string;
  displayName: string | null;
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAt: Date;
}

export async function createUserSession(params: {
  qfUserId: string;
  displayName: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiresInSec: number;
}): Promise<string> {
  const rawToken = generateRandomBase64Url(32);
  const sessionHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + params.expiresInSec * 1000);

  await db.insert(userSessionsTable).values({
    id: sessionHash,
    qfUserId: params.qfUserId,
    displayName: params.displayName,
    encryptedAccessToken: encryptString(params.accessToken),
    encryptedRefreshToken: params.refreshToken
      ? encryptString(params.refreshToken)
      : null,
    tokenExpiresAt: expiresAt,
  });

  return rawToken;
}

export async function getValidUserSession(
  rawCookieToken: string | undefined,
): Promise<DecryptedSession | null> {
  if (!rawCookieToken) return null;
  const sessionHash = sha256Hex(rawCookieToken);

  const rows = await db
    .select()
    .from(userSessionsTable)
    .where(eq(userSessionsTable.id, sessionHash))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  let accessToken: string;
  let refreshToken: string | null = null;
  try {
    accessToken = decryptString(row.encryptedAccessToken);
    if (row.encryptedRefreshToken) {
      refreshToken = decryptString(row.encryptedRefreshToken);
    }
  } catch (err) {
    logger.warn({ err }, "Could not decrypt stored session token; clearing row");
    await db
      .delete(userSessionsTable)
      .where(eq(userSessionsTable.id, sessionHash));
    return null;
  }

  const now = Date.now();
  const expiresMs = row.tokenExpiresAt.getTime();

  // Refresh if expiring within 60 seconds
  if (expiresMs - 60_000 <= now) {
    if (refreshToken) {
      const refreshed = await refreshUserTokens(refreshToken);
      if (refreshed) {
        const nextExpiresAt = new Date(
          Date.now() + refreshed.expiresInSec * 1000,
        );
        await db
          .update(userSessionsTable)
          .set({
            encryptedAccessToken: encryptString(refreshed.accessToken),
            encryptedRefreshToken: refreshed.refreshToken
              ? encryptString(refreshed.refreshToken)
              : row.encryptedRefreshToken,
            tokenExpiresAt: nextExpiresAt,
            updatedAt: new Date(),
          })
          .where(eq(userSessionsTable.id, sessionHash));

        return {
          sessionHash,
          qfUserId: row.qfUserId,
          displayName: row.displayName,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
          tokenExpiresAt: nextExpiresAt,
        };
      }
    }

    // Expired and cannot refresh — clean up server record
    await db
      .delete(userSessionsTable)
      .where(eq(userSessionsTable.id, sessionHash));
    return null;
  }

  return {
    sessionHash,
    qfUserId: row.qfUserId,
    displayName: row.displayName,
    accessToken,
    refreshToken,
    tokenExpiresAt: row.tokenExpiresAt,
  };
}

export async function destroyUserSession(
  rawCookieToken: string | undefined,
): Promise<void> {
  if (!rawCookieToken) return;
  const sessionHash = sha256Hex(rawCookieToken);

  const rows = await db
    .select()
    .from(userSessionsTable)
    .where(eq(userSessionsTable.id, sessionHash))
    .limit(1);

  const row = rows[0];
  if (row) {
    try {
      if (row.encryptedRefreshToken) {
        await revokeToken(decryptString(row.encryptedRefreshToken));
      }
      await revokeToken(decryptString(row.encryptedAccessToken));
    } catch {
      // ignore decryption/revocation errors while deleting
    }
    await db
      .delete(userSessionsTable)
      .where(eq(userSessionsTable.id, sessionHash));
  }
}

export async function deleteAllUserData(
  rawCookieToken: string | undefined,
): Promise<boolean> {
  if (!rawCookieToken) return false;
  const sessionHash = sha256Hex(rawCookieToken);

  const currentRows = await db
    .select()
    .from(userSessionsTable)
    .where(eq(userSessionsTable.id, sessionHash))
    .limit(1);

  const current = currentRows[0];
  if (!current) return false;

  const allUserSessions = await db
    .select()
    .from(userSessionsTable)
    .where(eq(userSessionsTable.qfUserId, current.qfUserId));

  for (const s of allUserSessions) {
    try {
      if (s.encryptedRefreshToken) {
        await revokeToken(decryptString(s.encryptedRefreshToken));
      }
      await revokeToken(decryptString(s.encryptedAccessToken));
    } catch {
      // continue revoking remaining sessions
    }
  }

  await db
    .delete(userSessionsTable)
    .where(eq(userSessionsTable.qfUserId, current.qfUserId));

  return true;
}

export interface AyahBookmarkItem {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  isInDefaultCollection: boolean;
}

interface QfRawBookmark {
  id?: string | number;
  key?: number;
  verseNumber?: number | null;
  type?: string;
  bookmarkType?: string | { type?: string };
  isInDefaultCollection?: boolean;
}

const MAX_AYAHS_PER_BOOKMARK_RANGE = 25;

function normalizeRawBookmarks(
  payload: unknown,
  surahNumber: number,
): AyahBookmarkItem[] {
  let rawItems: QfRawBookmark[] = [];
  if (Array.isArray(payload)) {
    rawItems = payload as QfRawBookmark[];
  } else if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj["data"])) {
      rawItems = obj["data"] as QfRawBookmark[];
    } else if (obj["data"] && typeof obj["data"] === "object") {
      rawItems = Object.values(obj["data"] as Record<string, QfRawBookmark>);
    } else {
      rawItems = Object.values(obj) as QfRawBookmark[];
    }
  }

  const results: AyahBookmarkItem[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== "object" || item.id == null) continue;
    const bType =
      typeof item.type === "string"
        ? item.type
        : typeof item.bookmarkType === "string"
          ? item.bookmarkType
          : item.bookmarkType?.type;
    if (
      (bType === undefined || bType === "ayah") &&
      item.key === surahNumber &&
      typeof item.verseNumber === "number" &&
      item.verseNumber > 0
    ) {
      results.push({
        id: String(item.id),
        surahNumber: item.key,
        ayahNumber: item.verseNumber,
        isInDefaultCollection: Boolean(item.isInDefaultCollection),
      });
    }
  }
  return results;
}

async function fetchBookmarksRange(
  accessToken: string,
  surahNumber: number,
  rangeStartAyahNumber: number,
  rangeEndAyahNumber: number,
): Promise<AyahBookmarkItem[]> {
  const { userApiBaseUrl } = getAuthEndpoints();
  const { clientId } = getQfCredentials();

  // Quran Foundation's ayahs-range endpoint checks (end - start) >= 1 and <= 30.
  let queryStart = Math.max(1, rangeStartAyahNumber);
  let queryEnd = Math.max(queryStart, rangeEndAyahNumber);
  if (queryEnd === queryStart) {
    if (queryStart > 1) {
      queryStart = queryStart - 1;
    } else {
      queryEnd = 2;
    }
  }

  const url = new URL(`${userApiBaseUrl}/v1/bookmarks/ayahs-range`);
  url.searchParams.set("chapterNumber", String(surahNumber));
  url.searchParams.set("rangeStartAyahNumber", String(queryStart));
  url.searchParams.set("rangeEndAyahNumber", String(queryEnd));
  url.searchParams.set("mushafId", String(UTHMANI_HAFS_MUSHAF_ID));

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "x-auth-token": accessToken,
      "x-client-id": clientId,
      Accept: "application/json",
    },
  });

  if (response.status === 401) {
    throw new SessionExpiredError();
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(
      `Quran Foundation bookmarks fetch failed (${response.status}): ${errText.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as unknown;
  return normalizeRawBookmarks(payload, surahNumber).filter(
    (item) =>
      item.ayahNumber >= rangeStartAyahNumber &&
      item.ayahNumber <= rangeEndAyahNumber,
  );
}

export async function listSurahBookmarks(
  accessToken: string,
  surahNumber: number,
  rangeEndAyahNumber: number,
  rangeStartAyahNumber = 1,
): Promise<AyahBookmarkItem[]> {
  const start = Math.max(1, rangeStartAyahNumber);
  const end = Math.max(start, rangeEndAyahNumber);

  const chunks: Array<[number, number]> = [];
  for (let s = start; s <= end; s += MAX_AYAHS_PER_BOOKMARK_RANGE) {
    chunks.push([s, Math.min(end, s + MAX_AYAHS_PER_BOOKMARK_RANGE - 1)]);
  }

  const batches = await Promise.all(
    chunks.map(([s, e]) => fetchBookmarksRange(accessToken, surahNumber, s, e)),
  );

  const byAyah = new Map<number, AyahBookmarkItem>();
  for (const batch of batches) {
    for (const item of batch) {
      byAyah.set(item.ayahNumber, item);
    }
  }
  return Array.from(byAyah.values()).sort(
    (a, b) => a.ayahNumber - b.ayahNumber,
  );
}

export async function addAyahBookmark(
  accessToken: string,
  surahNumber: number,
  ayahNumber: number,
): Promise<string> {
  const { userApiBaseUrl } = getAuthEndpoints();
  const { clientId } = getQfCredentials();

  const response = await fetch(
    `${userApiBaseUrl}/v1/collections/__default__/bookmarks`,
    {
      method: "POST",
      headers: {
        "x-auth-token": accessToken,
        "x-client-id": clientId,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        key: surahNumber,
        type: "ayah",
        verseNumber: ayahNumber,
        mushafId: UTHMANI_HAFS_MUSHAF_ID,
      }),
    },
  );

  if (response.status === 401) {
    throw new SessionExpiredError();
  }

  if (response.status === 403) {
    throw new CollectionScopeRequiredError(
      "Please sign out and sign in with Quran.com again to enable bookmarks.",
    );
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(
      `Quran Foundation add bookmark failed (${response.status}): ${errText.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as {
    data?: { id?: string };
    id?: string;
  };
  return payload.data?.id ?? payload.id ?? `${surahNumber}:${ayahNumber}`;
}

export class CollectionScopeRequiredError extends Error {
  constructor(
    message = "Please sign out and sign in with Quran.com again to update bookmarks.",
  ) {
    super(message);
    this.name = "CollectionScopeRequiredError";
  }
}

export async function deleteAyahBookmark(
  accessToken: string,
  bookmarkId: string,
  isInDefaultCollection = false,
): Promise<void> {
  const { userApiBaseUrl } = getAuthEndpoints();
  const { clientId } = getQfCredentials();
  const headers = {
    "x-auth-token": accessToken,
    "x-client-id": clientId,
    Accept: "application/json",
  };

  // If the bookmark is attached to the virtual Favorites (__default__) collection,
  // DELETE /v1/bookmarks/:id only sets isReading=false and leaves it in place.
  // Detach it from __default__ first so it becomes an orphan and is fully deleted.
  if (isInDefaultCollection) {
    const colRes = await fetch(
      `${userApiBaseUrl}/v1/collections/__default__/bookmarks/${encodeURIComponent(bookmarkId)}`,
      { method: "DELETE", headers },
    );
    if (colRes.status === 401) {
      throw new SessionExpiredError();
    }
    if (colRes.status === 403) {
      const errText = await colRes.text();
      logger.warn(
        { status: colRes.status, errText: errText.slice(0, 200) },
        "Quran Foundation __default__ collection delete returned 403",
      );
      throw new CollectionScopeRequiredError();
    }
    if (!colRes.ok && colRes.status !== 404) {
      const errText = await colRes.text();
      throw new Error(
        `Quran Foundation delete collection bookmark failed (${colRes.status}): ${errText.slice(0, 200)}`,
      );
    }
  }

  const response = await fetch(
    `${userApiBaseUrl}/v1/bookmarks/${encodeURIComponent(bookmarkId)}`,
    {
      method: "DELETE",
      headers,
    },
  );

  if (response.status === 401) {
    throw new SessionExpiredError();
  }

  if (!response.ok && response.status !== 404) {
    const errText = await response.text();
    throw new Error(
      `Quran Foundation delete bookmark failed (${response.status}): ${errText.slice(0, 200)}`,
    );
  }
}
