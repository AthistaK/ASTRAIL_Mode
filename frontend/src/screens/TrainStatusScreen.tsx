import React, { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { DemoState } from "../types/demo";
import type { LanguageCode } from "../types/v2";
import { COMMAND_UI } from "../i18n/commandUi";
import { DemoRailwayTwin } from "../components/DemoRailwayTwin";
import { VerticalStationTimeline } from "../components/VerticalStationTimeline";
import { JourneyInfoTabs } from "../components/JourneyInfoTabs";

const RISK_PILL: Record<DemoState["risk"]["risk_level"], string> = {
  LOW: "border-[#BFE8DE] bg-[#E6F7F1] text-[#0C7A6F]",
  MODERATE: "border-[#F3D5A3] bg-[#FEF4E5] text-[#9C6008]",
  HIGH: "border-[#F5C5B8] bg-[#FFF0EC] text-[#B53D20]",
  CRITICAL: "border-[#F3BFC5] bg-[#FDECEE] text-[#B02433]",
};

export const TrainStatusScreen: React.FC<{
  demo: DemoState;
  language?: LanguageCode;
  onSimControl?: (action: "start" | "pause" | "resume" | "restart" | "speed", speed?: 1 | 2 | 5) => void;
  onOpenUpdates?: () => void;
}> = ({ demo, language = "en", onSimControl, onOpenUpdates }) => {
  const c = COMMAND_UI[language].cmd;
  const [selectedStationIdx, setSelectedStationIdx] = useState<number | null>(null);

  const sim = demo.simulation;
  const src = demo.source_train;
  const dst = demo.connecting_train;
  const risk = demo.risk;

  return (
    <div className="flex flex-col gap-3 xl:h-[calc(100vh-96px)] min-h-0">
      {/* Compact Floating Journey Summary Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E4F3] bg-white px-4 py-2.5 shadow-sm shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <h1 className="text-base font-extrabold text-[#25234A] truncate">
            {demo.journey_title}
          </h1>
          <div className="hidden md:flex items-center gap-2 text-xs text-[#575570]">
            <span>
              <strong className="text-[#5740B5]">{c.sourceTrain}:</strong> {src.train_name} ({src.train_number})
            </span>
            <span className="text-[#CFCBE0]">·</span>
            <span>
              <strong className="text-[#25234A]">{c.connectingTrain}:</strong> {dst.train_name} ({dst.train_number})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${RISK_PILL[risk.risk_level]}`}>
            {risk.risk_level} ({risk.risk_percentage}%)
          </span>
          {onOpenUpdates && (
            <button
              type="button"
              onClick={onOpenUpdates}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6F3] bg-[#F8F6FE] px-3 py-1.5 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA] transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#7053D6]" />
              {c.manageUpdates}
            </button>
          )}
        </div>
      </div>

      {/* Main Viewport-Fitting Two-Column Stage */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12 flex-1 min-h-0">
        {/* Left (~67%): Full-Height Interactive 3D Digital Twin + Compact Bottom Status Overlay */}
        <div className="xl:col-span-8 flex flex-col gap-2 min-w-0 min-h-0">
          <div className="flex-1 min-h-[380px] xl:min-h-0">
            <DemoRailwayTwin
              demo={demo}
              language={language}
              fullHeight
              selectedStationIdx={selectedStationIdx}
              onSimControl={onSimControl}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E8E4F3] bg-white px-4 py-2 text-xs shrink-0">
            <div className="min-w-0">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#77758A]">
                {c.journeyStatus}
              </div>
              <div className="font-extrabold text-[#25234A] truncate">
                {sim?.movement_status || (src.delay_minutes ? `+${src.delay_minutes}m` : "On time")}
              </div>
            </div>
            <div className="text-center">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#77758A]">
                {c.progress}
              </div>
              <div className="font-extrabold text-[#5740B5]">
                {Math.round(sim?.progress_percent ?? 0)}%
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#77758A]">
                {c.predictedArrival}
              </div>
              <div className="font-extrabold text-[#25234A]">
                {risk.predicted_source_arrival}
              </div>
            </div>
          </div>
        </div>

        {/* Right (~33%): Vertical Timeline + Compact Tabbed Info Panel */}
        <aside className="xl:col-span-4 flex flex-col gap-3 min-w-0 min-h-0 overflow-hidden">
          <div className="min-h-0 flex-1 flex flex-col overflow-hidden">
            <VerticalStationTimeline
              demo={demo}
              language={language}
              selectedIdx={selectedStationIdx}
              onSelectStation={setSelectedStationIdx}
            />
          </div>
          <div className="shrink-0">
            <JourneyInfoTabs demo={demo} language={language} />
          </div>
        </aside>
      </div>
    </div>
  );
};
