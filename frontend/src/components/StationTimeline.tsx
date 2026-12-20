import React, { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Check,
  Clock,
  Flag,
  MapPin,
  ShieldAlert,
  TrainFront,
  X,
} from "lucide-react";
import type { DemoState, DemoStationNode } from "../types/demo";

const RISK_STYLE: Record<
  DemoState["risk"]["risk_level"],
  { ring: string; bg: string; text: string; border: string }
> = {
  LOW: { ring: "ring-[#169A6F]/25", bg: "bg-[#E6F7F1]", text: "text-[#0C7A6F]", border: "border-[#169A6F]" },
  MODERATE: { ring: "ring-[#C97D12]/30", bg: "bg-[#FEF4E5]", text: "text-[#9C6008]", border: "border-[#C97D12]" },
  HIGH: { ring: "ring-[#E05A47]/30", bg: "bg-[#FFF0EC]", text: "text-[#B53D20]", border: "border-[#E05A47]" },
  CRITICAL: { ring: "ring-[#D94452]/35", bg: "bg-[#FDECEE]", text: "text-[#B02433]", border: "border-[#D94452]" },
};

interface StationTimelineProps {
  demo: DemoState;
}

export const StationTimeline: React.FC<StationTimelineProps> = ({ demo }) => {
  const nodes = demo.station_progression;
  const pct = Math.min(100, Math.max(0, demo.simulation?.progress_percent ?? 0));
  const riskStyle = RISK_STYLE[demo.risk.risk_level];

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  // Keep selected node valid if route updates
  useEffect(() => {
    if (selectedIdx !== null && selectedIdx >= nodes.length) {
      setSelectedIdx(null);
    }
  }, [nodes.length, selectedIdx]);

  const selectedNode: DemoStationNode | null =
    selectedIdx !== null ? nodes[selectedIdx] ?? null : null;

  const nodeAppearance = (st: DemoStationNode) => {
    if (st.role === "interchange") {
      const pulse = demo.risk.risk_level === "CRITICAL" ? "animate-pulse" : "";
      return {
        nodeClass: `${riskStyle.bg} ${riskStyle.border} ${riskStyle.text} border-2 ring-4 ${riskStyle.ring} ${pulse}`,
        label: "Interchange",
        badgeClass: `${riskStyle.bg} ${riskStyle.text}`,
      };
    }
    if (st.status === "completed") {
      return {
        nodeClass: "bg-[#169A6F] border-2 border-[#169A6F] text-white",
        label: "Completed",
        badgeClass: "bg-[#E6F7F1] text-[#0C7A6F]",
      };
    }
    if (st.status === "current") {
      return {
        nodeClass: "bg-[#0EA5E9] border-2 border-white text-white ring-4 ring-[#0EA5E9]/30 animate-pulse",
        label: "Current Station",
        badgeClass: "bg-[#E0F2FE] text-[#0369A1]",
      };
    }
    if (st.status === "next") {
      return {
        nodeClass: "bg-[#3B82F6] border-2 border-white text-white ring-4 ring-[#3B82F6]/20",
        label: "Next Station",
        badgeClass: "bg-[#EFF6FF] text-[#1D4ED8]",
      };
    }
    if (st.role === "end") {
      return {
        nodeClass: "bg-white border-2 border-[#25234A] text-[#25234A] rounded-lg",
        label: "Destination",
        badgeClass: "bg-[#F4F1FC] text-[#25234A]",
      };
    }
    return {
      nodeClass: "bg-white border-2 border-[#CFCBE0] text-[#77758A]",
      label: "Upcoming",
      badgeClass: "bg-[#F8F6FE] text-[#77758A]",
    };
  };

  return (
    <section className="soft-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#25234A]">
            <TrainFront className="h-4 w-4 text-[#7053D6]" />
            Interactive Station Progression
          </h2>
          <p className="text-[11px] text-[#77758A]">
            Click any station node to view schedules, delay status, and transfer details.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full border border-[#E8E4F3] bg-[#FAF9FD] px-2.5 py-0.5 font-bold text-[#25234A]">
            Progress: {Math.round(pct)}%
          </span>
          {demo.simulation && (
            <span className="text-[#77758A]">
              Updated {new Date(demo.simulation.last_updated).toLocaleTimeString()} · Simulated
            </span>
          )}
        </div>
      </div>

      {/* Desktop Horizontal Railway Route Timeline */}
      <div className="hidden lg:block pt-5 pb-3 px-2">
        <div className="relative">
          {/* Base grey rail line */}
          <div className="absolute left-5 right-5 top-5 h-1.5 rounded-full bg-[#E8E4F3]" />
          {/* Animated completed progress line */}
          <div
            className="absolute left-5 top-5 h-1.5 rounded-full bg-gradient-to-r from-[#169A6F] via-[#0EA5E9] to-[#7053D6] transition-all duration-700"
            style={{ width: `calc(${pct}% - ${pct > 10 ? 20 : 0}px)`, maxWidth: "calc(100% - 40px)" }}
          />

          <div className="relative grid grid-cols-8 gap-2">
            {nodes.map((st, idx) => {
              const ap = nodeAppearance(st);
              const isSelected = selectedIdx === idx;
              return (
                <button
                  key={`${st.name}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIdx(isSelected ? null : idx)}
                  className={`group flex flex-col items-center text-center focus:outline-none transition-transform hover:-translate-y-0.5 ${
                    isSelected ? "scale-[1.03]" : ""
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-all ${ap.nodeClass} ${
                      isSelected ? "scale-110 ring-4 ring-[#7053D6]/35" : ""
                    }`}
                  >
                    {st.status === "completed" && st.role !== "interchange" ? (
                      <Check className="h-4 w-4 stroke-[3]" />
                    ) : st.role === "interchange" ? (
                      <ArrowRightLeft className="h-4 w-4" />
                    ) : st.role === "end" ? (
                      <Flag className="h-4 w-4" />
                    ) : st.status === "current" ? (
                      <TrainFront className="h-4 w-4" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-current" />
                    )}
                  </div>

                  <div className="mt-2.5 w-full px-1">
                    <div className="text-xs font-extrabold text-[#25234A] truncate">{st.name}</div>
                    <div className="text-[10px] font-semibold text-[#77758A]">
                      {st.role === "start" ? st.scheduled_departure : st.predicted_arrival || st.scheduled_arrival}
                    </div>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${ap.badgeClass}`}
                    >
                      {st.role === "interchange" ? `Transfer · ${demo.risk.risk_level}` : st.status === "current" ? "Current" : st.role === "end" ? "Arrival" : st.status}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Vertical Railway Timeline */}
      <div className="lg:hidden relative pl-2 space-y-1">
        <div className="absolute left-[19px] top-4 bottom-4 w-1 rounded-full bg-[#E8E4F3]" />
        <div
          className="absolute left-[19px] top-4 w-1 rounded-full bg-gradient-to-b from-[#169A6F] via-[#0EA5E9] to-[#7053D6] transition-all duration-700"
          style={{ height: `calc(${pct}% - 16px)` }}
        />

        {nodes.map((st, idx) => {
          const ap = nodeAppearance(st);
          const isSelected = selectedIdx === idx;
          return (
            <button
              key={`mob-${st.name}-${idx}`}
              type="button"
              onClick={() => setSelectedIdx(isSelected ? null : idx)}
              className={`relative flex w-full items-center justify-between rounded-xl px-2 py-2.5 text-left transition-colors ${
                isSelected ? "bg-[#F4F1FC]" : "hover:bg-[#FAF9FD]"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${ap.nodeClass}`}
                >
                  {st.status === "completed" && st.role !== "interchange" ? (
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  ) : st.role === "interchange" ? (
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                  ) : st.role === "end" ? (
                    <Flag className="h-3.5 w-3.5" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-current" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#25234A] truncate">
                    {st.name} <span className="text-[10px] font-semibold text-[#77758A]">({st.code})</span>
                  </div>
                  <div className="text-[10px] text-[#77758A]">
                    {st.role === "start" ? `Dep: ${st.scheduled_departure}` : `ETA: ${st.predicted_arrival || st.scheduled_arrival}`}
                    {(st.delay_minutes ?? 0) > 0 && st.role !== "start" ? ` · +${st.delay_minutes}m` : ""}
                  </div>
                </div>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${ap.badgeClass}`}>
                {st.role === "interchange" ? "Interchange" : st.status}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Station Detail Panel */}
      {selectedNode && (
        <div
          className={`rounded-2xl border p-4 transition-all ${
            selectedNode.role === "interchange"
              ? `${riskStyle.border} ${riskStyle.bg}`
              : "border-[#DDD6F3] bg-[#FAF9FD]"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <MapPin className="h-4 w-4 text-[#7053D6]" />
                <span className="text-sm font-extrabold text-[#25234A]">
                  {selectedNode.name}
                </span>
                <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#575570] border border-[#E8E4F3]">
                  {selectedNode.code}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${nodeAppearance(selectedNode).badgeClass}`}>
                  {nodeAppearance(selectedNode).label}
                </span>
              </div>
              <div className="mt-1 text-xs text-[#575570]">
                Train: <strong className="text-[#25234A]">{selectedNode.train_number}</strong> · Route Progress:{" "}
                <strong className="text-[#25234A]">{selectedNode.route_progress_percent ?? 0}%</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedIdx(null)}
              aria-label="Close station details"
              className="rounded-lg p-1 text-[#77758A] hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
            <div className="rounded-xl bg-white p-2.5 border border-[#E8E4F3]">
              <div className="text-[10px] font-semibold text-[#77758A]">Sched. Arrival</div>
              <div className="font-bold text-[#25234A]">{selectedNode.scheduled_arrival || "—"}</div>
            </div>
            <div className="rounded-xl bg-white p-2.5 border border-[#E8E4F3]">
              <div className="text-[10px] font-semibold text-[#77758A]">Predicted Arrival</div>
              <div className="font-bold text-[#5740B5]">{selectedNode.predicted_arrival || "—"}</div>
            </div>
            <div className="rounded-xl bg-white p-2.5 border border-[#E8E4F3]">
              <div className="text-[10px] font-semibold text-[#77758A]">Departure</div>
              <div className="font-bold text-[#25234A]">{selectedNode.scheduled_departure || "—"}</div>
            </div>
            <div className="rounded-xl bg-white p-2.5 border border-[#E8E4F3]">
              <div className="text-[10px] font-semibold text-[#77758A]">Delay Status</div>
              <div className={`font-bold ${(selectedNode.delay_minutes ?? 0) > 0 ? "text-[#B53D20]" : "text-[#0C7A6F]"}`}>
                {(selectedNode.delay_minutes ?? 0) > 0 ? `+${selectedNode.delay_minutes} min` : "On time"}
              </div>
            </div>
          </div>

          {selectedNode.role === "interchange" && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8E4F3] bg-white p-3 text-xs">
              <div className="flex items-center gap-2">
                <ShieldAlert className={`h-4 w-4 ${riskStyle.text}`} />
                <span>
                  Connecting train <strong className="text-[#25234A]">{demo.connecting_train.train_number}</strong> departs{" "}
                  <strong>{demo.risk.connecting_departure}</strong> · Est. walk:{" "}
                  <strong>{demo.risk.estimated_transfer_minutes} min</strong> · Buffer:{" "}
                  <strong className={riskStyle.text}>{demo.risk.connection_buffer_minutes} min</strong>
                </span>
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${riskStyle.bg} ${riskStyle.text}`}>
                <Clock className="h-3 w-3" />
                {demo.risk.risk_level} RISK
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
