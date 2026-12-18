import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Bell, Globe, RotateCcw, User, Database, Check } from "lucide-react";
import type { JourneyResponse, UserSettings } from "../types/journey";
import { LANGUAGE_OPTIONS } from "../i18n/translations";

interface SettingsPageProps {
  journey: JourneyResponse;
  dataSource: "backend" | "local";
  onSaveSettings: (updates: Partial<UserSettings>) => Promise<void>;
  onResetJourney: () => Promise<void>;
  onTestNotification: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  journey,
  dataSource,
  onSaveSettings,
  onResetJourney,
  onTestNotification,
}) => {
  const { settings } = journey;
  const [nameInput, setNameInput] = useState(settings.passenger_name);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setNameInput(settings.passenger_name);
  }, [settings.passenger_name]);

  const handleNameSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) return;
    await onSaveSettings({ passenger_name: cleaned });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  const ToggleRow: React.FC<{
    title: string;
    description: string;
    checked: boolean;
    onChange: (next: boolean) => void;
    disabled?: boolean;
  }> = ({ title, description, checked, onChange, disabled }) => (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div>
        <div className="text-sm font-semibold text-[#102B50]">{title}</div>
        <div className="text-xs text-[#102B50]/60">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-[#3478F6]" : "bg-[#CBD7EA]"
        } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-[22px]" : "translate-x-[2px]"
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#102B50] sm:text-3xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[#102B50]/65">
          Personalize your assistant and manage the demo journey simulation.
        </p>
      </motion.div>

      {/* Passenger Name */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.04 }}
        className="glass-card rounded-3xl p-6"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
          <User className="h-4 w-4 text-[#3478F6]" />
          Passenger Profile
        </div>
        <form onSubmit={handleNameSave} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={40}
            placeholder="Enter passenger name"
            className="flex-1 rounded-xl border border-[#D4E2F7] bg-white px-4 py-2.5 text-sm font-medium text-[#102B50] outline-none focus:border-[#3478F6] focus:ring-2 focus:ring-[#3478F6]/15"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3478F6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2463dc] transition-colors"
          >
            {savedFlag ? (
              <>
                <Check className="h-4 w-4" />
                Saved
              </>
            ) : (
              "Save Name"
            )}
          </button>
        </form>
      </motion.section>

      {/* Preferred Language */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="glass-card rounded-3xl p-6"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
          <Globe className="h-4 w-4 text-[#3478F6]" />
          Preferred Language
        </div>
        <p className="mt-1.5 text-xs text-[#102B50]/60">
          English is active now. Tamil and Hindi are prepared for future updates.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {LANGUAGE_OPTIONS.map((lang) => {
            const active = settings.language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                disabled={!lang.available}
                onClick={() => lang.available && onSaveSettings({ language: lang.code })}
                className={`rounded-2xl border p-4 text-left transition-all ${
                  active
                    ? "border-[#3478F6] bg-[#EAF2FF] ring-2 ring-[#3478F6]/15"
                    : lang.available
                      ? "border-[#DCE8FA] bg-white hover:bg-[#F4F8FF]"
                      : "border-[#E6EFFC] bg-white/50 opacity-65 cursor-not-allowed"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#102B50]">{lang.label}</span>
                  {!lang.available && (
                    <span className="rounded-full bg-[#EAF2FF] px-2 py-0.5 text-[10px] font-semibold text-[#102B50]/60">
                      Soon
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-[#102B50]/60">{lang.nativeLabel}</div>
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Notifications */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12 }}
        className="glass-card rounded-3xl p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
            <Bell className="h-4 w-4 text-[#3478F6]" />
            Notification Preferences
          </div>
          <button
            type="button"
            onClick={onTestNotification}
            className="rounded-lg border border-[#D4E2F7] bg-white px-3 py-1.5 text-xs font-semibold text-[#3478F6] hover:bg-[#EAF2FF] transition-colors"
          >
            Send Test Alert
          </button>
        </div>

        <div className="mt-3 divide-y divide-[#E6EFFC]">
          <ToggleRow
            title="Enable journey alerts"
            description="Show in-app alerts when simulated connection status changes."
            checked={settings.notifications_enabled}
            onChange={(val) => onSaveSettings({ notifications_enabled: val })}
          />
          <ToggleRow
            title="Connection risk warnings"
            description="Highlight when buffer drops below 30 or 10 minutes."
            checked={settings.risk_alerts}
            disabled={!settings.notifications_enabled}
            onChange={(val) => onSaveSettings({ risk_alerts: val })}
          />
          <ToggleRow
            title="Recovery suggestions"
            description="Prompt alternative demo trains when risk becomes Medium or High."
            checked={settings.recovery_suggestions}
            disabled={!settings.notifications_enabled}
            onChange={(val) => onSaveSettings({ recovery_suggestions: val })}
          />
        </div>
      </motion.section>

      {/* Demo Mode & Reset */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.16 }}
        className="glass-card rounded-3xl p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
            <Database className="h-4 w-4 text-[#3478F6]" />
            Simulation & Data Source
          </div>
          <span className="rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#102B50]/75">
            {dataSource === "backend" ? "Connected to FastAPI" : "Local Demo Service"}
          </span>
        </div>

        <div className="mt-2 divide-y divide-[#E6EFFC]">
          <ToggleRow
            title="Demo mode"
            description="Always active in this prototype. No official live railway API is connected."
            checked={settings.demo_mode}
            onChange={() => onSaveSettings({ demo_mode: true })}
          />
        </div>

        <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-[#F4F8FF] p-4 border border-[#E1ECFC] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-bold text-[#102B50]">Reset Demo Journey</div>
            <div className="text-xs text-[#102B50]/65">
              Restores the initial +40 minute delay scenario (8:40 PM ETA, 10 min buffer).
            </div>
          </div>
          <button
            type="button"
            onClick={onResetJourney}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#102B50]/15 bg-white px-4 py-2 text-sm font-semibold text-[#102B50] hover:bg-[#102B50] hover:text-white transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Journey
          </button>
        </div>
      </motion.section>
    </div>
  );
};
