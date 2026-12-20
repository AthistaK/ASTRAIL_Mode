import React from "react";
import { Bell, CheckCheck, Info, Send } from "lucide-react";
import type {
  LanguageCode,
  NotificationItem,
  NotificationPreferences,
  ProviderStatusBundle,
} from "../types/v2";
import { UI_TEXT } from "../i18n/translations";

interface NotificationsScreenProps {
  language: LanguageCode;
  isAuthenticated: boolean;
  notifications: NotificationItem[];
  preferences: NotificationPreferences | null;
  providerStatus: ProviderStatusBundle["notifications"] | null;
  onUpdatePrefs: (updates: Partial<NotificationPreferences>) => Promise<void>;
  onMarkRead: (id: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onSendTest: () => Promise<void>;
  onGoToAuth: () => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  language,
  isAuthenticated,
  notifications,
  preferences,
  providerStatus,
  onUpdatePrefs,
  onMarkRead,
  onMarkAllRead,
  onSendTest,
  onGoToAuth,
}) => {
  const t = UI_TEXT[language];

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl soft-card rounded-3xl p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAE8FA] text-[#5740B5]">
          <Bell className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-extrabold text-[#25234A]">
          Mobile-Linked Smart Notifications
        </h1>
        <p className="text-sm text-[#77758A]">
          Sign in with your verified +91 mobile number to receive delay updates, risk alerts, cancellation warnings, and manage SMS/WhatsApp preferences.
        </p>
        <button
          type="button"
          onClick={onGoToAuth}
          className="rounded-xl bg-[#7053D6] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#5740B5]"
        >
          Sign In with Mobile OTP
        </button>
      </div>
    );
  }

  const Toggle: React.FC<{
    label: string;
    desc: string;
    checked: boolean;
    onChange: (v: boolean) => void;
  }> = ({ label, desc, checked, onChange }) => (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <div className="text-sm font-semibold text-[#25234A]">{label}</div>
        <div className="text-xs text-[#77758A]">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-[#7053D6]" : "bg-[#CBD7DE]"
        }`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-[22px]" : "translate-x-[2px]"
          }`}
        />
      </button>
    </div>
  );

  const deliveryBadge = (status: string) => {
    if (status === "sent" || status === "in_app_delivered")
      return "bg-[#E6F7F1] text-[#0C7A6F]";
    if (status === "dev_simulated")
      return "bg-[#FEF4E5] text-[#9C6008]";
    return "bg-[#FDECE9] text-[#B33A28]";
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#25234A] sm:text-3xl">
            Notification Centre
          </h1>
          <p className="mt-1 text-sm text-[#77758A]">
            SMS-first smart alerts with deduplication and full delivery status tracking.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onSendTest}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7053D6] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5740B5]"
          >
            <Send className="h-3.5 w-3.5" />
            {t.actions.sendTestAlert}
          </button>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3DEF2] bg-white px-3.5 py-2 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA]"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            {t.actions.markAllRead}
          </button>
        </div>
      </div>

      {providerStatus && !providerStatus.sms_live && (
        <div className="flex items-start gap-2 rounded-2xl border border-[#F3D5A3] bg-[#FEF4E5] p-3.5 text-xs text-[#8A5408]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{providerStatus.note}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Alert History */}
        <section className="soft-card rounded-3xl p-5 lg:col-span-7 space-y-3">
          <h2 className="text-base font-bold text-[#25234A]">Alert History ({notifications.length})</h2>
          {notifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#77758A]">
              No notifications yet. Simulate a delay or send a test alert.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.is_read && onMarkRead(n.id)}
                  className={`rounded-2xl border p-4 transition-colors cursor-pointer ${
                    n.is_read
                      ? "border-[#E8E4F3] bg-[#FAFDFE]"
                      : "border-[#BFE8DE] bg-[#F2FBF8]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold uppercase text-[#25234A]">
                        {n.title}
                      </span>
                      <span className="rounded-md bg-[#EAE8FA] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#5740B5]">
                        {n.channel}
                      </span>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${deliveryBadge(n.delivery_status)}`}>
                      {n.delivery_status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4D4B63]">{n.message}</p>
                  <div className="mt-1.5 text-[10px] text-[#77758A]">
                    {new Date(n.created_at).toLocaleString()} · Provider: {n.provider_name}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Channels & Categories */}
        {preferences && (
          <section className="soft-card rounded-3xl p-5 lg:col-span-5 divide-y divide-[#E8E4F3]">
            <div className="pb-2">
              <h2 className="text-base font-bold text-[#25234A]">Channels</h2>
              <Toggle
                label="SMS Alerts (Primary)"
                desc="Sent to your verified +91 number"
                checked={preferences.sms_enabled}
                onChange={(v) => onUpdatePrefs({ sms_enabled: v })}
              />
              <Toggle
                label="In-App Notifications"
                desc="Always shown inside Notification Centre"
                checked={preferences.in_app_enabled}
                onChange={(v) => onUpdatePrefs({ in_app_enabled: v })}
              />
              <Toggle
                label="WhatsApp Alerts (Optional)"
                desc="Requires explicit consent and approved provider"
                checked={preferences.whatsapp_enabled && preferences.whatsapp_consent}
                onChange={(v) => onUpdatePrefs({ whatsapp_enabled: v, whatsapp_consent: v })}
              />
            </div>

            <div className="pt-3">
              <h2 className="text-base font-bold text-[#25234A]">Alert Categories</h2>
              <Toggle
                label="Delay & Risk Updates"
                desc="Notify when buffer tightens or risk rises"
                checked={preferences.risk_alerts}
                onChange={(v) => onUpdatePrefs({ risk_alerts: v, delay_updates: v })}
              />
              <Toggle
                label="Critical & Cancellation Alerts"
                desc="High priority warnings and missed connections"
                checked={preferences.critical_warnings}
                onChange={(v) => onUpdatePrefs({ critical_warnings: v, cancellation_alerts: v, missed_connection_alerts: v })}
              />
              <Toggle
                label="Recovery Recommendations"
                desc="Backup train suggestions when connection is at risk"
                checked={preferences.recovery_updates}
                onChange={(v) => onUpdatePrefs({ recovery_updates: v, alternative_suggestions: v })}
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
