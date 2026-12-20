import { Router, type IRouter } from "express";
import { GetSurahShareImageParams } from "@workspace/api-zod";
import {
  loadSurahData,
  type SurahFileData,
  type SurahReadingData,
} from "../lib/surah-loader";
import {
  getLevelShareImageDimensions,
  getShareImageDimensions,
  renderLevelShareImage,
  renderShareImage,
} from "../lib/share-image";
import { resolveShareLevel } from "../lib/structure-level-resolver";

const router: IRouter = Router();

type ShareReadingResult =
  | { reading: SurahReadingData; status: 200 }
  | { reading: null; status: 400 | 404 };

function resolveShareReading(
  surahData: SurahFileData,
  query: {
    reading: unknown;
    innerStructure: unknown;
    innerView: unknown;
  },
): ShareReadingResult {
  if (
    (query.reading !== undefined && typeof query.reading !== "string") ||
    (query.innerStructure !== undefined &&
      typeof query.innerStructure !== "string") ||
    (query.innerView !== undefined && typeof query.innerView !== "string")
  ) {
    return { reading: null, status: 400 };
  }

  const requestedReading =
    typeof query.reading === "string" && query.reading.trim()
      ? query.reading.trim()
      : undefined;
  const reading = requestedReading
    ? surahData.readings.find((item) => item.id === requestedReading)
    : surahData.readings[0];
  if (!reading) return { reading: null, status: 404 };

  const structureKey =
    typeof query.innerStructure === "string"
      ? query.innerStructure.trim()
      : "";
  const viewId =
    typeof query.innerView === "string" ? query.innerView.trim() : "";
  if (Boolean(structureKey) !== Boolean(viewId)) {
    return { reading: null, status: 400 };
  }
  if (!structureKey) return { reading, status: 200 };

  const view = reading.innerStructures?.[structureKey]?.views.find(
    (candidate) => candidate.id === viewId,
  );
  if (!view) return { reading: null, status: 404 };

  return {
    status: 200,
    reading: {
      id: `${reading.id}-${view.id}`,
      label: `${structureKey} · ${view.label}`,
      shape: view.shape,
      credit: view.credit,
      note: null,
      sections: view.parts.map((part) => ({
        label: part.label,
        pair: part.pair,
        ...(part.role ? { role: part.role } : {}),
        title: part.title ?? part.label,
        from: part.from,
        to: part.to,
        ...(part.words ? { words: part.words } : {}),
        ...(part.startWord !== undefined
          ? { startWord: part.startWord }
          : {}),
        ...(part.endWord !== undefined ? { endWord: part.endWord } : {}),
        ...(part.enStartsAt ? { enStartsAt: part.enStartsAt } : {}),
      })),
    },
  };
}

router.head("/share/:surahNumber.png", (req, res): void => {
  const parsedParams = GetSurahShareImageParams.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).end();
    return;
  }

  const { surahNumber } = parsedParams.data;
  const surahData = loadSurahData(surahNumber);
  if (!surahData) {
    res.status(404).end();
    return;
  }

  // Per-level share image (v=2 or path/tab query params from /preview/N)
  const useLevelRenderer =
    req.query.v === "2" ||
    req.query.path !== undefined ||
    req.query.tab !== undefined;

  if (useLevelRenderer) {
    const requestedReading =
      typeof req.query.reading === "string" && req.query.reading.trim()
        ? req.query.reading.trim()
        : undefined;
    const baseReading = requestedReading
      ? surahData.readings.find((item) => item.id === requestedReading)
      : surahData.readings[0];
    if (!baseReading) {
      res.status(404).end();
      return;
    }
    const resolved = resolveShareLevel(
      surahData,
      baseReading,
      typeof req.query.path === "string" ? req.query.path : undefined,
      typeof req.query.tab === "string" ? req.query.tab : undefined,
    );
    if (!resolved) {
      res.status(404).end();
      return;
    }
    try {
      const dimensions = getLevelShareImageDimensions(
        surahData,
        resolved.level,
        resolved.view,
      );
      res
        .status(200)
        .type("png")
        .set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
        .set("X-Share-Image-Width", String(dimensions.width))
        .set("X-Share-Image-Height", String(dimensions.height))
        .end();
    } catch (err) {
      req.log.error({ err, surahNumber }, "Failed to size level share image");
      res.status(500).end();
    }
    return;
  }

  const result = resolveShareReading(surahData, {
    reading: req.query.reading,
    innerStructure: req.query.innerStructure,
    innerView: req.query.innerView,
  });
  if (!result.reading) {
    res.status(result.status).end();
    return;
  }
  const reading = result.reading;

  try {
    const dimensions = getShareImageDimensions(surahData, reading);
    res
      .status(200)
      .type("png")
      .set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
      .set("X-Share-Image-Width", String(dimensions.width))
      .set("X-Share-Image-Height", String(dimensions.height))
      .end();
  } catch (err) {
    req.log.error({ err, surahNumber, readingId: reading.id }, "Failed to size surah share image");
    res.status(500).end();
  }
});

router.get("/share/:surahNumber.png", (req, res): void => {
  const parsedParams = GetSurahShareImageParams.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({ error: "Invalid sūrah number." });
    return;
  }

  const { surahNumber } = parsedParams.data;
  const surahData = loadSurahData(surahNumber);
  if (!surahData) {
    res.status(404).json({ error: `Sūrah ${surahNumber} is not available yet.` });
    return;
  }

  const useLevelRenderer =
    req.query.v === "2" ||
    req.query.path !== undefined ||
    req.query.tab !== undefined;

  if (useLevelRenderer) {
    const requestedReading =
      typeof req.query.reading === "string" && req.query.reading.trim()
        ? req.query.reading.trim()
        : undefined;
    const baseReading = requestedReading
      ? surahData.readings.find((item) => item.id === requestedReading)
      : surahData.readings[0];
    if (!baseReading) {
      res.status(404).json({ error: "The requested reading is not available." });
      return;
    }
    const resolved = resolveShareLevel(
      surahData,
      baseReading,
      typeof req.query.path === "string" ? req.query.path : undefined,
      typeof req.query.tab === "string" ? req.query.tab : undefined,
    );
    if (!resolved) {
      res.status(404).json({ error: "The requested structure level is not available." });
      return;
    }
    try {
      const png = renderLevelShareImage(
        surahData,
        resolved.level,
        resolved.view,
      );
      const slug = resolved.level.isTopLevel
        ? resolved.view.id
        : `${resolved.level.crumbLabel.replace(/[^a-zA-Z0-9]+/g, "-")}-${resolved.view.id}`;
      res
        .status(200)
        .type("png")
        .set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
        .set(
          "Content-Disposition",
          `inline; filename="heavenly-order-surah-${surahNumber}-${slug}.png"`,
        )
        .send(png);
    } catch (err) {
      req.log.error({ err, surahNumber }, "Failed to render level share image");
      res.status(500).json({ error: "The share image could not be rendered." });
    }
    return;
  }

  const result = resolveShareReading(surahData, {
    reading: req.query.reading,
    innerStructure: req.query.innerStructure,
    innerView: req.query.innerView,
  });
  if (!result.reading) {
    res
      .status(result.status)
      .json({
        error:
          result.status === 400
            ? "Reading and inner view must be single identifiers."
            : "The requested reading or inner view is not available.",
      });
    return;
  }
  const reading = result.reading;

  try {
    const png = renderShareImage(surahData, reading);
    res
      .status(200)
      .type("png")
      .set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
      .set(
        "Content-Disposition",
        `inline; filename="heavenly-order-surah-${surahNumber}-${reading.id}.png"`,
      )
      .send(png);
  } catch (err) {
    req.log.error({ err, surahNumber, readingId: reading.id }, "Failed to render surah share image");
    res.status(500).json({ error: "The share image could not be rendered." });
  }
});

export default router;
