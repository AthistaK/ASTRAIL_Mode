import React from "react";
import { ArrowRightLeft, Check, Flag, TrainFront } from "lucide-react";
import type { DemoState, DemoStationNode } from "../types/demo";
import type { LanguageCode } from "../types/v2";
import { COMMAND_UI } from "../i18n/commandUi";

const RISK_STYLE: Record<
  DemoState["risk"]["risk_level"],
  { ring: string; bg: string; text: string; border: string }
> = {
  LOW: { ring: "ring-[#169A6F]/25", bg: "bg-[#E6F7F1]", text: "text-[#0C7A6F]", border: "border-[#169A6F]" },
  MODERATE: { ring: "ring-[#C97D12]/30", bg: "bg-[#FEF4E5]", text: "text-[#9C6008]", border: "border-[#C97D12]" },
  HIGH: { ring: "ring-[#E05A47]/30", bg: "bg-[#FFF0EC]", text: "text-[#B53D20]", border: "border-[#E05A47]" },
  CRITICAL: { ring: "ring-[#D94452]/35", bg: "bg-[#FDECEE]", text: "text-[#B02433]", border: "border-[#D94452]" },
};

interface VerticalStationTimelineProps {
  demo: DemoState;
  language?: LanguageCode;
  selectedIdx: number | null;
  onSelectStation: (idx: number | null) => void;
}

export const VerticalStationTimeline: React.FC<VerticalStationTimelineProps> = ({
  demo,
  language = "en",
  selectedIdx,
  onSelectStation,
}) => {
  const c = COMMAND_UI[language].cmd;
  const nodes = demo.station_progression;
  const pct = Math.min(100, Math.max(0, demo.simulation?.progress_percent ?? 0));
  const riskStyle = RISK_STYLE[demo.risk.risk_level];
  const selectedNode: DemoStationNode | null =
    selectedIdx !== null ? nodes[selectedIdx] ?? null : null;

  const getVisual = (st: DemoStationNode) => {
    if (st.role === "interchange") {
      return {
        circle: `${riskStyle.bg} ${riskStyle.border} ${riskStyle.text} border-2 ring-2 ${riskStyle.ring}`,
        tag: c.transfer,
        tagCls: `${riskStyle.bg} ${riskStyle.text}`,
      };
    }
    if (st.status === "completed") {
      return {
        circle: "bg-[#169A6F] border-2 border-[#169A6F] text-white",
        tag: c.done,
        tagCls: "bg-[#E6F7F1] text-[#0C7A6F]",
      };
    }
    if (st.status === "current") {
      return {
        circle: "bg-[#7053D6] border-2 border-white text-white ring-4 ring-[#7053D6]/30 animate-pulse",
        tag: c.current,
        tagCls: "bg-[#F4F1FC] text-[#5740B5]",
      };
    }
    if (st.status === "next") {
      return {
        circle: "bg-[#3B82F6] border-2 border-white text-white ring-2 ring-[#3B82F6]/25",
        tag: c.next,
        tagCls: "bg-[#EFF6FF] text-[#1D4ED8]",
      };
    }
    if (st.role === "end") {
      return {
        circle: "bg-white border-2 border-[#25234A] text-[#25234A] rounded-md",
        tag: c.dest,
        tagCls: "bg-[#F4F1FC] text-[#25234A]",
      };
    }
    return {
      circle: "bg-white border-2 border-[#CFCBE0] text-[#9C99B3]",
      tag: "",
      tagCls: "",
    };
  };

  return (
    <div className="flex flex-col rounded-2xl border border-[#E8E4F3] bg-white shadow-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#E8E4F3] px-4 py-2.5 bg-[#FAF9FD]">
        <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#25234A]">
          <TrainFront className="h-3.5 w-3.5 text-[#7053D6]" />
          {c.routeTimeline}
        </span>
        <span className="text-[10px] font-bold text-[#77758A]">
          {Math.round(pct)}% {c.complete}
        </span>
      </div>

      {/* Internally scrollable vertical route */}
      <div className="relative max-h-[285px] overflow-y-auto px-3 py-2.5">
        <div className="relative">
          {/* Vertical track rail */}
          <div className="absolute left-[15px] top-3 bottom-3 w-0.5 rounded-full bg-[#E8E4F3]" />
          <div
            className="absolute left-[15px] top-3 w-0.5 rounded-full bg-gradient-to-b from-[#169A6F] via-[#7053D6] to-[#3B82F6] transition-all duration-700"
            style={{ height: `calc(${pct}% - 12px)` }}
          />

          <div className="space-y-0.5">
            {nodes.map((st, idx) => {
              const vis = getVisual(st);
              const isSelected = selectedIdx === idx;
              return (
                <button
                  key={`${st.name}-${idx}`}
                  type="button"
                  onClick={() => onSelectStation(isSelected ? null : idx)}
                  className={`relative flex w-full items-center justify-between gap-2 rounded-xl px-1.5 py-2 text-left transition-colors ${
                    isSelected
                      ? "bg-[#EFF6FF] ring-1 ring-[#3B82F6]/30"
                      : st.status === "current"
                        ? "bg-[#F4F1FC]"
                        : "hover:bg-[#FAF9FD]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${vis.circle}`}
                    >
                      {st.status === "completed" && st.role !== "interchange" ? (
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      ) : st.role === "interchange" ? (
                        <ArrowRightLeft className="h-3 w-3" />
                      ) : st.role === "end" ? (
                        <Flag className="h-3 w-3" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#25234A] truncate">
                          {st.name}
                        </span>
                        {vis.tag && (
                          <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${vis.tagCls}`}>
                            {vis.tag}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#77758A]">
                        {st.train_number} ·{" "}
                        {st.role === "start" ? `Dep ${st.scheduled_departure}` : `ETA ${st.predicted_arrival || st.scheduled_arrival}`}
                        {(st.delay_minutes ?? 0) > 0 && st.role !== "start" ? (
                          <span className="ml-1 font-bold text-[#B53D20]">+{st.delay_minutes}m</span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Selected Station Details Strip */}
      {selectedNode && (
        <div className="border-t border-[#E8E4F3] bg-[#F8F6FE] px-3.5 py-2.5 text-[11px] space-y-1">
          <div className="flex items-center justify-between font-extrabold text-[#25234A]">
            <span>{selectedNode.name} ({selectedNode.code})</span>
            <span className="text-[#5740B5] uppercase text-[9px]">{selectedNode.status}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[10px] text-[#575570]">
            <div>
              <div className="text-[#77758A]">{c.sched}</div>
              <div className="font-bold text-[#25234A]">{selectedNode.scheduled_arrival || "—"}</div>
            </div>
            <div>
              <div className="text-[#77758A]">{c.pred}</div>
              <div className="font-bold text-[#5740B5]">{selectedNode.predicted_arrival || "—"}</div>
            </div>
            <div>
              <div className="text-[#77758A]">{c.dep}</div>
              <div className="font-bold text-[#25234A]">{selectedNode.scheduled_departure || "—"}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
