import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  Compass,
  ShieldAlert,
} from "lucide-react";
import type { DemoState } from "../types/demo";
import type { LanguageCode } from "../types/v2";
import { COMMAND_UI } from "../i18n/commandUi";

type TabId = "connection" | "transfer" | "alerts" | "recovery";

const RISK_META: Record<
  DemoState["risk"]["risk_level"],
  { title: string; badge: string; bar: string; border: string }
> = {
  LOW: {
    title: "Comfortable connection",
    badge: "bg-[#E6F7F1] text-[#0C7A6F]",
    bar: "#169A6F",
    border: "border-[#BFE8DE]",
  },
  MODERATE: {
    title: "Watch transfer time",
    badge: "bg-[#FEF4E5] text-[#9C6008]",
    bar: "#C97D12",
    border: "border-[#F3D5A3]",
  },
  HIGH: {
    title: "Tight connection",
    badge: "bg-[#FFF0EC] text-[#B53D20]",
    bar: "#E05A47",
    border: "border-[#F5C5B8]",
  },
  CRITICAL: {
    title: "Connection at risk",
    badge: "bg-[#FDECEE] text-[#B02433]",
    bar: "#D94452",
    border: "border-[#F3BFC5]",
  },
};

export const JourneyInfoTabs: React.FC<{
  demo: DemoState;
  language?: LanguageCode;
}> = ({ demo, language = "en" }) => {
  const c = COMMAND_UI[language].cmd;
  const [tab, setTab] = useState<TabId>("connection");
  const risk = demo.risk;
  const pt = demo.platform_transfer;
  const meta = RISK_META[risk.risk_level];

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }>; dot?: boolean }[] = [
    { id: "connection", label: c.tabs.connection, icon: ShieldAlert },
    { id: "transfer", label: c.tabs.transfer, icon: ArrowRightLeft, dot: pt.platform_changed },
    { id: "alerts", label: c.tabs.alerts, icon: Bell, dot: demo.notifications.some((n) => !n.is_read) },
    { id: "recovery", label: c.tabs.recovery, icon: Compass, dot: demo.recovery_options.length > 0 },
  ];

  // Visual buffer ratio clamped cleanly 0..100
  const maxScale = Math.max(30, Math.abs(risk.available_transfer_minutes) + 10);
  const availPct = Math.max(0, Math.min(100, (risk.available_transfer_minutes / maxScale) * 100));

  return (
    <div className="flex flex-1 flex-col rounded-2xl border border-[#E8E4F3] bg-white shadow-sm overflow-hidden">
      {/* Compact Segmented Control */}
      <div className="grid grid-cols-4 border-b border-[#E8E4F3] bg-[#FAF9FD] p-1 gap-0.5">
        {tabs.map(({ id, label, icon: Icon, dot }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`relative flex items-center justify-center gap-1 rounded-lg py-1.5 px-1 text-[11px] font-bold transition-colors ${
                active
                  ? "bg-white text-[#5740B5] shadow-sm"
                  : "text-[#77758A] hover:text-[#25234A]"
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{label}</span>
              {dot && !active && (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#D94452]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 min-h-[205px] max-h-[250px]">
        {tab === "connection" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-[#25234A]">{c.riskTitles[risk.risk_level]}</div>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${meta.badge}`}>
                {risk.risk_level}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] p-2">
                <div className="text-[9px] font-bold uppercase text-[#77758A]">{c.available}</div>
                <div className="text-sm font-extrabold text-[#25234A]">{risk.available_transfer_minutes}m</div>
              </div>
              <div className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] p-2">
                <div className="text-[9px] font-bold uppercase text-[#77758A]">{c.walkTime}</div>
                <div className="text-sm font-extrabold text-[#25234A]">{risk.estimated_transfer_minutes}m</div>
              </div>
              <div className={`rounded-xl border ${meta.border} bg-white p-2`}>
                <div className="text-[9px] font-bold uppercase text-[#77758A]">{c.buffer}</div>
                <div className="text-sm font-extrabold" style={{ color: meta.bar }}>
                  {risk.connection_buffer_minutes}m
                </div>
              </div>
            </div>

            {/* Compact visual transfer-time bar */}
            <div className="space-y-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EAE8FA]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${availPct}%`, backgroundColor: meta.bar }}
                />
              </div>
              <div className="text-[11px] leading-relaxed text-[#575570]">
                {risk.recommended_action}
              </div>
            </div>
          </div>
        )}

        {tab === "transfer" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] p-3">
                <div className="text-[10px] font-semibold text-[#77758A]">
                  {c.arrivalPlatform} · {demo.source_train.train_number}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-[#25234A]">
                  {pt.source_platform}
                </div>
              </div>
              <div className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] p-3">
                <div className="text-[10px] font-semibold text-[#77758A]">
                  {c.departurePlatform} · {demo.connecting_train.train_number}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-[#25234A]">
                  {pt.connecting_platform}
                </div>
              </div>
            </div>

            {pt.platform_changed && (
              <div className="rounded-xl border border-[#F3D5A3] bg-[#FEF4E5] px-3 py-2 text-[11px] font-semibold text-[#9C6008]">
                {c.platformChanged}: {pt.previous_connecting_platform} → {pt.connecting_platform}
              </div>
            )}

            <p className="text-xs leading-relaxed text-[#575570]">
              {pt.recommendation}
            </p>
            <div className="text-[10px] text-[#77758A]">
              {c.estWalkNote}: ~{pt.estimated_walking_minutes} min
            </div>
          </div>
        )}

        {tab === "alerts" && (
          <div className="space-y-2">
            {demo.notifications.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#77758A]">
                {c.noAlerts}
              </div>
            ) : (
              demo.notifications.slice(0, 4).map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] px-3 py-2 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-[#25234A] truncate">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          n.severity === "critical"
                            ? "bg-[#D94452]"
                            : n.severity === "warning"
                              ? "bg-[#C97D12]"
                              : "bg-[#169A6F]"
                        }`}
                      />
                      {n.title}
                    </span>
                    <span className="shrink-0 text-[10px] text-[#77758A]">
                      {new Date(n.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#575570] line-clamp-2">{n.message}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "recovery" && (
          <div className="space-y-2">
            {demo.recovery_options.length === 0 ? (
              <div className="py-6 text-center space-y-1">
                <div className="text-xs font-bold text-[#0C7A6F]">{c.noRecoveryTitle}</div>
                <p className="text-[11px] text-[#77758A]">
                  {c.noRecoveryDesc}
                </p>
              </div>
            ) : (
              demo.recovery_options.map((opt) => (
                <div
                  key={opt.id}
                  className="rounded-xl border border-[#F3BFC5] bg-[#FFF8F9] px-3 py-2.5 text-xs space-y-0.5"
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-[#B02433]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{opt.title}</span>
                  </div>
                  <div className="text-[10px] font-semibold text-[#575570]">
                    Dep: {opt.departure} {opt.arrival !== "—" ? `· Arr: ${opt.arrival}` : ""}
                  </div>
                  <p className="text-[11px] text-[#575570]">{opt.reason}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
