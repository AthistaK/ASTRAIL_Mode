import React, { useState } from "react";
import {
  Bell,
  Globe,
  LayoutDashboard,
  Menu,
  Settings,
  Ticket,
  TrainFront,
  X,
} from "lucide-react";
import type { LanguageCode, ScreenId } from "../types/v2";
import { LANGUAGE_OPTIONS } from "../i18n/translations";
import { getLocale } from "../i18n/locale";
import { AstrailMark } from "./AstrailMark";

interface AppShellProps {
  activeScreen: ScreenId;
  onNavigate: (s: ScreenId) => void;
  onReplayTutorial?: () => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  userName: string;
  unreadCount: number;
  isOffline: boolean;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeScreen,
  onNavigate,
  language,
  onLanguageChange,
  userName,
  unreadCount,
  children,
}) => {
  const loc = getLocale(language);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const hideChrome =
    activeScreen === "landing" || activeScreen === "auth" || activeScreen === "onboarding";

  if (hideChrome) {
    return <main className="min-h-screen">{children}</main>;
  }

  // Minimal, clean horizontal top navigation (fully localized in EN/TA/HI/TE)
  const navItems: Array<{
    id: ScreenId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "dashboard", label: loc.nav.overview, icon: LayoutDashboard },
    { id: "upload", label: loc.nav.myJourney, icon: Ticket },
    { id: "timeline", label: loc.nav.trainStatus, icon: TrainFront },
    { id: "notifications", label: loc.nav.notifications, icon: Bell, badge: unreadCount },
    { id: "profile", label: loc.nav.settings, icon: Settings },
  ];

  const isActive = (id: ScreenId) => {
    if (id === "profile" && activeScreen === "language") return true;
    if (id === "upload" && activeScreen === "confirm") return true;
    return activeScreen === id;
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <header className="sticky top-0 z-40 glass-nav">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E4F3] bg-white text-[#25234A] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              className="flex items-center gap-2"
            >
              <AstrailMark className="h-8 w-8" />
              <span className="text-sm font-extrabold tracking-widest text-[#25234A]">
                {loc.brand}
              </span>
            </button>
          </div>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {navItems.map(({ id, label, icon: Icon, badge }) => {
              const active = isActive(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  className={`flex whitespace-nowrap items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-[#F4F1FC] text-[#5740B5]"
                      : "text-[#575570] hover:bg-[#F4F1FC]/60 hover:text-[#25234A]"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-[#7053D6]" : ""}`} />
                  <span>{label}</span>
                  {badge !== undefined && badge > 0 && (
                    <span className="ml-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D94452] px-1 text-[10px] font-bold text-white">
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="relative flex items-center">
              <Globe className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#77758A]" />
              <select
                aria-label="Select language"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
                className="rounded-lg border border-[#E8E4F3] bg-[#F4F1FC] py-1.5 pl-7 pr-2 text-xs font-semibold text-[#25234A] focus:border-[#7053D6] focus:outline-none cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("profile")}
              className="hidden sm:inline-flex rounded-lg px-2 py-1 text-xs font-semibold text-[#575570] hover:bg-[#F4F1FC] hover:text-[#25234A] max-w-[120px] truncate"
            >
              {userName}
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#25234A]/30" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 flex h-full w-64 max-w-[82vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E8E4F3] px-4 py-3.5">
              <span className="text-sm font-extrabold tracking-widest text-[#25234A]">{loc.brand}</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-1 text-[#77758A]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1 p-3">
              {navItems.map(({ id, label, icon: Icon, badge }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate(id);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                    isActive(id) ? "bg-[#F4F1FC] text-[#5740B5]" : "text-[#575570]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1 text-left">{label}</span>
                  {badge !== undefined && badge > 0 && (
                    <span className="rounded-full bg-[#D94452] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 min-w-0">
        {children}
      </main>
    </div>
  );
};
