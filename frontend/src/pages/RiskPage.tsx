import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, RotateCcw, Info, TrainFront } from "lucide-react";
import type { JourneyResponse, PageId } from "../types/journey";
import { RISK_STYLES } from "../utils/riskStyles";
import { RailwayScene } from "../components/RailwayScene";

interface RiskPageProps {
  journey: JourneyResponse;
  onDelayChange: (minutes: number) => void;
  onReset: () => void;
  onNavigate: (page: PageId) => void;
}

const PRESETS = [
  { label: "On time", value: 0 },
  { label: "Low risk", value: 20 },
  { label: "Demo default", value: 40 },
  { label: "High risk", value: 45 },
  { label: "Missed", value: 60 },
  { label: "Severe", value: 90 },
];

export const RiskPage: React.FC<RiskPageProps> = ({
  journey,
  onDelayChange,
  onReset,
  onNavigate,
}) => {
  const { risk, first_train, connecting_train } = journey;
  const riskStyle = RISK_STYLES[risk.risk_level];

  // Position along arrival track bar: 8:00 PM (0%) -> 10:00 PM (100%)
  const barSpan = 120; // minutes after 8:00 PM
  const etaPercent = Math.min(100, Math.max(0, (risk.delay_minutes / barSpan) * 100));
  const connPercent = (50 / barSpan) * 100; // 8:50 PM

  const sliderBackground = `linear-gradient(to right, ${riskStyle.hex} 0%, ${riskStyle.hex} ${
    (risk.delay_minutes / 120) * 100
  }%, #DCE7F8 ${(risk.delay_minutes / 120) * 100}%, #DCE7F8 100%)`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#102B50] sm:text-3xl">
            Connection Risk Simulator
          </h1>
          <p className="mt-1 text-sm text-[#102B50]/65">
            Move the slider to see how a delay on your Madurai → Chennai train affects your connection.
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[#D4E2F7] bg-white px-3.5 py-2 text-xs font-semibold text-[#102B50] hover:bg-[#EAF2FF] transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to +40 min
        </button>
      </motion.div>

      {/* Main Simulator Card */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="glass-card rounded-3xl p-6 sm:p-7 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <label
              htmlFor="delay-slider"
              className="text-xs font-bold uppercase tracking-wider text-[#102B50]/55"
            >
              First Train Delay (Madurai → Chennai)
            </label>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-4xl font-extrabold tracking-tight text-[#102B50]">
                {risk.delay_minutes}
              </span>
              <span className="text-sm font-semibold text-[#102B50]/60">minutes</span>
            </div>
          </div>

          <div
            className={`rounded-2xl border px-5 py-3 text-right ${riskStyle.softBg} ${riskStyle.border}`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#102B50]/60">
              Connection Risk
            </div>
            <div className="mt-0.5 text-2xl font-extrabold" style={{ color: riskStyle.hex }}>
              {risk.connection_missed ? "HIGH / LIKELY MISSED" : risk.label}
            </div>
          </div>
        </div>

        {/* Range Slider */}
        <div>
          <input
            id="delay-slider"
            type="range"
            min={0}
            max={120}
            step={1}
            value={risk.delay_minutes}
            onChange={(e) => onDelayChange(Number(e.target.value))}
            style={
              {
                background: sliderBackground,
                "--slider-accent": riskStyle.hex,
              } as React.CSSProperties
            }
            className="fog-slider w-full"
          />
          <div className="mt-2 flex justify-between text-[11px] font-medium text-[#102B50]/50">
            <span>0 min</span>
            <span>30 min</span>
            <span>60 min</span>
            <span>90 min</span>
            <span>120 min</span>
          </div>
        </div>

        {/* Quick Scenario Presets */}
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => {
            const active = risk.delay_minutes === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onDelayChange(preset.value)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all border ${
                  active
                    ? "bg-[#102B50] text-white border-[#102B50] shadow-sm"
                    : "bg-white/80 text-[#102B50]/75 border-[#D7E4F8] hover:bg-[#EAF2FF] hover:text-[#102B50]"
                }`}
              >
                {preset.label} ({preset.value}m)
              </button>
            );
          })}
        </div>

        {/* Live Arrival Position vs Connecting Departure */}
        <div className="rounded-2xl bg-[#F4F8FF] p-5 border border-[#E1ECFC]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#102B50]/70 mb-4">
            <span>Estimated Arrival Position at Chennai</span>
            <span>
              ETA <strong className="text-[#102B50]">{first_train.estimated_arrival}</strong> vs. Departure{" "}
              <strong className="text-[#102B50]">{connecting_train.scheduled_departure}</strong>
            </span>
          </div>

          <div className="relative h-14">
            {/* Base track line */}
            <div className="absolute left-0 right-0 top-6 h-2.5 rounded-full bg-[#DCE7F8]" />

            {/* Safe zone before 8:20 PM (buffer >= 30m) */}
            <div
              className="absolute left-0 top-6 h-2.5 rounded-l-full bg-[#22B879]/35"
              style={{ width: `${(20 / barSpan) * 100}%` }}
            />
            {/* Medium zone 8:20 PM -> 8:40 PM (buffer 10-29m) */}
            <div
              className="absolute top-6 h-2.5 bg-[#F4A623]/40"
              style={{ left: `${(20 / barSpan) * 100}%`, width: `${(20 / barSpan) * 100}%` }}
            />
            {/* High risk / missed zone after 8:40 PM */}
            <div
              className="absolute right-0 top-6 h-2.5 rounded-r-full bg-[#E84C5B]/30"
              style={{ left: `${(40 / barSpan) * 100}%` }}
            />

            {/* Connecting train departure pin */}
            <div
              className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
              style={{ left: `${connPercent}%` }}
            >
              <span className="whitespace-nowrap rounded-md bg-[#102B50] px-1.5 py-0.5 text-[10px] font-bold text-white">
                Dep 8:50 PM
              </span>
              <span className="h-9 w-[2px] bg-[#102B50]" />
            </div>

            {/* Moving Train ETA pin */}
            <motion.div
              animate={{ left: `${etaPercent}%` }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
              className="absolute top-3 -translate-x-1/2 flex flex-col items-center z-10"
            >
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full text-white shadow-md ring-4 ring-white"
                style={{ backgroundColor: riskStyle.hex }}
              >
                <TrainFront className="h-4 w-4" />
              </div>
            </motion.div>
          </div>

          <div className="mt-1 flex justify-between text-[11px] font-medium text-[#102B50]/55">
            <span>8:00 PM (0m)</span>
            <span>8:30 PM (+30m)</span>
            <span>9:00 PM (+60m)</span>
            <span>9:30 PM (+90m)</span>
            <span>10:00 PM (+120m)</span>
          </div>
        </div>

        {/* Formula Breakdown + Explanation */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-white/85 p-5 border border-[#E1ECFC]">
            <div className="text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
              Buffer Formula
            </div>
            <div className="mt-3 text-sm font-medium text-[#102B50]/75">
              Remaining Buffer = Original Buffer − Train Delay
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-lg font-extrabold text-[#102B50]">
              <span>{risk.original_buffer_minutes} min</span>
              <span className="text-[#102B50]/40">−</span>
              <span>{risk.delay_minutes} min</span>
              <span className="text-[#102B50]/40">=</span>
              <span style={{ color: riskStyle.hex }}>
                {risk.remaining_buffer_minutes} min
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold">
              <span className="rounded-full bg-[#E7F9F1] px-2.5 py-1 text-[#147D50]">
                LOW: 30+ min
              </span>
              <span className="rounded-full bg-[#FEF5E6] px-2.5 py-1 text-[#9A5E04]">
                MEDIUM: 10–29 min
              </span>
              <span className="rounded-full bg-[#FDECEF] px-2.5 py-1 text-[#B52635]">
                HIGH: Below 10 min
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl bg-white/85 p-5 border border-[#E1ECFC]">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
                What This Means For You
              </div>
              <h3 className="mt-2 text-base font-bold text-[#102B50]">
                {risk.headline}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#102B50]/75">
                {risk.explanation}
              </p>
              <p className="mt-2 text-xs font-medium text-[#102B50]/65">
                Recommendation: {risk.recommendation}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("recovery")}
              className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2463dc] transition-colors"
            >
              View Recovery Options
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-[#EAF2FF]/60 p-3 text-xs text-[#102B50]/70">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3478F6]" />
          <span>
            Prototype thresholds only — these buffer bands (30 minutes / 10 minutes) are simulated rules for demonstration and not official railway standards.
          </span>
        </div>
      </motion.section>

      {/* Live Synced Compact 3D Preview */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12 }}
      >
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-[#102B50]">Live 3D Route Preview</h2>
          <span className="text-xs text-[#102B50]/60">
            Track colour & train arrival position update with the slider
          </span>
        </div>
        <RailwayScene journey={journey} compact />
      </motion.section>
    </div>
  );
};
