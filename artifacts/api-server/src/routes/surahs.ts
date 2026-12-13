import { Router, type IRouter } from "express";
import {
  GetSurahAudioParams,
  GetSurahAudioResponse,
  GetSurahParams,
  GetSurahResponse,
  ListSurahsResponse,
} from "@workspace/api-zod";
import { listAvailableSurahs, loadSurahData } from "../lib/surah-loader";
import { fetchSurahAudio, fetchSurahVerses } from "../lib/quran-foundation";

const router: IRouter = Router();

router.get("/surahs", (_req, res): void => {
  const surahs = listAvailableSurahs();
  res.json(ListSurahsResponse.parse(surahs));
});

router.get("/surahs/:surahNumber", async (req, res): Promise<void> => {
  const parsedParams = GetSurahParams.safeParse(req.params);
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

  try {
    const ayahs = await fetchSurahVerses(surahNumber);

    const payload = {
      surah: surahData.surah,
      name: surahData.name,
      englishName: surahData.englishName,
      arabicName: surahData.arabicName,
      ayahCount: surahData.ayahCount,
      revelation: surahData.revelation,
      preface: surahData.preface ?? null,
      coherence: surahData.coherence ?? null,
      neighbors: surahData.neighbors,
      readings: surahData.readings.map((reading) => ({
        id: reading.id,
        label: reading.label,
        shape: reading.shape,
        credit: reading.credit,
        note: reading.note ?? "",
        sections: reading.sections.map((section) => ({
          label: section.label,
          pair: section.pair,
          ...(section.role ? { role: section.role } : {}),
          title: section.title,
          from: section.from,
          to: section.to,
          ...(section.words ? { words: section.words } : {}),
          ...(section.startWord !== undefined
            ? { startWord: section.startWord }
            : {}),
          ...(section.endWord !== undefined ? { endWord: section.endWord } : {}),
          ...(section.enStartsAt !== undefined
            ? { enStartsAt: section.enStartsAt }
            : {}),
          innerStructure: section.innerStructure ?? null,
        })),
        connections: reading.connections ?? {},
        innerStructures: reading.innerStructures ?? {},
        innerConnections: reading.innerConnections ?? {},
      })),
      ayahs,
      attribution: {
        provider: "Quran Foundation",
        providerUrl: "https://quran.foundation",
        translationName: "Sahih International",
        fetchedAt: new Date().toISOString(),
      },
    };

    res.json(GetSurahResponse.parse(payload));
  } catch (err) {
    req.log.error(
      { err, surahNumber },
      "Failed to fetch live verses from Quran Foundation API",
    );
    res.status(502).json({
      error:
        "Could not load Quran text from Quran Foundation right now. Please try again shortly.",
    });
  }
});

router.get(
  "/surahs/:surahNumber/audio/:reciterId",
  async (req, res): Promise<void> => {
    const parsedParams = GetSurahAudioParams.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({ error: "Invalid sūrah or reciter." });
      return;
    }

    const { surahNumber, reciterId } = parsedParams.data;

    try {
      const audio = await fetchSurahAudio(surahNumber, reciterId);
      res.json(GetSurahAudioResponse.parse(audio));
    } catch (err) {
      req.log.error(
        { err, surahNumber, reciterId },
        "Failed to fetch live chapter audio from Quran Foundation API",
      );
      res.status(502).json({
        error:
          "Could not load recitation audio from Quran Foundation right now. Please try again shortly.",
      });
    }
  },
);

export default router;
