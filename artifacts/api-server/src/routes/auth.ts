import { Router, type IRouter, type Request, type Response } from "express";
import {
  createUserSession,
  deleteAllUserData,
  destroyUserSession,
  exchangeCodeForTokens,
  extractUserProfile,
  getAuthEndpoints,
  getQfCredentials,
  getRequestedUserScopes,
  getValidUserSession,
} from "../lib/quran-auth";
import {
  computeCodeChallenge,
  decryptString,
  encryptString,
  generateRandomBase64Url,
} from "../lib/session-crypto";

const router: IRouter = Router();

export const SESSION_COOKIE_NAME = "ho_session";
const OAUTH_STATE_COOKIE_NAME = "ho_oauth_state";
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const STATE_MAX_AGE_MS = 1000 * 60 * 10; // 10 minutes

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (typeof forwardedProto === "string") {
    return forwardedProto.split(",")[0].trim() === "https";
  }
  return process.env["NODE_ENV"] === "production";
}

function resolveRedirectUri(req: Request): string {
  const explicit = process.env["QF_REDIRECT_URI"]?.trim();
  if (explicit) return explicit;
  const proto = isSecureRequest(req) ? "https" : "http";
  const host = req.get("x-forwarded-host") || req.get("host") || "heavenlyorder.app";
  return `${proto}://${host}/api/auth/callback`;
}

function sanitizeReturnTo(raw: unknown): string {
  if (typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  return trimmed;
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecureRequest(req),
    sameSite: "lax",
    path: "/",
  });
}

router.get("/auth/login", (req, res): void => {
  try {
    const { authorizeUrl } = getAuthEndpoints();
    const { clientId } = getQfCredentials();
    const redirectUri = resolveRedirectUri(req);
    const returnTo = sanitizeReturnTo(req.query["returnTo"]);

    const state = generateRandomBase64Url(24);
    const nonce = generateRandomBase64Url(24);
    const codeVerifier = generateRandomBase64Url(48);
    const codeChallenge = computeCodeChallenge(codeVerifier);

    const statePayload = JSON.stringify({
      state,
      nonce,
      codeVerifier,
      redirectUri,
      returnTo,
      createdAt: Date.now(),
    });

    res.cookie(OAUTH_STATE_COOKIE_NAME, encryptString(statePayload), {
      httpOnly: true,
      secure: isSecureRequest(req),
      sameSite: "lax",
      path: "/",
      maxAge: STATE_MAX_AGE_MS,
    });

    const url = new URL(authorizeUrl);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", getRequestedUserScopes());
    url.searchParams.set("state", state);
    url.searchParams.set("nonce", nonce);
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");

    res.redirect(302, url.toString());
  } catch (err) {
    req.log.error({ err }, "Failed to initiate Quran ID login");
    res.redirect(302, "/?authError=config");
  }
});

router.get("/auth/callback", async (req, res): Promise<void> => {
  const rawStateCookie = req.cookies?.[OAUTH_STATE_COOKIE_NAME] as
    | string
    | undefined;

  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecureRequest(req),
    sameSite: "lax",
    path: "/",
  });

  let returnTo = "/";
  let savedState: {
    state: string;
    nonce: string;
    codeVerifier: string;
    redirectUri: string;
    returnTo: string;
  } | null = null;

  if (rawStateCookie) {
    try {
      savedState = JSON.parse(decryptString(rawStateCookie));
      if (savedState?.returnTo) {
        returnTo = sanitizeReturnTo(savedState.returnTo);
      }
    } catch {
      savedState = null;
    }
  }

  const redirectWithError = (code: string) => {
    const sep = returnTo.includes("?") ? "&" : "?";
    res.redirect(302, `${returnTo}${sep}authError=${encodeURIComponent(code)}`);
  };

  if (req.query["error"]) {
    const errParam = String(req.query["error"]);
    req.log.warn(
      { error: errParam, description: req.query["error_description"] },
      "Quran ID authorization returned an error",
    );
    redirectWithError(errParam === "access_denied" ? "cancelled" : "oauth");
    return;
  }

  const code = typeof req.query["code"] === "string" ? req.query["code"] : "";
  const state =
    typeof req.query["state"] === "string" ? req.query["state"] : "";

  if (!code || !savedState || !state || state !== savedState.state) {
    redirectWithError("state");
    return;
  }

  try {
    const tokens = await exchangeCodeForTokens({
      code,
      codeVerifier: savedState.codeVerifier,
      redirectUri: savedState.redirectUri,
    });

    const profile = await extractUserProfile(
      tokens.idToken,
      tokens.accessToken,
    );

    const sessionCookieToken = await createUserSession({
      qfUserId: profile.qfUserId,
      displayName: profile.displayName,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresInSec: tokens.expiresInSec,
    });

    res.cookie(SESSION_COOKIE_NAME, sessionCookieToken, {
      httpOnly: true,
      secure: isSecureRequest(req),
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_MS,
    });

    res.redirect(302, returnTo);
  } catch (err) {
    req.log.error({ err }, "Failed to complete Quran ID OAuth callback");
    redirectWithError("exchange");
  }
});

router.get("/auth/me", async (req, res): Promise<void> => {
  try {
    const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = await getValidUserSession(rawCookie);
    if (!session) {
      if (rawCookie) {
        clearSessionCookie(req, res);
      }
      res.json({ authenticated: false, user: null });
      return;
    }

    res.json({
      authenticated: true,
      user: {
        id: session.qfUserId,
        name: session.displayName,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Failed to check auth session");
    res.json({ authenticated: false, user: null });
  }
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  try {
    const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    await destroyUserSession(rawCookie);
  } catch (err) {
    req.log.error({ err }, "Error during sign out");
  } finally {
    clearSessionCookie(req, res);
  }
  res.json({ ok: true });
});

router.post("/auth/delete-data", async (req, res): Promise<void> => {
  try {
    const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    await deleteAllUserData(rawCookie);
  } catch (err) {
    req.log.error({ err }, "Error deleting user account data");
  } finally {
    clearSessionCookie(req, res);
  }
  res.json({ ok: true });
});

export default router;
