import React, { Suspense, lazy, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  BellRing,
  Compass,
  Globe,
  Layers,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import type { LanguageCode } from "../types/v2";
import { LANGUAGE_OPTIONS } from "../i18n/translations";
import { getLocale } from "../i18n/locale";
import { AstrailMark } from "../components/AstrailMark";

const LandingHero3D = lazy(() => import("../components/LandingHero3D"));

interface LandingScreenProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onStartAuth: () => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  language,
  onLanguageChange,
  onStartAuth,
}) => {
  const loc = getLocale(language);
  const ui = loc.landing;
  const [overlay, setOverlay] = useState<"features" | "about" | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOverlay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay]);

  const featureItems = [
    { icon: ShieldCheck, title: ui.featProtectionTitle, desc: ui.featProtectionDesc },
    { icon: Layers, title: ui.featTwinTitle, desc: ui.featTwinDesc },
    { icon: BellRing, title: ui.featAlertsTitle, desc: ui.featAlertsDesc },
    { icon: ArrowRightLeft, title: ui.featPlatformTitle, desc: ui.featPlatformDesc },
    { icon: Compass, title: ui.featRecoveryTitle, desc: ui.featRecoveryDesc },
  ];

  return (
    <div className="relative h-screen min-h-[580px] w-full overflow-hidden bg-gradient-to-b from-[#98B8DE] via-[#D8E7F4] to-[#EFE8F4]">
      {/* Full-Viewport Interactive 3D Railway Scene */}
      <Suspense
        fallback={
          <div className="absolute inset-0 bg-gradient-to-b from-[#98B8DE] via-[#D8E7F4] to-[#EFE8F4]" />
        }
      >
        <LandingHero3D />
      </Suspense>

      {/* Subtle Readability Gradient Scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1E1B3A]/35 via-transparent to-[#1B1836]/62"
      />

      {/* Minimal Top Navigation */}
      <header className="relative z-30 mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8">
        <button
          type="button"
          onClick={() => setOverlay(null)}
          className="flex items-center gap-2.5"
        >
          <AstrailMark className="h-9 w-9 shadow-sm" />
          <span className="text-sm font-extrabold tracking-widest text-white drop-shadow-sm">
            {loc.brand}
          </span>
        </button>

        <nav aria-label="Landing navigation" className="hidden sm:flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOverlay(null)}
            className="rounded-lg px-3.5 py-2 text-sm font-semibold text-white/95 hover:bg-white/15 transition-colors"
          >
            {ui.home}
          </button>
          <button
            type="button"
            onClick={() => setOverlay(overlay === "features" ? null : "features")}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              overlay === "features"
                ? "bg-white/25 text-white"
                : "text-white/90 hover:bg-white/15 hover:text-white"
            }`}
          >
            {ui.features}
          </button>
          <button
            type="button"
            onClick={() => setOverlay(overlay === "about" ? null : "about")}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              overlay === "about"
                ? "bg-white/25 text-white"
                : "text-white/90 hover:bg-white/15 hover:text-white"
            }`}
          >
            {ui.about}
          </button>

          <div className="relative ml-1 flex items-center">
            <Globe className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-white/85" />
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="cursor-pointer rounded-lg border border-white/30 bg-[#1F1D3D]/40 py-1.5 pl-8 pr-2 text-xs font-semibold text-white backdrop-blur-md focus:border-[#7053D6] focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code} className="text-[#25234A]">
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onStartAuth}
            className="ml-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#25234A] shadow-sm hover:bg-[#F4F1FC] transition-colors"
          >
            {ui.getStarted}
          </button>
        </nav>

        <div className="flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onClick={onStartAuth}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#25234A]"
          >
            {ui.getStarted}
          </button>
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileMenu((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/30 bg-[#1F1D3D]/35 text-white backdrop-blur-md"
          >
            {mobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Compact Mobile Menu */}
      {mobileMenu && (
        <div className="absolute top-16 left-4 right-4 z-40 rounded-2xl border border-[#D8D2EC] bg-white p-3 shadow-2xl sm:hidden">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => {
                setOverlay(null);
                setMobileMenu(false);
              }}
              className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#25234A] hover:bg-[#F4F1FC]"
            >
              {ui.home}
            </button>
            <button
              type="button"
              onClick={() => {
                setOverlay("features");
                setMobileMenu(false);
              }}
              className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#25234A] hover:bg-[#F4F1FC]"
            >
              {ui.features}
            </button>
            <button
              type="button"
              onClick={() => {
                setOverlay("about");
                setMobileMenu(false);
              }}
              className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#25234A] hover:bg-[#F4F1FC]"
            >
              {ui.about}
            </button>
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="mt-1 rounded-lg border border-[#D8D2EC] bg-[#F8F6FE] px-3 py-2 text-xs font-semibold text-[#25234A]"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Main Single-Viewport Hero Content */}
      <main className="relative z-10 mx-auto flex h-[calc(100%-64px)] max-w-[1440px] flex-col justify-end px-5 pb-10 sm:px-8 sm:pb-14">
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <h1 className="text-4xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-5xl lg:text-6xl lg:leading-[1.08]">
              {ui.heroTitle}
            </h1>
            <p className="mt-3.5 max-w-lg text-sm font-medium leading-relaxed text-white/95 drop-shadow sm:text-base">
              {ui.heroDesc}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartAuth}
                className="inline-flex items-center gap-2 rounded-xl bg-[#7053D6] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#25234A]/25 hover:bg-[#5740B5] transition-all hover:-translate-y-0.5"
              >
                {ui.getStarted}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOverlay("features")}
                className="inline-flex items-center gap-2 rounded-xl border border-white/50 bg-[#1F1D3D]/35 px-6 py-3 text-sm font-bold text-white backdrop-blur-md hover:bg-[#1F1D3D]/55 transition-colors"
              >
                {ui.explore}
              </button>
            </div>
          </div>

          <div className="hidden lg:block rounded-full border border-white/25 bg-[#1F1D3D]/35 px-4 py-1.5 text-[11px] font-semibold tracking-wider text-white backdrop-blur-md">
            {ui.taglineShort}
          </div>
        </div>
      </main>

      {/* Solid Opaque, High-Contrast Features / About Modal (background blurred, modal crisp & sharp!) */}
      {overlay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-modal-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#181632]/55 p-4 backdrop-blur-sm"
          onClick={() => setOverlay(null)}
        >
          <div
            className="relative flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-[#D8D2EC] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#E8E4F3] px-6 py-5 sm:px-7">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#5740B5]">
                  {overlay === "features" ? ui.featuresEyebrow : ui.aboutEyebrow}
                </span>
                <h2
                  id="landing-modal-title"
                  className="mt-1.5 text-xl font-extrabold leading-snug text-[#1F1C3D] sm:text-2xl"
                >
                  {overlay === "features" ? ui.featuresHeading : ui.aboutHeading}
                </h2>
              </div>
              <button
                type="button"
                aria-label={ui.close}
                onClick={() => setOverlay(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E8E4F3] bg-[#F8F6FE] text-[#25234A] hover:bg-[#EAE8FA] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-7">
              {overlay === "features" ? (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {featureItems.map(({ icon: Icon, title, desc }) => (
                    <div
                      key={title}
                      className="flex items-start gap-3.5 rounded-xl border border-[#E2DDF3] bg-[#FAF9FD] p-4"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAE8FA] text-[#5740B5]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="space-y-1">
                        <div className="text-sm font-extrabold text-[#1F1C3D]">{title}</div>
                        <p className="text-xs leading-relaxed text-[#3E3A57]">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4 text-sm leading-relaxed text-[#2F2B47]">
                  <p className="font-medium">{ui.aboutBody1}</p>
                  <p className="rounded-xl border border-[#E2DDF3] bg-[#FAF9FD] p-4 text-xs leading-relaxed text-[#43405E]">
                    {ui.aboutBody2}
                  </p>
                </div>
              )}
            </div>

            {/* Distinct Footer */}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E8E4F3] bg-[#FAF9FD] px-6 py-4 rounded-b-2xl sm:px-7">
              <button
                type="button"
                onClick={() => setOverlay(null)}
                className="rounded-xl border border-[#CFC8E6] bg-white px-5 py-2.5 text-xs font-bold text-[#25234A] hover:bg-[#F4F1FC] transition-colors"
              >
                {ui.close}
              </button>
              <button
                type="button"
                onClick={onStartAuth}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7053D6] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#5740B5] transition-colors"
              >
                {ui.getStarted}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
