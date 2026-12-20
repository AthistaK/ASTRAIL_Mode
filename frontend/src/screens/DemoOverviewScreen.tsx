import React from "react";
import { ArrowRight, Radio, Ticket, TrainFront } from "lucide-react";
import type { DemoState } from "../types/demo";
import type { LanguageCode } from "../types/v2";
import { getLocale, interpolate, localizeRiskLevel } from "../i18n/locale";
import { DemoRailwayTwin } from "../components/DemoRailwayTwin";

interface DemoOverviewScreenProps {
  demo: DemoState;
  language?: LanguageCode;
  busy?: boolean;
  onModeChange?: (mode: "DEMO" | "LIVE") => void;
  onProcessSms?: (text: string, channel?: "SMS" | "EMAIL") => Promise<void>;
  onTriggerEvent?: (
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
  ) => Promise<void>;
  onReset?: () => Promise<void>;
  onSimControl?: (action: "start" | "pause" | "resume" | "restart" | "speed", speed?: 1 | 2 | 5) => void;
  onGoToTickets?: () => void;
  onOpenTrainStatus?: () => void;
}

const RISK_PILL: Record<DemoState["risk"]["risk_level"], string> = {
  LOW: "border-[#BFE8DE] bg-[#E6F7F1] text-[#0C7A6F]",
  MODERATE: "border-[#F3D5A3] bg-[#FEF4E5] text-[#9C6008]",
  HIGH: "border-[#F5C5B8] bg-[#FFF0EC] text-[#B53D20]",
  CRITICAL: "border-[#F3BFC5] bg-[#FDECEE] text-[#B02433]",
};

export const DemoOverviewScreen: React.FC<DemoOverviewScreenProps> = ({
  demo,
  language = "en",
  onGoToTickets,
  onOpenTrainStatus,
}) => {
  const ov = getLocale(language).overview;
  const sim = demo.simulation;
  const pct = Math.min(100, Math.max(2, Math.round(sim?.progress_percent ?? 0)));
  const delay = demo.source_train.delay_minutes ?? 0;

  return (
    <div className="relative flex flex-col xl:h-[calc(100vh-96px)] min-h-[540px]">
      {/* Full-Canvas 3D-First Railway Environment (shares exact backend state & engine with Train Status) */}
      <div className="relative flex-1 min-h-[520px] w-full">
        <DemoRailwayTwin demo={demo} language={language} variant="overview" fullHeight />

        {/* Subtle Top-Left Floating Route & Train Identity Overlay */}
        <div className="pointer-events-none absolute left-4 top-4 right-4 z-10 flex flex-wrap items-start justify-between gap-3 sm:left-5 sm:top-5 sm:right-5">
          <div className="rounded-2xl border border-[#E8E4F3] bg-white px-4 py-3 shadow-md max-w-md">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-[#25234A] sm:text-xl">
                {demo.journey_title}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E8E4F3] bg-[#F8F6FE] px-2 py-0.5 text-[10px] font-semibold text-[#77758A]">
                <Radio className="h-2.5 w-2.5 text-[#7053D6]" />
                {demo.mode === "DEMO" ? ov.simulatedBadge : ov.livePendingBadge}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#575570]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#7053D6]" />
                <strong className="text-[#25234A]">{demo.source_train.train_name}</strong> ({demo.source_train.train_number})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#25234A]" />
                <strong className="text-[#25234A]">{demo.connecting_train.train_name}</strong> ({demo.connecting_train.train_number})
              </span>
            </div>
          </div>

          {/* Small Connection Risk Indicator Pill */}
          <div className="flex items-center gap-2">
            <span className={`rounded-full border px-3 py-1.5 text-xs font-extrabold shadow-sm ${RISK_PILL[demo.risk.risk_level]}`}>
              {localizeRiskLevel(language, demo.risk.risk_level)}
            </span>
          </div>
        </div>

        {/* Clean Bottom Floating Journey Status, Progress & Actions Overlay */}
        <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-col gap-3 rounded-2xl border border-[#E8E4F3] bg-white px-4 py-3.5 shadow-lg sm:bottom-5 sm:left-5 sm:right-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5 min-w-0 flex-1 max-w-md">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-[#25234A]">
                <TrainFront className="h-4 w-4 text-[#7053D6]" />
                {delay > 0 ? interpolate(ov.delayedBy, { minutes: delay }) : (sim?.movement_status || ov.onTime)}
              </span>
              {delay > 0 && (
                <span className="rounded-full bg-[#FFF0EC] px-2 py-0.5 text-[10px] font-bold text-[#B53D20]">
                  +{delay} min
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-semibold text-[#77758A] shrink-0">
                {ov.overallProgress}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EAE8FA]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#169A6F] via-[#7053D6] to-[#5740B5] transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-xs font-extrabold text-[#25234A] shrink-0">{pct}%</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onGoToTickets && (
              <button
                type="button"
                onClick={onGoToTickets}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6F3] bg-[#F8F6FE] px-4 py-2.5 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA] transition-colors"
              >
                <Ticket className="h-3.5 w-3.5 text-[#7053D6]" />
                {ov.manageTickets}
              </button>
            )}
            {onOpenTrainStatus && (
              <button
                type="button"
                onClick={onOpenTrainStatus}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7053D6] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#5740B5] transition-colors"
              >
                {ov.exploreTrainStatus}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
