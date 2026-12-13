// Compact 114-sūrah reference table (names + āyah counts only; no Quran text)
// Used for client-side āyah reference parsing ("abasa 33", "baqarah 255", "80:33")
// and for displaying proper sūrah names on "Elsewhere in the Quran" links.

export interface SurahRefMeta {
  number: number;
  name: string;
  ayahCount: number;
}

export const ALL_SURAHS: SurahRefMeta[] = [
  { number: 1, name: "al-Fātiḥah", ayahCount: 7 },
  { number: 2, name: "al-Baqarah", ayahCount: 286 },
  { number: 3, name: "Āl ʿImrān", ayahCount: 200 },
  { number: 4, name: "an-Nisāʾ", ayahCount: 176 },
  { number: 5, name: "al-Māʾidah", ayahCount: 120 },
  { number: 6, name: "al-Anʿām", ayahCount: 165 },
  { number: 7, name: "al-Aʿrāf", ayahCount: 206 },
  { number: 8, name: "al-Anfāl", ayahCount: 75 },
  { number: 9, name: "at-Tawbah", ayahCount: 129 },
  { number: 10, name: "Yūnus", ayahCount: 109 },
  { number: 11, name: "Hūd", ayahCount: 123 },
  { number: 12, name: "Yūsuf", ayahCount: 111 },
  { number: 13, name: "ar-Raʿd", ayahCount: 43 },
  { number: 14, name: "Ibrāhīm", ayahCount: 52 },
  { number: 15, name: "al-Ḥijr", ayahCount: 99 },
  { number: 16, name: "an-Naḥl", ayahCount: 128 },
  { number: 17, name: "al-Isrāʾ", ayahCount: 111 },
  { number: 18, name: "al-Kahf", ayahCount: 110 },
  { number: 19, name: "Maryam", ayahCount: 98 },
  { number: 20, name: "Ṭā-Hā", ayahCount: 135 },
  { number: 21, name: "al-Anbiyāʾ", ayahCount: 112 },
  { number: 22, name: "al-Ḥajj", ayahCount: 78 },
  { number: 23, name: "al-Muʾminūn", ayahCount: 118 },
  { number: 24, name: "an-Nūr", ayahCount: 64 },
  { number: 25, name: "al-Furqān", ayahCount: 77 },
  { number: 26, name: "ash-Shuʿarāʾ", ayahCount: 227 },
  { number: 27, name: "an-Naml", ayahCount: 93 },
  { number: 28, name: "al-Qaṣaṣ", ayahCount: 88 },
  { number: 29, name: "al-ʿAnkabūt", ayahCount: 69 },
  { number: 30, name: "ar-Rūm", ayahCount: 60 },
  { number: 31, name: "Luqmān", ayahCount: 34 },
  { number: 32, name: "as-Sajdah", ayahCount: 30 },
  { number: 33, name: "al-Aḥzāb", ayahCount: 73 },
  { number: 34, name: "Sabaʾ", ayahCount: 54 },
  { number: 35, name: "Fāṭir", ayahCount: 45 },
  { number: 36, name: "Yā-Sīn", ayahCount: 83 },
  { number: 37, name: "aṣ-Ṣāffāt", ayahCount: 182 },
  { number: 38, name: "Ṣād", ayahCount: 88 },
  { number: 39, name: "az-Zumar", ayahCount: 75 },
  { number: 40, name: "Ghāfir", ayahCount: 85 },
  { number: 41, name: "Fuṣṣilat", ayahCount: 54 },
  { number: 42, name: "ash-Shūrā", ayahCount: 53 },
  { number: 43, name: "az-Zukhruf", ayahCount: 89 },
  { number: 44, name: "ad-Dukhān", ayahCount: 59 },
  { number: 45, name: "al-Jāthiyah", ayahCount: 37 },
  { number: 46, name: "al-Aḥqāf", ayahCount: 35 },
  { number: 47, name: "Muḥammad", ayahCount: 38 },
  { number: 48, name: "al-Fatḥ", ayahCount: 29 },
  { number: 49, name: "al-Ḥujurāt", ayahCount: 18 },
  { number: 50, name: "Qāf", ayahCount: 45 },
  { number: 51, name: "adh-Dhāriyāt", ayahCount: 60 },
  { number: 52, name: "aṭ-Ṭūr", ayahCount: 49 },
  { number: 53, name: "an-Najm", ayahCount: 62 },
  { number: 54, name: "al-Qamar", ayahCount: 55 },
  { number: 55, name: "ar-Raḥmān", ayahCount: 78 },
  { number: 56, name: "al-Wāqiʿah", ayahCount: 96 },
  { number: 57, name: "al-Ḥadīd", ayahCount: 29 },
  { number: 58, name: "al-Mujādilah", ayahCount: 22 },
  { number: 59, name: "al-Ḥashr", ayahCount: 24 },
  { number: 60, name: "al-Mumtaḥanah", ayahCount: 13 },
  { number: 61, name: "aṣ-Ṣaff", ayahCount: 14 },
  { number: 62, name: "al-Jumuʿah", ayahCount: 11 },
  { number: 63, name: "al-Munāfiqūn", ayahCount: 11 },
  { number: 64, name: "at-Taghābun", ayahCount: 18 },
  { number: 65, name: "aṭ-Ṭalāq", ayahCount: 12 },
  { number: 66, name: "at-Taḥrīm", ayahCount: 12 },
  { number: 67, name: "al-Mulk", ayahCount: 30 },
  { number: 68, name: "al-Qalam", ayahCount: 52 },
  { number: 69, name: "al-Ḥāqqah", ayahCount: 52 },
  { number: 70, name: "al-Maʿārij", ayahCount: 44 },
  { number: 71, name: "Nūḥ", ayahCount: 28 },
  { number: 72, name: "al-Jinn", ayahCount: 28 },
  { number: 73, name: "al-Muzzammil", ayahCount: 20 },
  { number: 74, name: "al-Muddaththir", ayahCount: 56 },
  { number: 75, name: "al-Qiyāmah", ayahCount: 40 },
  { number: 76, name: "al-Insān", ayahCount: 31 },
  { number: 77, name: "al-Mursalāt", ayahCount: 50 },
  { number: 78, name: "an-Nabaʾ", ayahCount: 40 },
  { number: 79, name: "an-Nāziʿāt", ayahCount: 46 },
  { number: 80, name: "ʿAbasa", ayahCount: 42 },
  { number: 81, name: "at-Takwīr", ayahCount: 29 },
  { number: 82, name: "al-Infiṭār", ayahCount: 19 },
  { number: 83, name: "al-Muṭaffifīn", ayahCount: 36 },
  { number: 84, name: "al-Inshiqāq", ayahCount: 25 },
  { number: 85, name: "al-Burūj", ayahCount: 22 },
  { number: 86, name: "aṭ-Ṭāriq", ayahCount: 17 },
  { number: 87, name: "al-Aʿlā", ayahCount: 19 },
  { number: 88, name: "al-Ghāshiyah", ayahCount: 26 },
  { number: 89, name: "al-Fajr", ayahCount: 30 },
  { number: 90, name: "al-Balad", ayahCount: 20 },
  { number: 91, name: "ash-Shams", ayahCount: 15 },
  { number: 92, name: "al-Layl", ayahCount: 21 },
  { number: 93, name: "aḍ-Ḍuḥā", ayahCount: 11 },
  { number: 94, name: "ash-Sharḥ", ayahCount: 8 },
  { number: 95, name: "at-Tīn", ayahCount: 8 },
  { number: 96, name: "al-ʿAlaq", ayahCount: 19 },
  { number: 97, name: "al-Qadr", ayahCount: 5 },
  { number: 98, name: "al-Bayyinah", ayahCount: 8 },
  { number: 99, name: "az-Zalzalah", ayahCount: 8 },
  { number: 100, name: "al-ʿĀdiyāt", ayahCount: 11 },
  { number: 101, name: "al-Qāriʿah", ayahCount: 11 },
  { number: 102, name: "at-Takāthur", ayahCount: 8 },
  { number: 103, name: "al-ʿAṣr", ayahCount: 3 },
  { number: 104, name: "al-Humazah", ayahCount: 9 },
  { number: 105, name: "al-Fīl", ayahCount: 5 },
  { number: 106, name: "Quraysh", ayahCount: 4 },
  { number: 107, name: "al-Māʿūn", ayahCount: 7 },
  { number: 108, name: "al-Kawthar", ayahCount: 3 },
  { number: 109, name: "al-Kāfirūn", ayahCount: 6 },
  { number: 110, name: "an-Naṣr", ayahCount: 3 },
  { number: 111, name: "al-Masad", ayahCount: 5 },
  { number: 112, name: "al-Ikhlāṣ", ayahCount: 4 },
  { number: 113, name: "al-Falaq", ayahCount: 5 },
  { number: 114, name: "an-Nās", ayahCount: 6 },
];

const BY_NUMBER = new Map<number, SurahRefMeta>(
  ALL_SURAHS.map((s) => [s.number, s]),
);

function normalizeSurahToken(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ʿʾ'’`-]/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

const NAME_TO_NUMBER = new Map<string, number>();
for (const s of ALL_SURAHS) {
  const full = normalizeSurahToken(s.name);
  NAME_TO_NUMBER.set(full, s.number);
  // Also allow without leading Arabic definite article ("al-", "an-", "ar-", "as-", "ash-", "at-", "az-", "ad-", "adh-")
  const bare = normalizeSurahToken(
    s.name.replace(/^(al|an|ar|as|ash|at|az|ad|adh|aṣ|aṭ|aḍ)-/i, ""),
  );
  if (bare && bare.length >= 3 && !NAME_TO_NUMBER.has(bare)) {
    NAME_TO_NUMBER.set(bare, s.number);
  }
  // Allow trailing "a" instead of "ah" (e.g. "fatiha", "baqara", "tawba", "qiyama")
  if (bare.endsWith("ah") && bare.length >= 4) {
    const noH = bare.slice(0, -1);
    if (!NAME_TO_NUMBER.has(noH)) NAME_TO_NUMBER.set(noH, s.number);
  }
  if (full.endsWith("ah") && full.length >= 5) {
    const noH = full.slice(0, -1);
    if (!NAME_TO_NUMBER.has(noH)) NAME_TO_NUMBER.set(noH, s.number);
  }
}

export function getSurahMeta(surahNumber: number): SurahRefMeta | undefined {
  return BY_NUMBER.get(surahNumber);
}

export interface ParsedAyahRef {
  surah: number;
  ayah: number;
  surahName: string;
}

export function parseAyahReference(rawQuery: string): ParsedAyahRef | null {
  const q = rawQuery.trim();
  if (!q) return null;

  // Numeric: "80:33", "80 33", "80.33"
  const numMatch = q.match(/^(\d{1,3})\s*[:.\s]\s*(\d{1,3})$/);
  if (numMatch) {
    const surah = Number(numMatch[1]);
    const ayah = Number(numMatch[2]);
    const meta = BY_NUMBER.get(surah);
    if (meta && ayah >= 1 && ayah <= meta.ayahCount) {
      return { surah, ayah, surahName: meta.name };
    }
    return null;
  }

  // Named: "abasa 33", "ʿAbasa 33", "surat abasa 33", "al-baqarah 255", "baqarah:255"
  const nameMatch = q.match(
    /^(?:s[uū]ra(?:h|t)?\s+)?([a-zA-Z\u00C0-\u024F\u1E00-\u1EFFʿʾ'’`\-\s]+?)\s*[:.\s]\s*(\d{1,3})$/i,
  );
  if (nameMatch) {
    const token = normalizeSurahToken(nameMatch[1]);
    const ayah = Number(nameMatch[2]);
    const surah = NAME_TO_NUMBER.get(token);
    if (surah) {
      const meta = BY_NUMBER.get(surah);
      if (meta && ayah >= 1 && ayah <= meta.ayahCount) {
        return { surah, ayah, surahName: meta.name };
      }
    }
  }

  return null;
}
