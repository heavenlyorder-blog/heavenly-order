import { Router, type IRouter } from "express";
import {
  GetSurahAudioParams,
  GetSurahAudioResponse,
  GetSurahParams,
  GetSurahQueryParams,
  GetSurahResponse,
  ListSurahsResponse,
} from "@workspace/api-zod";
import { listAvailableSurahs, loadSurahData } from "../lib/surah-loader";
import {
  fetchSurahAudio,
  fetchSurahChapterMetadata,
  fetchSurahVerses,
  resolveTranslation,
} from "../lib/quran-foundation";

const router: IRouter = Router();

router.get("/surahs", async (req, res): Promise<void> => {
  try {
    const catalog = await fetchSurahChapterMetadata();
    const surahs = listAvailableSurahs(catalog);
    res.json(ListSurahsResponse.parse(surahs));
  } catch (err) {
    req.log.error({ err }, "Failed to load Quran Foundation chapter catalog");
    res.status(502).json({
      error: "Could not load the sūrah list right now. Please try again shortly.",
    });
  }
});

router.get("/surahs/:surahNumber", async (req, res): Promise<void> => {
  const parsedParams = GetSurahParams.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({ error: "Invalid sūrah number." });
    return;
  }

  const { surahNumber } = parsedParams.data;
  const parsedQuery = GetSurahQueryParams.safeParse(req.query);
  const translation = resolveTranslation(
    parsedQuery.success ? parsedQuery.data.translationId : undefined,
  );
  try {
    const chapterCatalog = await fetchSurahChapterMetadata();
    const summaries = listAvailableSurahs(chapterCatalog);
    const summaryIndex = summaries.findIndex(
      (item) => item.surah === surahNumber,
    );
    const summary = summaries[summaryIndex];
    if (!summary) {
      res.status(404).json({ error: `Sūrah ${surahNumber} was not found.` });
      return;
    }

    const surahData = loadSurahData(surahNumber);
    const previous = summaryIndex > 0 ? summaries[summaryIndex - 1] : null;
    const next =
      summaryIndex < summaries.length - 1
        ? summaries[summaryIndex + 1]
        : null;
    const ayahs = await fetchSurahVerses(surahNumber, translation.id);

    const payload = {
      surah: summary.surah,
      name: summary.name,
      englishName: summary.englishName,
      arabicName: summary.arabicName,
      ayahCount: summary.ayahCount,
      revelation: summary.revelation,
      preface: surahData?.preface ?? null,
      coherence: surahData?.coherence ?? null,
      neighbors: {
        previous: previous ? { surah: previous.surah, name: previous.name } : null,
        next: next ? { surah: next.surah, name: next.name } : null,
      },
      readings: (surahData?.readings ?? []).map((reading) => ({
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
        translationId: translation.id,
        translationName: translation.name,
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
