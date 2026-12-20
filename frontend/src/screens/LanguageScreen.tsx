import React from "react";
import { Check, Globe, Volume2 } from "lucide-react";
import type { LanguageCode } from "../types/v2";
import { LANGUAGE_OPTIONS, UI_TEXT } from "../i18n/translations";
import { speakText } from "../utils/speech";

interface LanguageScreenProps {
  language: LanguageCode;
  onSelect: (lang: LanguageCode) => void;
}

export const LanguageScreen: React.FC<LanguageScreenProps> = ({ language, onSelect }) => {
  const t = UI_TEXT[language];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#25234A] sm:text-3xl flex items-center gap-2.5">
          <Globe className="h-6 w-6 text-[#7053D6]" />
          {t.nav.language}
        </h1>
        <p className="mt-1 text-sm text-[#77758A]">
          Switch navigation, alerts, ASTRAIL AI replies, and spoken warnings across supported languages.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {LANGUAGE_OPTIONS.map((opt) => {
          const active = language === opt.code;
          const preview = UI_TEXT[opt.code].tagline;
          return (
            <div
              key={opt.code}
              className={`soft-card rounded-3xl p-5 transition-all ${
                active ? "ring-2 ring-[#7053D6] border-[#7053D6]" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(opt.code)}
                className="w-full text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xl font-extrabold text-[#25234A]">{opt.nativeLabel}</span>
                  {active && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#7053D6] text-white">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[#77758A]">
                  {opt.label} · {opt.regionHint}
                </div>
                <div className="mt-3 rounded-xl bg-[#F4F1FC] px-3 py-2 text-xs text-[#4D4B63]">
                  {preview}
                </div>
              </button>

              <button
                type="button"
                onClick={() => speakText(preview, opt.code)}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#7053D6] hover:underline"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Test Voice
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
