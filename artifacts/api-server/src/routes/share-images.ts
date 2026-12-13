import { Router, type IRouter } from "express";
import { GetSurahShareImageParams } from "@workspace/api-zod";
import { loadSurahData } from "../lib/surah-loader";
import {
  getShareImageDimensions,
  renderShareImage,
} from "../lib/share-image";

const router: IRouter = Router();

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

  const queryReading = req.query.reading;
  if (queryReading !== undefined && typeof queryReading !== "string") {
    res.status(400).end();
    return;
  }
  const requestedReading =
    typeof queryReading === "string" && queryReading.trim()
      ? queryReading.trim()
      : undefined;
  const reading = requestedReading
    ? surahData.readings.find((item) => item.id === requestedReading)
    : surahData.readings[0];

  if (!reading) {
    res.status(404).end();
    return;
  }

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

  const queryReading = req.query.reading;
  if (queryReading !== undefined && typeof queryReading !== "string") {
    res.status(400).json({ error: "Reading must be a single reading ID." });
    return;
  }
  const requestedReading =
    typeof queryReading === "string" && queryReading.trim()
      ? queryReading.trim()
      : undefined;
  const reading = requestedReading
    ? surahData.readings.find((item) => item.id === requestedReading)
    : surahData.readings[0];

  if (!reading) {
    res.status(404).json({ error: "The requested reading is not available." });
    return;
  }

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
