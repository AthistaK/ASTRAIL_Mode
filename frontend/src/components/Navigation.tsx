import React from "react";
import { motion } from "framer-motion";
import {
  Compass,
  Route,
  Activity,
  LifeBuoy,
  Settings,
  CloudFog,
} from "lucide-react";
import type { LanguageCode, PageId } from "../types/journey";
import { TRANSLATIONS } from "../i18n/translations";

interface NavigationProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  passengerName: string;
  language: LanguageCode;
  dataSource: "backend" | "local";
}

const NAV_ITEMS: { id: PageId; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", icon: Compass },
  { id: "details", icon: Route },
  { id: "risk", icon: Activity },
  { id: "recovery", icon: LifeBuoy },
  { id: "settings", icon: Settings },
];

export const DesktopHeader: React.FC<NavigationProps> = ({
  activePage,
  onNavigate,
  passengerName,
  language,
}) => {
  const t = TRANSLATIONS[language];

  return (
    <header className="sticky top-0 z-40 w-full px-4 pt-3 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 rounded-2xl glass-card px-4 py-2.5 sm:px-5">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate("overview")}
          className="flex items-center gap-3 text-left focus:outline-none group"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#102B50] to-[#3478F6] text-white shadow-sm transition-transform group-hover:scale-105">
            <CloudFog className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-extrabold tracking-wide text-[#102B50] sm:text-base">
              {t.brand}
            </div>
            <div className="text-[11px] font-medium text-[#102B50]/60 hidden sm:block">
              {t.tagline}
            </div>
          </div>
        </button>

        {/* Center Compact Desktop Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1 rounded-xl bg-[#EAF2FF]/70 p-1 border border-white/80"
        >
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className={`relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? "text-[#102B50]"
                    : "text-[#102B50]/60 hover:text-[#102B50]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-nav-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-white shadow-sm"
                  />
                )}
                <Icon className={`relative z-10 h-4 w-4 ${active ? "text-[#3478F6]" : ""}`} />
                <span className="relative z-10">{t.nav[id]}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Side Greeting */}
        <div className="flex items-center gap-3">
          <div className="hidden lg:flex items-center gap-1.5 rounded-full bg-[#FEF5E6] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#9A5E04] border border-[#F4A623]/25">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F4A623]" />
            DEMO
          </div>
          <div className="text-right">
            <div className="text-xs font-medium text-[#102B50]/60 sm:text-sm">
              {t.greetingPrefix},{" "}
              <span className="font-bold text-[#102B50]">{passengerName}!</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export const MobileBottomNav: React.FC<{
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  language: LanguageCode;
}> = ({ activePage, onNavigate, language }) => {
  const t = TRANSLATIONS[language];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden px-3 pb-3 pt-1"
    >
      <div className="mx-auto flex max-w-md items-center justify-around rounded-2xl glass-card px-1.5 py-2 shadow-glass-hover">
        {NAV_ITEMS.map(({ id, icon: Icon }) => {
          const active = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`relative flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[10px] font-semibold transition-colors ${
                active ? "text-[#3478F6]" : "text-[#102B50]/55"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-[#EAF2FF]"
                />
              )}
              <Icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{t.nav[id]}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
