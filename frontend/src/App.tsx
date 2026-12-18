import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type {
  JourneyResponse,
  PageId,
  ToastMessage,
  UserSettings,
} from "./types/journey";
import {
  DEFAULT_DELAY_MINUTES,
  buildLocalJourney,
} from "./services/demoData";
import {
  fetchJourney,
  resetJourneyApi,
  simulateDelayApi,
  updateSettingsApi,
} from "./services/api";
import { DesktopHeader, MobileBottomNav } from "./components/Navigation";
import { ToastContainer } from "./components/ToastContainer";
import { OverviewPage } from "./pages/OverviewPage";
import { DetailsPage } from "./pages/DetailsPage";
import { RiskPage } from "./pages/RiskPage";
import { RecoveryPage } from "./pages/RecoveryPage";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  const [activePage, setActivePage] = useState<PageId>("overview");
  const [journey, setJourney] = useState<JourneyResponse>(() =>
    buildLocalJourney(DEFAULT_DELAY_MINUTES)
  );
  const [dataSource, setDataSource] = useState<"backend" | "local">("local");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const debounceRef = useRef<number | null>(null);

  const pushToast = useCallback(
    (title: string, description: string, tone: ToastMessage["tone"] = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load initial journey from FastAPI backend if running, else local demo service
  useEffect(() => {
    let cancelled = false;
    fetchJourney().then(({ journey: loaded, source }) => {
      if (cancelled) return;
      setJourney(loaded);
      setDataSource(source);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Smooth slider handler: update UI instantaneously, persist via API debounced
  const handleDelayChange = useCallback(
    (delayMinutes: number) => {
      const clamped = Math.max(0, Math.min(120, Math.round(delayMinutes)));
      const prevRisk = journey.risk.risk_level;
      const optimistic = buildLocalJourney(clamped, journey.settings);
      setJourney(optimistic);

      if (
        journey.settings.notifications_enabled &&
        journey.settings.risk_alerts &&
        optimistic.risk.risk_level !== prevRisk
      ) {
        pushToast(
          `Risk updated: ${optimistic.risk.label}`,
          `Remaining Chennai transfer buffer is now ${optimistic.risk.remaining_buffer_minutes} min.`,
          optimistic.risk.risk_level === "HIGH"
            ? "danger"
            : optimistic.risk.risk_level === "MEDIUM"
              ? "warning"
              : "success"
        );
      }

      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(async () => {
        const res = await simulateDelayApi({ delay_minutes: clamped });
        setJourney(res.journey);
        setDataSource(res.source);
      }, 180);
    },
    [journey.risk.risk_level, journey.settings, pushToast]
  );

  // Quick "Simulate Delay" button (+15 min)
  const handleSimulateDelay = useCallback(async () => {
    const nextDelay =
      journey.risk.delay_minutes < 120
        ? Math.min(120, journey.risk.delay_minutes + 15)
        : DEFAULT_DELAY_MINUTES;

    const optimistic = buildLocalJourney(nextDelay, journey.settings);
    setJourney(optimistic);

    if (journey.settings.notifications_enabled) {
      pushToast(
        nextDelay === DEFAULT_DELAY_MINUTES
          ? "Simulation looped to +40 min"
          : `Delay increased to +${nextDelay} min`,
        `${optimistic.risk.label} — ${optimistic.risk.remaining_buffer_minutes} min buffer at Chennai.`,
        optimistic.risk.risk_level === "HIGH"
          ? "danger"
          : optimistic.risk.risk_level === "MEDIUM"
            ? "warning"
            : "success"
      );
    }

    const res = await simulateDelayApi({ delay_minutes: nextDelay });
    setJourney(res.journey);
    setDataSource(res.source);
  }, [journey.risk.delay_minutes, journey.settings, pushToast]);

  const handleResetJourney = useCallback(async () => {
    const res = await resetJourneyApi();
    setJourney(res.journey);
    setDataSource(res.source);
    pushToast(
      "Demo journey reset",
      "Restored to +40 min delay (ETA 8:40 PM, 10 min buffer).",
      "info"
    );
  }, [pushToast]);

  const handleSaveSettings = useCallback(
    async (updates: Partial<UserSettings>) => {
      const merged: UserSettings = { ...journey.settings, ...updates };
      setJourney((prev) => ({
        ...prev,
        passenger_name: merged.passenger_name,
        settings: merged,
      }));
      const res = await updateSettingsApi(updates);
      setJourney(res.journey);
      setDataSource(res.source);
    },
    [journey.settings]
  );

  const handleTestNotification = useCallback(() => {
    pushToast(
      "Connection Alert Preview",
      `Train ${journey.first_train.train_number} estimated at Chennai by ${journey.first_train.estimated_arrival}. Remaining buffer: ${journey.risk.remaining_buffer_minutes} min.`,
      journey.risk.risk_level === "HIGH"
        ? "danger"
        : journey.risk.risk_level === "MEDIUM"
          ? "warning"
          : "success"
    );
  }, [journey, pushToast]);

  const handleNavigate = useCallback((page: PageId) => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <DesktopHeader
        activePage={activePage}
        onNavigate={handleNavigate}
        passengerName={journey.passenger_name}
        language={journey.settings.language}
        dataSource={dataSource}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-12 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activePage}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            {activePage === "overview" && (
              <OverviewPage
                journey={journey}
                onNavigate={handleNavigate}
                onSimulateDelay={handleSimulateDelay}
              />
            )}
            {activePage === "details" && (
              <DetailsPage journey={journey} onNavigate={handleNavigate} />
            )}
            {activePage === "risk" && (
              <RiskPage
                journey={journey}
                onDelayChange={handleDelayChange}
                onReset={handleResetJourney}
                onNavigate={handleNavigate}
              />
            )}
            {activePage === "recovery" && <RecoveryPage journey={journey} />}
            {activePage === "settings" && (
              <SettingsPage
                journey={journey}
                dataSource={dataSource}
                onSaveSettings={handleSaveSettings}
                onResetJourney={handleResetJourney}
                onTestNotification={handleTestNotification}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Clean Minimal Footer with Required Demo Label */}
      <footer className="hidden md:block border-t border-[#DCE8FA]/70 bg-white/40 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-6 py-4 text-xs text-[#102B50]/55 lg:px-8">
          <span className="font-semibold tracking-wide text-[#9A5E04]">
            {journey.data_label}
          </span>
          <span>
            FOG MODE · Single-passenger prototype · Fictional timings & train names
          </span>
        </div>
      </footer>

      <MobileBottomNav
        activePage={activePage}
        onNavigate={handleNavigate}
        language={journey.settings.language}
      />
    </div>
  );
}
