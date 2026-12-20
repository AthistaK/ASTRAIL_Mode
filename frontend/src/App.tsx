import React, { useCallback, useEffect, useState } from "react";
import { Bot, X } from "lucide-react";
import type { AuthUser, LanguageCode, ScreenId, TrustedContact } from "./types/v2";
import type { DemoState } from "./types/demo";
import type { ToastMessage } from "./types/journey";
import { apiV2, getStoredToken, setStoredToken } from "./services/apiV2";
import { demoApi } from "./services/demoApi";
import { AppShell } from "./components/AppShell";
import { JourneyUpdatesModal } from "./components/JourneyUpdatesModal";
import { ToastContainer } from "./components/ToastContainer";
import { LandingScreen } from "./screens/LandingScreen";
import { AuthScreen } from "./screens/AuthScreen";
import { DemoOverviewScreen } from "./screens/DemoOverviewScreen";
import { TwoTicketScreen } from "./screens/TwoTicketScreen";
import { TrainStatusScreen } from "./screens/TrainStatusScreen";
import { DemoNotificationsScreen } from "./screens/DemoNotificationsScreen";
import { ChatScreen } from "./screens/ChatScreen";
import { LanguageScreen } from "./screens/LanguageScreen";
import { ProfileScreen } from "./screens/ProfileScreen";
import { buildFallbackDemoJourney } from "./services/apiV2";
import { getLocale } from "./i18n/locale";

const LANG_KEY = "fog_mode_v2_lang";

export default function App() {
  const [screen, setScreen] = useState<ScreenId>("landing");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [demo, setDemo] = useState<DemoState | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);

  const [language, setLanguage] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY) as LanguageCode | null;
      return saved && ["en", "ta", "hi", "te"].includes(saved) ? saved : "en";
    } catch {
      return "en";
    }
  });

  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [largeText, setLargeText] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [voiceAlerts, setVoiceAlerts] = useState(false);

  const pushToast = useCallback(
    (title: string, description: string, tone: ToastMessage["tone"] = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  useEffect(() => {
    document.documentElement.classList.toggle("a11y-large", largeText);
    document.documentElement.classList.toggle("a11y-contrast", highContrast);
  }, [largeText, highContrast]);

  // Keep HTML lang attribute & title synced with active language
  useEffect(() => {
    document.documentElement.lang = language;
    const loc = getLocale(language);
    document.title = `${loc.brand} — ${loc.tagline}`;
  }, [language]);

  const loadDemoState = useCallback(async () => {
    try {
      const state = await demoApi.getState();
      setDemo(state);
    } catch {
      // Backend offline
    }
  }, []);

  // Load demo state on mount & restore active session if present
  useEffect(() => {
    loadDemoState();
    const token = getStoredToken();
    if (!token) return;
    apiV2
      .getMe()
      .then(({ user: loaded }) => {
        setUser(loaded);
        setLanguage(loaded.preferred_language);
        setLargeText(loaded.accessibility_large_text);
        setHighContrast(loaded.accessibility_high_contrast);
        setVoiceAlerts(loaded.accessibility_voice_alerts);
        setScreen("dashboard");
      })
      .catch(() => setStoredToken(null));
  }, [loadDemoState]);

  // Periodically poll backend-driven simulation engine so train position, ETA & notifications stay synced
  useEffect(() => {
    if (screen !== "dashboard" && screen !== "timeline" && screen !== "notifications") return;
    if (demo?.mode === "LIVE") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadDemoState();
      }
    }, 1800);
    return () => window.clearInterval(timer);
  }, [screen, demo?.mode, loadDemoState]);

  const handleLanguageChange = async (next: LanguageCode) => {
    setLanguage(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
    if (user) {
      try {
        const { user: updated } = await apiV2.updateProfile({ preferred_language: next });
        setUser(updated);
      } catch {
        // ignore
      }
    }
  };

  const handleAuthenticated = async (authUser: AuthUser) => {
    setUser(authUser);
    setLanguage(authUser.preferred_language);
    setLargeText(authUser.accessibility_large_text);
    setHighContrast(authUser.accessibility_high_contrast);
    setVoiceAlerts(authUser.accessibility_voice_alerts);
    await loadDemoState();
    pushToast("Welcome", `Hello, ${authUser.full_name}!`, "success");
    setScreen("dashboard");
  };

  const handleLogout = async () => {
    try {
      await apiV2.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setAiOpen(false);
    setScreen("landing");
    pushToast("Signed out", "Your session has ended.", "info");
  };

  const fireBrowserNotification = (title: string, body: string) => {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(title, { body });
      } catch {
        // ignore
      }
    }
  };

  const handleProcessSms = async (text: string, channel: "SMS" | "EMAIL" = "SMS") => {
    setBusy(true);
    try {
      const res = await demoApi.processSms(text, channel);
      setDemo(res.state);
      const tone = res.state.risk.risk_level === "CRITICAL" ? "danger" : res.state.risk.risk_level === "HIGH" || res.state.risk.risk_level === "MODERATE" ? "warning" : "info";
      pushToast("Update Processed", res.summary, tone);
      fireBrowserNotification("ASTRAIL Alert", res.summary);
    } finally {
      setBusy(false);
    }
  };

  const handleSimControl = async (
    action: "start" | "pause" | "resume" | "restart" | "speed",
    speed?: 1 | 2 | 5
  ) => {
    try {
      let res;
      if (action === "start") res = await demoApi.startSimulation();
      else if (action === "pause") res = await demoApi.pauseSimulation();
      else if (action === "resume") res = await demoApi.resumeSimulation();
      else if (action === "restart") res = await demoApi.restartSimulation();
      else res = await demoApi.setSimulationSpeed(speed || 1);
      setDemo(res.state);
      pushToast("Journey Simulation", res.summary, "info");
    } catch (err) {
      pushToast("Simulation Error", err instanceof Error ? err.message : "Could not update simulation.", "danger");
    }
  };

  const handleTriggerEvent = async (
    action:
      | "delay_10"
      | "delay_20"
      | "delay_30"
      | "delay_45"
      | "platform_change"
      | "approaching_departure"
      | "cancel_connecting"
      | "reminder_1h"
      | "reminder_5m"
  ) => {
    setBusy(true);
    try {
      const res = await demoApi.triggerEvent(action);
      setDemo(res.state);
      const tone = res.state.risk.risk_level === "CRITICAL" ? "danger" : res.state.risk.risk_level === "HIGH" || res.state.risk.risk_level === "MODERATE" ? "warning" : "info";
      pushToast("Journey Event Applied", res.summary, tone);
      fireBrowserNotification("ASTRAIL Alert", res.summary);
    } catch (err) {
      pushToast("Error", err instanceof Error ? err.message : "Could not trigger event.", "danger");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const res = await demoApi.reset();
      setDemo(res.state);
      pushToast("Journey Reset", res.summary, "info");
    } finally {
      setBusy(false);
    }
  };

  const handleModeChange = async (mode: "DEMO" | "LIVE") => {
    setBusy(true);
    try {
      const res = await demoApi.setMode(mode);
      setDemo(res.state);
      if (mode === "LIVE") {
        pushToast("Live Feed Unavailable", "No authorized railway API provider is configured.", "warning");
      } else {
        pushToast("Simulated Feed Active", "Using simulated journey data for tracking and risk checks.", "info");
      }
    } finally {
      setBusy(false);
    }
  };

  // Bridge object for ASTRAIL AI chatbot context (safe non-PII summary!)
  const aiJourneyBridge = demo
    ? (() => {
        const j = buildFallbackDemoJourney(demo.source_train.delay_minutes ?? 0, 0, Boolean(demo.connecting_train.is_cancelled), demo.platform_transfer.estimated_walking_minutes);
        j.title = demo.journey_title;
        j.is_demo = demo.mode === "DEMO";
        j.data_source = "SIMULATED_DEMO";
        j.legs[0].train_number = demo.source_train.train_number;
        j.legs[0].train_name = demo.source_train.train_name;
        j.legs[0].origin = demo.source_train.origin;
        j.legs[0].destination = demo.source_train.destination;
        j.legs[0].estimated_arrival = demo.risk.predicted_source_arrival;
        j.legs[1].train_number = demo.connecting_train.train_number;
        j.legs[1].train_name = demo.connecting_train.train_name;
        j.legs[1].origin = demo.connecting_train.origin;
        j.legs[1].destination = demo.connecting_train.destination;
        if (j.primary_connection) {
          j.primary_connection.station = demo.source_train.destination;
          j.primary_connection.remaining_buffer_minutes = demo.risk.connection_buffer_minutes;
          j.primary_connection.status_label = demo.risk.risk_level;
          j.primary_connection.risk_level = demo.risk.risk_level === "LOW" ? "LOW" : demo.risk.risk_level === "MODERATE" ? "MEDIUM" : "HIGH";
          j.primary_connection.headline = demo.risk.reason;
          j.primary_connection.recommendation = demo.risk.recommended_action;
        }
        return j;
      })()
    : null;

  const activeScreen: ScreenId = !user && screen !== "landing" && screen !== "auth" ? "landing" : screen;
  const unreadCount = demo ? demo.notifications.filter((n) => !n.is_read).length : 0;

  return (
    <>
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <AppShell
        activeScreen={activeScreen}
        onNavigate={setScreen}
        language={language}
        onLanguageChange={handleLanguageChange}
        userName={user?.full_name || "Passenger"}
        unreadCount={unreadCount}
        isOffline={false}
      >
        {activeScreen === "landing" && (
          <LandingScreen
            language={language}
            onLanguageChange={handleLanguageChange}
            onStartAuth={() => setScreen("auth")}
          />
        )}

        {activeScreen === "auth" && (
          <AuthScreen
            language={language}
            onAuthenticated={handleAuthenticated}
            onBack={() => setScreen("landing")}
          />
        )}

        {activeScreen === "dashboard" && demo && (
          <DemoOverviewScreen
            demo={demo}
            language={language}
            busy={busy}
            onModeChange={handleModeChange}
            onProcessSms={handleProcessSms}
            onTriggerEvent={handleTriggerEvent}
            onReset={handleReset}
            onSimControl={handleSimControl}
            onGoToTickets={() => setScreen("upload")}
            onOpenTrainStatus={() => setScreen("timeline")}
          />
        )}

        {activeScreen === "dashboard" && !demo && (
          <div className="soft-card rounded-2xl p-8 text-center text-sm text-[#77758A]">
            {getLocale(language).dynamic.connectingBackend}
          </div>
        )}

        {activeScreen === "upload" && demo && (
          <TwoTicketScreen
            demo={demo}
            language={language}
            onJourneyUpdated={(nextState, msg) => {
              setDemo(nextState);
              pushToast("Journey Updated", msg, "success");
              setScreen("dashboard");
            }}
          />
        )}

        {activeScreen === "timeline" && demo && (
          <TrainStatusScreen
            demo={demo}
            language={language}
            onSimControl={handleSimControl}
            onOpenUpdates={() => setUpdatesOpen(true)}
          />
        )}

        {activeScreen === "notifications" && demo && (
          <DemoNotificationsScreen
            language={language}
            notifications={demo.notifications}
            scheduledReminders={demo.scheduled_notifications}
            smsProviderStatus={demo.sms_provider_status}
            onMarkRead={async (id) => {
              await demoApi.markNotificationRead(id);
              loadDemoState();
            }}
            onMarkAllRead={async () => {
              await demoApi.markAllRead();
              loadDemoState();
            }}
          />
        )}

        {activeScreen === "language" && (
          <LanguageScreen language={language} onSelect={handleLanguageChange} />
        )}

        {activeScreen === "profile" && (
          <ProfileScreen
            user={user}
            language={language}
            journey={aiJourneyBridge ?? buildFallbackDemoJourney(0, 0, false, 10)}
            offlineCachedAt={null}
            contacts={contacts}
            largeText={largeText}
            highContrast={highContrast}
            voiceAlerts={voiceAlerts}
            onToggleA11y={async (patch) => {
              const nextLarge = patch.largeText ?? largeText;
              const nextContrast = patch.highContrast ?? highContrast;
              const nextVoice = patch.voiceAlerts ?? voiceAlerts;
              setLargeText(nextLarge);
              setHighContrast(nextContrast);
              setVoiceAlerts(nextVoice);
              if (user) {
                await apiV2.updateProfile({
                  accessibility_large_text: nextLarge,
                  accessibility_high_contrast: nextContrast,
                  accessibility_voice_alerts: nextVoice,
                });
              }
            }}
            onSaveName={async (name) => {
              if (user) {
                const { user: updated } = await apiV2.updateProfile({ full_name: name });
                setUser(updated);
              }
            }}
            onAddContact={async (c) => {
              const res = await apiV2.addContact({ ...c, consent_given: true });
              setContacts((prev) => [res.contact, ...prev]);
            }}
            onDeleteContact={async (id) => {
              await apiV2.deleteContact(id);
              setContacts((prev) => prev.filter((x) => x.id !== id));
            }}
            onToggleShare={async () => {}}
            onNavigate={setScreen}
            onResetDemo={handleReset}
            onLogout={handleLogout}
          />
        )}
      </AppShell>

      {demo && (
        <JourneyUpdatesModal
          open={updatesOpen}
          onClose={() => setUpdatesOpen(false)}
          language={language}
          demo={demo}
          busy={busy}
          onModeChange={handleModeChange}
          onProcessSms={handleProcessSms}
          onTriggerEvent={handleTriggerEvent}
          onSimControl={handleSimControl}
          onReset={handleReset}
        />
      )}

      {/* Small Floating Bottom-Right ASTRAIL AI Symbol Icon */}
      {user && activeScreen !== "landing" && activeScreen !== "auth" && (
        <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
          <div className={aiOpen ? "block" : "hidden"}>
            <ChatScreen
              journey={aiJourneyBridge}
              language={language}
              isAuthenticated={Boolean(user)}
              compact
              onClose={() => setAiOpen(false)}
            />
          </div>
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            aria-label={aiOpen ? getLocale(language).ai.close : getLocale(language).ai.open}
            title={aiOpen ? getLocale(language).ai.close : getLocale(language).ai.open}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[#7053D6] text-white shadow-lg ring-1 ring-white/40 transition-transform hover:scale-105 hover:bg-[#5740B5]"
          >
            {aiOpen ? <X className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
          </button>
        </div>
      )}
    </>
  );
}
