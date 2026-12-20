import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  ShieldAlert,
  TrainFront,
} from "lucide-react";
import type { DemoNotification, ScheduledReminder, SmsProviderStatus } from "../types/demo";
import type { LanguageCode } from "../types/v2";
import { getLocale, interpolate } from "../i18n/locale";

interface DemoNotificationsScreenProps {
  language?: LanguageCode;
  notifications: DemoNotification[];
  scheduledReminders?: ScheduledReminder[];
  smsProviderStatus?: SmsProviderStatus;
  onMarkRead: (id: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

const SIMPLE_FILTERS = [
  { id: "all", label: "All" },
  { id: "journey", label: "Journey Updates" },
  { id: "alerts", label: "Alerts" },
  { id: "warnings", label: "Connection Warnings" },
] as const;

type FilterId = (typeof SIMPLE_FILTERS)[number]["id"];

function matchesFilter(n: DemoNotification, filter: FilterId): boolean {
  if (filter === "all") return true;
  const cat = (n.category || "").toLowerCase();
  if (filter === "journey") {
    return cat === "confirmation" || cat === "movement" || cat === "arrival" || cat === "completion" || cat === "status";
  }
  if (filter === "alerts") {
    return cat === "delay" || cat === "platform" || cat === "reminder";
  }
  return cat === "risk" || n.severity === "critical";
}

function visualForNotification(n: DemoNotification) {
  const cat = (n.category || "").toLowerCase();
  if (n.severity === "critical" || cat === "risk") {
    return {
      icon: ShieldAlert,
      bar: "border-l-[#D94452]",
      iconBox: "bg-[#FDECEE] text-[#D94452]",
      label: "Warning",
      labelCls: "bg-[#FDECEE] text-[#B02433]",
    };
  }
  if (n.severity === "warning" || cat === "delay" || cat === "platform") {
    return {
      icon: cat === "platform" ? ArrowRightLeft : AlertTriangle,
      bar: "border-l-[#C97D12]",
      iconBox: "bg-[#FEF4E5] text-[#C97D12]",
      label: "Caution",
      labelCls: "bg-[#FEF4E5] text-[#9C6008]",
    };
  }
  if (cat === "confirmation" || cat === "completion" || cat === "arrival" || cat === "movement") {
    return {
      icon: cat === "completion" || cat === "confirmation" ? CheckCircle2 : TrainFront,
      bar: "border-l-[#169A6F]",
      iconBox: "bg-[#E6F7F1] text-[#169A6F]",
      label: "Update",
      labelCls: "bg-[#E6F7F1] text-[#0C7A6F]",
    };
  }
  return {
    icon: Clock,
    bar: "border-l-[#3B82F6]",
    iconBox: "bg-[#EFF6FF] text-[#3B82F6]",
    label: "Info",
    labelCls: "bg-[#EFF6FF] text-[#1D4ED8]",
  };
}

function formatFriendlyTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export const DemoNotificationsScreen: React.FC<DemoNotificationsScreenProps> = ({
  language = "en",
  notifications,
  scheduledReminders = [],
  smsProviderStatus,
  onMarkRead,
  onMarkAllRead,
}) => {
  const nl = getLocale(language).notif;
  const [filter, setFilter] = useState<FilterId>("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [showUpcoming, setShowUpcoming] = useState(false);

  const filterLabels: Record<FilterId, string> = {
    all: nl.filterAll,
    journey: nl.filterJourney,
    alerts: nl.filterAlerts,
    warnings: nl.filterWarnings,
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const pendingReminders = scheduledReminders.filter((s) => s.status === "pending");
  const filtered = notifications.filter((n) => matchesFilter(n, filter));

  const handleCardClick = async (n: DemoNotification) => {
    setExpandedId((prev) => (prev === n.id ? null : n.id));
    if (!n.is_read) {
      await onMarkRead(n.id);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Clean Passenger Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#25234A]">
            {nl.title}
          </h1>
          <p className="mt-0.5 text-sm text-[#77758A]">
            {nl.subtitle}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E4F3] bg-white px-3 py-1.5 text-xs font-semibold text-[#5740B5] hover:bg-[#F4F1FC] transition-colors"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            {nl.markAllRead}
          </button>
        )}
      </div>

      {/* Four Simple Category Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5">
          {SIMPLE_FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[#7053D6] text-white"
                    : "border border-[#E8E4F3] bg-white text-[#575570] hover:bg-[#F4F1FC] hover:text-[#25234A]"
                }`}
              >
                {filterLabels[f.id]}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#77758A]">
          <Info className="h-3.5 w-3.5 text-[#7053D6]" />
          {smsProviderStatus?.sms_live ? nl.smsActive : nl.smsLocal}
        </span>
      </div>

      {/* Notification Cards */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="soft-card rounded-2xl py-12 text-center">
            <Bell className="mx-auto mb-2.5 h-6 w-6 text-[#A39FB8]" />
            <div className="text-sm font-bold text-[#25234A]">{nl.emptyTitle}</div>
            <p className="mt-1 text-xs text-[#77758A]">
              {nl.emptyDesc}
            </p>
          </div>
        ) : (
          filtered.map((n) => {
            const vis = visualForNotification(n);
            const Icon = vis.icon;
            const expanded = expandedId === n.id;

            return (
              <article
                key={n.id}
                onClick={() => handleCardClick(n)}
                className={`cursor-pointer rounded-2xl border border-[#E8E4F3] border-l-4 ${vis.bar} bg-white p-4 shadow-sm transition-all hover:border-[#D3CBEB]`}
              >
                <div className="flex items-start gap-3.5">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${vis.iconBox}`}>
                    <Icon className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {!n.is_read && (
                          <span
                            aria-label="Unread"
                            className="h-2 w-2 shrink-0 rounded-full bg-[#7053D6]"
                          />
                        )}
                        <h2 className="text-sm font-extrabold text-[#25234A] truncate">
                          {n.title}
                        </h2>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${vis.labelCls}`}>
                        {vis.label}
                      </span>
                    </div>

                    <p className="mt-1 text-xs leading-relaxed text-[#575570] line-clamp-2">
                      {n.message}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#77758A]">
                      <span>{formatFriendlyTime(n.created_at)}</span>
                      <span className="font-semibold">
                        {n.delivery_status === "Delivered"
                          ? nl.statusDelivered
                          : n.delivery_status === "Sent"
                            ? nl.statusSent
                            : n.delivery_status === "Queued"
                              ? nl.statusQueued
                              : nl.statusInApp}
                      </span>
                    </div>

                    {expanded && (
                      <div className="mt-3 rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] p-3 text-xs text-[#575570] space-y-1">
                        <div className="font-semibold text-[#25234A]">{nl.details}</div>
                        <p className="leading-relaxed">{n.message}</p>
                        {n.sms_delivery_note && (
                          <p className="pt-1 text-[11px] text-[#77758A]">
                            {nl.deliveryLabel}: {n.sms_delivery_note}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Subtle Collapsible Upcoming Reminders (no clutter by default) */}
      {pendingReminders.length > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowUpcoming((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] px-4 py-2.5 text-xs font-bold text-[#575570] hover:bg-[#F4F1FC] transition-colors"
          >
            <span>{interpolate(nl.upcoming, { count: pendingReminders.length })}</span>
            {showUpcoming ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showUpcoming && (
            <div className="mt-2 divide-y divide-[#E8E4F3] rounded-2xl border border-[#E8E4F3] bg-white px-4">
              {pendingReminders.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-3 text-xs">
                  <span className="font-semibold text-[#25234A]">{r.title}</span>
                  <span className="text-[#77758A]">{r.trigger_time_label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
