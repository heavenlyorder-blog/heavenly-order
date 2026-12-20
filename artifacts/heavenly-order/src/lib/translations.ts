export const DEFAULT_TRANSLATION_ID = 20;
export const TRANSLATION_STORAGE_KEY = "ho_translation_id";

export interface TranslationOption {
  id: number;
  name: string;
}

export const TRANSLATION_OPTIONS: readonly TranslationOption[] = [
  { id: 20, name: "Sahih International" },
  { id: 85, name: "M.A.S. Abdel Haleem" },
  { id: 84, name: "Mufti Taqi Usmani" },
];

export function isSupportedTranslationId(id: number): boolean {
  return TRANSLATION_OPTIONS.some((option) => option.id === id);
}

export function readStoredTranslationId(): number {
  try {
    const raw = window.localStorage.getItem(TRANSLATION_STORAGE_KEY);
    if (!raw) return DEFAULT_TRANSLATION_ID;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && isSupportedTranslationId(parsed)
      ? parsed
      : DEFAULT_TRANSLATION_ID;
  } catch {
    return DEFAULT_TRANSLATION_ID;
  }
}

export function writeStoredTranslationId(id: number): void {
  try {
    window.localStorage.setItem(
      TRANSLATION_STORAGE_KEY,
      String(isSupportedTranslationId(id) ? id : DEFAULT_TRANSLATION_ID),
    );
  } catch {
    // Ignore storage errors in private browsing.
  }
}
