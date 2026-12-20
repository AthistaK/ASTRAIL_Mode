import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Globe, BellRing } from "lucide-react";
import type { AuthUser, LanguageCode } from "../types/v2";
import { LANGUAGE_OPTIONS } from "../i18n/translations";

interface OnboardingScreenProps {
  user: AuthUser;
  onComplete: (updates: {
    full_name: string;
    preferred_language: LanguageCode;
    sms_enabled: boolean;
  }) => Promise<void>;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ user, onComplete }) => {
  const [name, setName] = useState(user.full_name || "Traveller");
  const [lang, setLang] = useState<LanguageCode>(user.preferred_language || "en");
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onComplete({
        full_name: name.trim() || "Traveller",
        preferred_language: lang,
        sms_enabled: smsEnabled,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#EFF8F7] to-[#F8F6FE] px-4 py-10">
      <motion.form
        onSubmit={handleFinish}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="soft-card w-full max-w-lg rounded-3xl p-6 sm:p-8 space-y-6"
      >
        <div>
          <span className="rounded-full bg-[#F4F1FC] px-3 py-1 text-xs font-bold text-[#5740B5]">
            Quick Setup
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-[#25234A]">
            Personalize your journey assistant
          </h1>
          <p className="mt-1 text-sm text-[#77758A]">
            Choose your preferred language and alerts. Next, upload your train ticket.
          </p>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#575570] mb-1.5">
            Passenger Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            className="w-full rounded-xl border border-[#DDD7F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#25234A] focus:border-[#7053D6] focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#575570] mb-2">
            <Globe className="h-3.5 w-3.5 text-[#7053D6]" />
            Preferred Language
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition-all ${
                    active
                      ? "border-[#7053D6] bg-[#F4F1FC] ring-2 ring-[#7053D6]/15"
                      : "border-[#E3DEF2] bg-white hover:bg-[#F4F1FC]"
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-[#25234A]">{opt.nativeLabel}</div>
                    <div className="text-[11px] text-[#77758A]">{opt.label}</div>
                  </div>
                  {active && <Check className="h-4 w-4 text-[#7053D6]" />}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-start gap-3 rounded-2xl border border-[#E3DEF2] bg-[#F4F1FC] p-4 cursor-pointer">
          <input
            type="checkbox"
            checked={smsEnabled}
            onChange={(e) => setSmsEnabled(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#7053D6]"
          />
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#25234A]">
              <BellRing className="h-4 w-4 text-[#7053D6]" />
              Send connection risk alerts to {user.phone_masked}
            </div>
            <div className="mt-0.5 text-xs text-[#77758A]">
              You can change SMS, in-app, and optional WhatsApp preferences anytime.
            </div>
          </div>
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7053D6] py-3 text-sm font-bold text-white hover:bg-[#5740B5] disabled:opacity-60 transition-colors"
        >
          {saving ? "Saving..." : "Continue to Ticket Upload"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </motion.form>
    </div>
  );
};
