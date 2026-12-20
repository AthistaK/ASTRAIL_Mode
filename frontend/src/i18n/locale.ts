import en from "../locales/en/translation.json";
import ta from "../locales/ta/translation.json";
import hi from "../locales/hi/translation.json";
import te from "../locales/te/translation.json";
import type { LanguageCode } from "../types/v2";

export type LocaleBundle = typeof en;

export const LOCALES: Record<LanguageCode, LocaleBundle> = {
  en,
  ta,
  hi,
  te,
};

/**
 * Retrieve the complete strongly typed translation bundle for the active language.
 * Falls back to English only if an unexpected language code is passed.
 */
export function getLocale(lang: LanguageCode): LocaleBundle {
  return LOCALES[lang] || LOCALES.en;
}

/**
 * Replace `{{var}}` placeholders cleanly in localized strings.
 */
export function interpolate(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : `{{${key}}}`
  );
}

/**
 * Localize common dynamic backend risk level tags cleanly without mutating event data.
 */
export function localizeRiskLevel(
  lang: LanguageCode,
  level: "LOW" | "MODERATE" | "HIGH" | "CRITICAL"
): string {
  const c = getLocale(lang).cmd;
  if (level === "LOW") return c.riskLOW;
  if (level === "MODERATE") return c.riskMODERATE;
  if (level === "HIGH") return c.riskHIGH;
  return c.riskCRITICAL;
}

/**
 * Localize backend-generated station progression status labels.
 */
export function localizeStationStatus(lang: LanguageCode, status: string): string {
  const c = getLocale(lang).cmd;
  const s = (status || "").toLowerCase();
  if (s === "completed") return c.done;
  if (s === "current") return c.current;
  if (s === "next") return c.next;
  if (s === "interchange") return c.transfer;
  return c.upcoming;
}
