import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  X,
  ArrowRight,
  TrainFront,
  Columns2,
} from "lucide-react";
import type { AlternativeTrain, JourneyResponse } from "../types/journey";
import { FEASIBILITY_STYLES, RISK_STYLES } from "../utils/riskStyles";

interface RecoveryPageProps {
  journey: JourneyResponse;
}

export const RecoveryPage: React.FC<RecoveryPageProps> = ({ journey }) => {
  const { risk, first_train, alternatives } = journey;
  const riskStyle = RISK_STYLES[risk.risk_level];
  const [selectedAlt, setSelectedAlt] = useState<AlternativeTrain | null>(null);
  const [compareMode, setCompareMode] = useState(false);

  const bannerText = risk.connection_missed
    ? "Your original connection is likely missed."
    : risk.risk_level === "LOW"
      ? "Your original connection is currently comfortable — backup options are shown below."
      : "Your original connection is at risk.";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#102B50] sm:text-3xl">
            Journey Recovery
          </h1>
          <p className="mt-1 text-sm text-[#102B50]/65">
            Simulated backup trains from Chennai to Bengaluru based on your {first_train.estimated_arrival} estimated arrival.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCompareMode((c) => !c)}
          className={`inline-flex w-fit items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
            compareMode
              ? "bg-[#102B50] text-white border-[#102B50]"
              : "bg-white text-[#102B50] border-[#D4E2F7] hover:bg-[#EAF2FF]"
          }`}
        >
          <Columns2 className="h-3.5 w-3.5" />
          {compareMode ? "Card View" : "Compare Options"}
        </button>
      </motion.div>

      {/* Status Alert Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.04 }}
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 ${riskStyle.softBg} ${riskStyle.border}`}
      >
        <div className="flex items-start gap-3">
          {risk.risk_level === "LOW" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" style={{ color: riskStyle.hex }} />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: riskStyle.hex }} />
          )}
          <div>
            <div className="text-base font-extrabold text-[#102B50]">{bannerText}</div>
            <div className="mt-0.5 text-sm text-[#102B50]/75">
              First train estimated at Chennai: <strong>{first_train.estimated_arrival}</strong> (+{risk.delay_minutes} min delay) · Remaining original buffer: <strong>{risk.remaining_buffer_minutes} min</strong>.
            </div>
          </div>
        </div>
        <span className="rounded-full bg-white/85 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#9A5E04] border border-[#F4A623]/25">
          Simulated Demo Data
        </span>
      </motion.section>

      {/* Fictional Data Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl glass-card-subtle px-4 py-3 text-xs text-[#102B50]/75">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3478F6]" />
        <span>
          <strong>Important:</strong> The trains listed below are fictional simulated examples for demonstration only. They do not represent live schedules, real seat availability, or bookable tickets.
        </span>
      </div>

      {/* Cards or Side-by-Side Comparison Table */}
      {compareMode ? (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card overflow-hidden rounded-3xl"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-[#EAF2FF]/70 text-xs font-bold uppercase tracking-wider text-[#102B50]/65">
                <tr>
                  <th className="px-5 py-4">Feature</th>
                  {alternatives.map((alt) => (
                    <th key={alt.id} className="px-5 py-4 text-[#102B50]">
                      <div className="flex items-center gap-2">
                        <span>{alt.option_label}: {alt.train_name}</span>
                        {alt.recommended && (
                          <span className="rounded-full bg-[#22B879] px-2 py-0.5 text-[10px] font-bold text-white normal-case">
                            Recommended
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EFFC]">
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-[#102B50]/70">Route</td>
                  {alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3.5 font-medium text-[#102B50]">
                      {a.origin} → {a.destination}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-[#102B50]/70">Departure</td>
                  {alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3.5 font-bold text-[#102B50]">{a.departure}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-[#102B50]/70">Estimated Arrival</td>
                  {alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3.5 font-bold text-[#102B50]">{a.arrival}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-[#102B50]/70">Wait at Chennai</td>
                  {alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3.5 font-semibold text-[#3478F6]">
                      {a.waiting_time_label}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-[#102B50]/70">Feasibility</td>
                  {alternatives.map((a) => {
                    const fs = FEASIBILITY_STYLES[a.feasibility];
                    return (
                      <td key={a.id} className="px-5 py-3.5">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${fs.badge}`}>
                          {fs.label}
                        </span>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-[#102B50]/70">Summary</td>
                  {alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3.5 text-xs leading-relaxed text-[#102B50]/75">
                      {a.explanation}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-4" />
                  {alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => setSelectedAlt(a)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2463dc] transition-colors"
                      >
                        View Journey
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </motion.section>
      ) : (
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {alternatives.map((alt, idx) => {
            const fs = FEASIBILITY_STYLES[alt.feasibility];
            return (
              <motion.article
                key={alt.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 + idx * 0.06 }}
                className={`glass-card flex flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-glass-hover ${
                  alt.recommended ? "ring-2 ring-[#3478F6]/30" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#3478F6]">
                      {alt.option_label} · SIMULATED
                    </span>
                    <div className="flex items-center gap-2">
                      {alt.recommended && (
                        <span className="rounded-full bg-[#3478F6] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          Best Fit
                        </span>
                      )}
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${fs.badge}`}>
                        {fs.label}
                      </span>
                    </div>
                  </div>

                  <h2 className="mt-3 text-xl font-extrabold text-[#102B50]">
                    {alt.train_name}
                  </h2>
                  <p className="text-xs font-medium text-[#102B50]/60">
                    {alt.origin} → {alt.destination} · Ref {alt.train_number} (fictional)
                  </p>

                  <div className="mt-5 grid grid-cols-3 gap-3 rounded-2xl bg-[#F4F8FF] p-4 border border-[#E1ECFC]">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#102B50]/55">
                        Departure
                      </div>
                      <div className="mt-1 text-base font-extrabold text-[#102B50]">
                        {alt.departure}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#102B50]/55">
                        Est. Arrival
                      </div>
                      <div className="mt-1 text-base font-extrabold text-[#102B50]">
                        {alt.arrival}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#102B50]/55">
                        Wait Time
                      </div>
                      <div className="mt-1 text-base font-extrabold text-[#3478F6]">
                        {alt.waiting_time_label}
                      </div>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-[#102B50]/75">
                    {alt.explanation}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#E6EFFC] pt-4">
                  <span className="text-[11px] text-[#102B50]/55">
                    Not a real or bookable train
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedAlt(alt)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2463dc] transition-colors"
                  >
                    View Journey
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.article>
            );
          })}
        </section>
      )}

      {/* Simulated Journey Preview Modal (NO fake booking confirmation) */}
      <AnimatePresence>
        {selectedAlt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedAlt(null)}
              className="absolute inset-0 bg-[#102B50]/35 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative z-10 w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-[#DCE8FA]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF5E6] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9A5E04] border border-[#F4A623]/25">
                    Simulated Journey Preview
                  </span>
                  <h3 className="mt-2 text-xl font-extrabold text-[#102B50]">
                    {selectedAlt.train_name}
                  </h3>
                  <p className="text-xs text-[#102B50]/60">
                    {selectedAlt.option_label} · Chennai → Bengaluru (Demo only)
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setSelectedAlt(null)}
                  className="rounded-xl p-1.5 text-[#102B50]/50 hover:bg-[#EAF2FF] hover:text-[#102B50]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between rounded-2xl bg-[#F4F8FF] p-3.5 text-sm">
                  <span className="flex items-center gap-2 text-[#102B50]/70">
                    <TrainFront className="h-4 w-4 text-[#3478F6]" />
                    Leg 1 Arrival (Chennai)
                  </span>
                  <span className="font-bold text-[#102B50]">{first_train.estimated_arrival}</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-[#F4F8FF] p-3.5 text-sm">
                  <span className="flex items-center gap-2 text-[#102B50]/70">
                    <Clock className="h-4 w-4 text-[#3478F6]" />
                    Waiting Time
                  </span>
                  <span className="font-bold text-[#3478F6]">{selectedAlt.waiting_time_label}</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-[#F4F8FF] p-3.5 text-sm">
                  <span className="text-[#102B50]/70">Alternative Departure</span>
                  <span className="font-bold text-[#102B50]">{selectedAlt.departure}</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-[#F4F8FF] p-3.5 text-sm">
                  <span className="text-[#102B50]/70">Estimated Arrival (Bengaluru)</span>
                  <span className="font-bold text-[#102B50]">{selectedAlt.arrival}</span>
                </div>
              </div>

              <p className="mt-4 rounded-xl bg-[#EAF2FF]/65 p-3 text-xs leading-relaxed text-[#102B50]/75">
                {selectedAlt.disclaimer} Check official railway channels before making any actual travel change. No booking has been made.
              </p>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedAlt(null)}
                  className="rounded-xl bg-[#102B50] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1a3f70] transition-colors"
                >
                  Close Preview
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
