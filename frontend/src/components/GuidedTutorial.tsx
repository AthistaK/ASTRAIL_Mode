import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Info, Volume2, X } from "lucide-react";
import type { LanguageCode, ScreenId } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";
import { speakText, stopSpeech } from "../utils/speech";

interface GuidedTutorialProps {
  open: boolean;
  language: LanguageCode;
  onNavigate: (s: ScreenId) => void;
  onFinish: (completed: boolean) => void;
}

const STEP_TARGETS: Array<{ selector: string; screen?: ScreenId }> = [
  { selector: '[data-tour="nav-journey"]', screen: "dashboard" },
  { selector: '[data-tour="route-view"]', screen: "dashboard" },
  { selector: '[data-tour="connection-status"]', screen: "dashboard" },
  { selector: '[data-tour="fog-ai-fab"]' },
  { selector: '[data-tour="nav-notifications"]' },
  { selector: '[data-tour="nav-settings"]' },
];

export const GuidedTutorial: React.FC<GuidedTutorialProps> = ({
  open,
  language,
  onNavigate,
  onFinish,
}) => {
  const t = UI_TEXT[language];
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [cardSize, setCardSize] = useState({ width: 340, height: 220 });
  const [voiceWarning, setVoiceWarning] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const steps = t.tutorial.steps;
  const current = steps[stepIdx];
  const targetMeta = STEP_TARGETS[stepIdx];

  useEffect(() => {
    setVoiceWarning(null);
    stopSpeech();
  }, [stepIdx, language, open]);

  useEffect(() => {
    if (!open) {
      stopSpeech();
      setStepIdx(0);
      setTargetRect(null);
      return;
    }
    if (targetMeta?.screen) {
      onNavigate(targetMeta.screen);
    }

    const measure = () => {
      const el = document.querySelector(targetMeta.selector) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setTargetRect(r);
          return;
        }
      }
      setTargetRect(null);
    };

    const timer = window.setTimeout(measure, 150);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, stepIdx, targetMeta, onNavigate]);

  useLayoutEffect(() => {
    if (cardRef.current) {
      const r = cardRef.current.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setCardSize({ width: r.width, height: r.height });
      }
    }
  }, [open, stepIdx, language, voiceWarning]);

  // Clean up speech on unmount
  useEffect(() => () => stopSpeech(), []);

  if (!open || !current) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 720;
  const pad = 12;
  const margin = 14;
  const cardW = Math.min(350, vw - pad * 2);

  let top = vh - cardSize.height - 24;
  let left = Math.max(pad, Math.min(vw - cardW - pad, (vw - cardW) / 2));

  if (targetRect) {
    const spaceBelow = vh - targetRect.bottom - margin;
    const spaceAbove = targetRect.top - margin;
    const spaceLeft = targetRect.left - margin;
    const spaceRight = vw - targetRect.right - margin;

    if (spaceBelow >= cardSize.height + pad) {
      top = targetRect.bottom + margin;
      left = Math.max(pad, Math.min(vw - cardW - pad, targetRect.left + targetRect.width / 2 - cardW / 2));
    } else if (spaceAbove >= cardSize.height + pad) {
      top = Math.max(pad, targetRect.top - cardSize.height - margin);
      left = Math.max(pad, Math.min(vw - cardW - pad, targetRect.left + targetRect.width / 2 - cardW / 2));
    } else if (spaceLeft >= cardW + pad) {
      left = targetRect.left - cardW - margin;
      top = Math.max(pad, Math.min(vh - cardSize.height - pad, targetRect.top + targetRect.height / 2 - cardSize.height / 2));
    } else if (spaceRight >= cardW + pad) {
      left = targetRect.right + margin;
      top = Math.max(pad, Math.min(vh - cardSize.height - pad, targetRect.top + targetRect.height / 2 - cardSize.height / 2));
    } else {
      left = pad;
      top = Math.max(pad, vh - cardSize.height - pad);
    }
  }

  const progress = Math.round(((stepIdx + 1) / steps.length) * 100);
  const progressText = t.tutorial.progressLabel
    .replace("{current}", String(stepIdx + 1))
    .replace("{total}", String(steps.length));

  const handleClose = (completed: boolean) => {
    stopSpeech();
    setVoiceWarning(null);
    onFinish(completed);
  };

  const handleListen = () => {
    setVoiceWarning(null);
    const result = speakText(`${current.title}. ${current.body}`, language);
    if (!result.ok) {
      setVoiceWarning(t.tutorial.voiceUnavailable);
    }
  };

  return (
    <>
      {/* Subtle Indigo/Royal Violet ring highlighting ONLY the active control */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[55] rounded-xl border-[3px] border-[#7053D6] transition-all duration-200"
          style={{
            top: Math.max(2, targetRect.top - 5),
            left: Math.max(2, targetRect.left - 5),
            width: Math.min(vw - 4, targetRect.width + 10),
            height: Math.min(vh - 4, targetRect.height + 10),
            boxShadow: "0 0 0 5px rgba(112, 83, 214, 0.16)",
          }}
        />
      )}

      {/* Compact Non-Intrusive Glass Instruction Panel */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-label={current.title}
        style={{ top, left, width: cardW }}
        className="fixed z-[56] rounded-2xl border border-[#DDD6F3] bg-white/95 p-4 backdrop-blur-xl shadow-[0_18px_42px_-14px_rgba(37,35,74,0.22)] transition-all duration-200"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#F4F1FC] border border-[#E8E4F3] px-2.5 py-0.5 text-[11px] font-bold text-[#5740B5]">
            {t.tutorial.badge} · {progressText}
          </span>
          <button
            type="button"
            onClick={() => handleClose(false)}
            aria-label={t.tutorial.close}
            title={t.tutorial.close}
            className="rounded-lg p-1 text-[#77758A] hover:bg-[#F4F1FC] hover:text-[#25234A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE8FA]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#7053D6] to-[#5740B5] transition-all duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>

        <h2 className="mt-3 text-base font-extrabold text-[#25234A]">{current.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-[#4D4B63]">{current.body}</p>

        {voiceWarning && (
          <div className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-[#F3D5A3] bg-[#FEF4E5] px-2.5 py-2 text-[11px] font-medium text-[#8A5408]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{voiceWarning}</span>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleListen}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F1FC] px-2.5 py-1.5 text-xs font-bold text-[#5740B5] hover:bg-[#EAE8FA]"
          >
            <Volume2 className="h-3.5 w-3.5" />
            {t.tutorial.listen}
          </button>

          <button
            type="button"
            onClick={() => handleClose(false)}
            className="text-xs font-semibold text-[#77758A] hover:text-[#25234A]"
          >
            {t.tutorial.skip}
          </button>
        </div>

        <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#E8E4F3] pt-3">
          {stepIdx > 0 && (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i - 1)}
              className="rounded-lg border border-[#E8E4F3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#25234A] hover:bg-[#F4F1FC]"
            >
              {t.tutorial.back}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (stepIdx < steps.length - 1) setStepIdx((i) => i + 1);
              else handleClose(true);
            }}
            className="rounded-lg bg-[#7053D6] px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#5740B5]"
          >
            {stepIdx < steps.length - 1 ? t.tutorial.next : t.tutorial.finish}
          </button>
        </div>
      </div>
    </>
  );
};
