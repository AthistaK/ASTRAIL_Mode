import React, { useState } from "react";
import {
  Accessibility,
  Check,
  Copy,
  LogOut,
  RotateCcw,
  Share2,
  Trash2,
  UserPlus,
  WifiOff,
} from "lucide-react";
import type {
  AuthUser,
  JourneyV2,
  LanguageCode,
  ScreenId,
  TrustedContact,
} from "../types/v2";
import { UI_TEXT } from "../i18n/translations";

interface ProfileScreenProps {
  user: AuthUser | null;
  language: LanguageCode;
  journey: JourneyV2;
  offlineCachedAt: string | null;
  contacts: TrustedContact[];
  largeText: boolean;
  highContrast: boolean;
  voiceAlerts: boolean;
  onToggleA11y: (patch: { largeText?: boolean; highContrast?: boolean; voiceAlerts?: boolean }) => void;
  onSaveName: (name: string) => Promise<void>;
  onAddContact: (c: { name: string; relationship: string; phone: string }) => Promise<void>;
  onDeleteContact: (id: number) => Promise<void>;
  onToggleShare: (enabled: boolean, consent: boolean) => Promise<void>;
  onNavigate: (s: ScreenId) => void;
  onResetDemo: () => void;
  onLogout: () => Promise<void>;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  language,
  journey,
  offlineCachedAt,
  contacts,
  largeText,
  highContrast,
  voiceAlerts,
  onToggleA11y,
  onSaveName,
  onAddContact,
  onDeleteContact,
  onToggleShare,
  onNavigate,
  onResetDemo,
  onLogout,
}) => {
  const t = UI_TEXT[language];
  const [nameDraft, setNameDraft] = useState(user?.full_name || "Traveller");
  const [saved, setSaved] = useState(false);
  const [consentShare, setConsentShare] = useState(false);
  const [copied, setCopied] = useState(false);

  const [cName, setCName] = useState("");
  const [cRel, setCRel] = useState("Family");
  const [cPhone, setCPhone] = useState("");
  const [cErr, setCErr] = useState<string | null>(null);

  const shareUrl = journey.share_token
    ? `${window.location.origin}/?shared=${journey.share_token}`
    : null;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    await onSaveName(nameDraft.trim());
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setCErr(null);
    if (!cName.trim() || !cPhone.trim()) {
      setCErr("Enter both name and mobile number.");
      return;
    }
    try {
      await onAddContact({ name: cName.trim(), relationship: cRel, phone: cPhone.trim() });
      setCName("");
      setCPhone("");
    } catch (err) {
      setCErr(err instanceof Error ? err.message : "Could not add contact.");
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#25234A] sm:text-3xl">
            Profile & Preferences
          </h1>
          <p className="mt-1 text-sm text-[#77758A]">
            {user
              ? user.is_guest
                ? `Guest session: ${user.phone_masked}`
                : `Verified mobile: ${user.phone_masked}`
              : "Guest session — sign in for persistent verified alerts."}
          </p>
        </div>
        {user ? (
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F3C6BE] bg-[#FDECE9] px-4 py-2 text-xs font-bold text-[#B33A28]"
          >
            <LogOut className="h-4 w-4" />
            {t.actions.logout}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate("auth")}
            className="rounded-xl bg-[#7053D6] px-4 py-2 text-xs font-bold text-white"
          >
            Sign In with Mobile OTP
          </button>
        )}
      </div>

      {/* Name + Language shortcut */}
      <section className="soft-card rounded-3xl p-6 space-y-4">
        <form onSubmit={handleSaveName} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-bold text-[#575570] mb-1">Passenger Name</label>
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="w-full rounded-xl border border-[#DDD7F0] px-4 py-2.5 text-sm font-semibold text-[#25234A]"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7053D6] px-5 py-2.5 text-sm font-bold text-white"
          >
            {saved ? <Check className="h-4 w-4" /> : null}
            {saved ? t.actions.saved : t.actions.save}
          </button>
        </form>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate("language")}
            className="rounded-xl border border-[#E3DEF2] bg-[#F4F1FC] px-3.5 py-2 text-xs font-bold text-[#25234A] hover:bg-[#F4F1FC]"
          >
            Manage Regional Languages
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3DEF2] bg-white px-3.5 py-2 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Journey Scenario
          </button>
        </div>
      </section>

      {/* Accessibility Mode */}
      <section className="soft-card rounded-3xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#25234A]">
          <Accessibility className="h-4 w-4 text-[#7053D6]" />
          Accessibility Mode
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { key: "largeText", label: "Larger Text", desc: "Boosts readability", val: largeText },
            { key: "highContrast", label: "High Contrast", desc: "Crisper borders & ink", val: highContrast },
            { key: "voiceAlerts", label: "Voice Alerts", desc: "Enable spoken warnings", val: voiceAlerts },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onToggleA11y({ [item.key]: !item.val })}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                item.val
                  ? "border-[#7053D6] bg-[#F4F1FC]"
                  : "border-[#E3DEF2] bg-white hover:bg-[#F4F1FC]"
              }`}
            >
              <div className="text-sm font-bold text-[#25234A]">{item.label}</div>
              <div className="text-xs text-[#77758A]">{item.desc}</div>
              <div className="mt-2 text-[11px] font-bold text-[#7053D6]">
                {item.val ? "Enabled" : "Off"}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Offline Journey Card */}
      <section className="soft-card rounded-3xl p-6 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#25234A]">
          <WifiOff className="h-4 w-4 text-[#5740B5]" />
          Offline Journey Card
        </div>
        <p className="text-xs text-[#77758A]">
          Essential confirmed journey details stay cached in this browser for low-signal stations.
          {offlineCachedAt && ` Last updated: ${new Date(offlineCachedAt).toLocaleString()}.`}
        </p>
        <div className="rounded-2xl bg-[#F4F1FC] p-4 border border-[#E8E4F3] text-xs text-[#4D4B63]">
          <strong>{journey.title}</strong> · {journey.legs.length} leg(s) · Status:{" "}
          {journey.primary_connection?.status_label ?? "Active"}
        </div>
      </section>

      {/* Family Journey Sharing (Authenticated + Explicit Consent) */}
      {user && journey.id > 0 && (
        <section className="soft-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#25234A]">
            <Share2 className="h-4 w-4 text-[#7053D6]" />
            Family Journey Sharing (Privacy-Safe)
          </div>
          <p className="text-xs text-[#77758A]">
            Shares only route timing, delay, and connection risk — PNR and phone numbers are NEVER included.
          </p>

          {!journey.share_enabled ? (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-xs font-medium text-[#25234A]">
                <input
                  type="checkbox"
                  checked={consentShare}
                  onChange={(e) => setConsentShare(e.target.checked)}
                  className="h-4 w-4 accent-[#7053D6]"
                />
                I consent to generating a read-only status link for trusted contacts.
              </label>
              <button
                type="button"
                disabled={!consentShare}
                onClick={() => onToggleShare(true, consentShare)}
                className="rounded-xl bg-[#7053D6] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                Enable Sharing Link
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {shareUrl && (
                <div className="flex items-center gap-2 rounded-xl border border-[#E3DEF2] bg-[#F4F1FC] px-3 py-2 text-xs">
                  <span className="flex-1 truncate font-mono text-[#25234A]">{shareUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrl);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 font-bold text-[#7053D6]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => onToggleShare(false, false)}
                className="text-xs font-bold text-[#B33A28] hover:underline"
              >
                Revoke Share Link
              </button>
            </div>
          )}

          {/* Trusted Contacts */}
          <div className="border-t border-[#E8E4F3] pt-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#77758A]">
              Trusted Contacts
            </div>
            <form onSubmit={handleAddContact} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="text"
                placeholder="Name"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="rounded-xl border border-[#DDD7F0] px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Relation"
                value={cRel}
                onChange={(e) => setCRel(e.target.value)}
                className="rounded-xl border border-[#DDD7F0] px-3 py-2 text-xs"
              />
              <input
                type="tel"
                placeholder="+91 mobile"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                className="rounded-xl border border-[#DDD7F0] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#25234A] px-3 py-2 text-xs font-bold text-white"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
            {cErr && <div className="text-xs font-semibold text-[#B33A28]">{cErr}</div>}
            <div className="space-y-1.5">
              {contacts.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl bg-[#F4F1FC] px-3 py-2 text-xs"
                >
                  <span>
                    <strong>{c.name}</strong> ({c.relationship}) · {c.phone_e164}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(c.id)}
                    className="text-[#B33A28] hover:opacity-75"
                    aria-label="Delete contact"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
