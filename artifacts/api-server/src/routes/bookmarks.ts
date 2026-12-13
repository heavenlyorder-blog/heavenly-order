import { Router, type IRouter } from "express";
import {
  addAyahBookmark,
  CollectionScopeRequiredError,
  deleteAyahBookmark,
  destroyUserSession,
  getValidUserSession,
  listSurahBookmarks,
  SessionExpiredError,
} from "../lib/quran-auth";
import { loadSurahData } from "../lib/surah-loader";
import { clearSessionCookie, SESSION_COOKIE_NAME } from "./auth";

const router: IRouter = Router();

router.get(
  "/bookmarks/surah/:surahNumber",
  async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const surahNumber = Number(req.params["surahNumber"]);
    if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
      res.status(400).json({ error: "Invalid sūrah number." });
      return;
    }

    const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = await getValidUserSession(rawCookie);
    if (!session) {
      if (rawCookie) clearSessionCookie(req, res);
      res.json({ authenticated: false, bookmarks: [] });
      return;
    }

    const surahData = loadSurahData(surahNumber);
    const maxAyah = surahData?.ayahCount ?? 286;

    try {
      const bookmarks = await listSurahBookmarks(
        session.accessToken,
        surahNumber,
        maxAyah,
      );
      res.json({ authenticated: true, bookmarks });
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        await destroyUserSession(rawCookie);
        clearSessionCookie(req, res);
        res.status(401).json({
          error: "Your Quran.com session expired. Please sign in again.",
        });
        return;
      }
      req.log.error({ err, surahNumber }, "Failed to fetch Quran.com bookmarks");
      res.status(502).json({
        error: "Could not load your Quran.com bookmarks right now.",
      });
    }
  },
);

router.post("/bookmarks/toggle", async (req, res): Promise<void> => {
  const surahNumber = Number(req.body?.surahNumber);
  const ayahNumber = Number(req.body?.ayahNumber);

  if (
    !Number.isInteger(surahNumber) ||
    surahNumber < 1 ||
    surahNumber > 114 ||
    !Number.isInteger(ayahNumber) ||
    ayahNumber < 1 ||
    ayahNumber > 286
  ) {
    res.status(400).json({ error: "Invalid sūrah or āyah number." });
    return;
  }

  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = await getValidUserSession(rawCookie);
  if (!session) {
    if (rawCookie) clearSessionCookie(req, res);
    res.status(401).json({ error: "Sign in with Quran.com to save bookmarks." });
    return;
  }

  try {
    const existing = await listSurahBookmarks(
      session.accessToken,
      surahNumber,
      ayahNumber,
      ayahNumber,
    );
    const match = existing.find((b) => b.ayahNumber === ayahNumber);

    if (match) {
      await deleteAyahBookmark(
        session.accessToken,
        match.id,
        match.isInDefaultCollection,
      );
      res.json({ bookmarked: false, bookmarkId: null });
      return;
    }

    const bookmarkId = await addAyahBookmark(
      session.accessToken,
      surahNumber,
      ayahNumber,
    );
    res.json({ bookmarked: true, bookmarkId });
  } catch (err) {
    if (err instanceof SessionExpiredError) {
      await destroyUserSession(rawCookie);
      clearSessionCookie(req, res);
      res.status(401).json({
        error: "Your Quran.com session expired. Please sign in again.",
      });
      return;
    }
    if (err instanceof CollectionScopeRequiredError) {
      res.status(403).json({
        error: err.message,
      });
      return;
    }
    req.log.error(
      { err, surahNumber, ayahNumber },
      "Failed to toggle Quran.com bookmark",
    );
    res.status(502).json({
      error: "Could not update your Quran.com bookmark right now.",
    });
  }
});

export default router;
