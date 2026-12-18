import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Clock, TrainFront, ArrowDownUp, AlertCircle } from "lucide-react";
import type { JourneyResponse, PageId } from "../types/journey";
import { RISK_STYLES } from "../utils/riskStyles";

interface DetailsPageProps {
  journey: JourneyResponse;
  onNavigate: (page: PageId) => void;
}

export const DetailsPage: React.FC<DetailsPageProps> = ({ journey, onNavigate }) => {
  const { first_train, connecting_train, risk } = journey;
  const riskStyle = RISK_STYLES[risk.risk_level];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#102B50] sm:text-3xl">
            Journey Details
          </h1>
          <p className="mt-1 text-sm text-[#102B50]/65">
            Complete timeline and transfer buffer calculation for your single trip.
          </p>
        </div>
        <span
          className={`inline-flex w-fit items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold ${riskStyle.badgeBg}`}
        >
          <span className={`h-2 w-2 rounded-full ${riskStyle.dot}`} />
          {risk.label} · {risk.remaining_buffer_minutes} min buffer
        </span>
      </motion.div>

      {/* Buffer Calculation Summary Card */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.06 }}
        className="glass-card rounded-3xl p-6"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
          <Clock className="h-4 w-4 text-[#3478F6]" />
          Connection Time Calculation (Chennai Interchange)
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Original Buffer */}
          <div className="rounded-2xl bg-[#F4F8FF] p-4 border border-[#E1ECFC]">
            <div className="text-xs font-bold uppercase tracking-wide text-[#102B50]/55">
              Scheduled Plan
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#102B50]/70">Scheduled arrival</span>
                <span className="font-semibold text-[#102B50]">
                  {first_train.scheduled_arrival}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#102B50]/70">Connecting departure</span>
                <span className="font-semibold text-[#102B50]">
                  {connecting_train.scheduled_departure}
                </span>
              </div>
              <div className="border-t border-[#D7E4F8] pt-2 flex justify-between items-center">
                <span className="font-semibold text-[#102B50]">Original transfer buffer</span>
                <span className="rounded-lg bg-[#EAF2FF] px-2.5 py-1 text-sm font-extrabold text-[#3478F6]">
                  {risk.original_buffer_minutes} min
                </span>
              </div>
            </div>
          </div>

          {/* Current Estimated Buffer */}
          <div className={`rounded-2xl p-4 border ${riskStyle.softBg} ${riskStyle.border}`}>
            <div className="text-xs font-bold uppercase tracking-wide text-[#102B50]/65">
              Current Estimate
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#102B50]/75">Estimated arrival</span>
                <span className="font-semibold text-[#102B50]">
                  {first_train.estimated_arrival}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#102B50]/75">Applied delay</span>
                <span className="font-semibold text-[#102B50]">
                  +{first_train.delay_minutes} min
                </span>
              </div>
              <div className="border-t border-[#102B50]/10 pt-2 flex justify-between items-center">
                <span className="font-semibold text-[#102B50]">Remaining transfer buffer</span>
                <span
                  className="rounded-lg bg-white/80 px-2.5 py-1 text-sm font-extrabold"
                  style={{ color: riskStyle.hex }}
                >
                  {risk.remaining_buffer_minutes} min
                </span>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs text-[#102B50]/60">
          Calculation: {risk.original_buffer_minutes} min original buffer − {first_train.delay_minutes} min delay ={" "}
          <strong className="text-[#102B50]">{risk.remaining_buffer_minutes} min remaining</strong>.
        </p>
      </motion.section>

      {/* Visual Vertical Timeline */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12 }}
        className="glass-card rounded-3xl p-6 sm:p-7"
      >
        <h2 className="text-base font-bold text-[#102B50]">Visual Route Timeline</h2>

        <div className="relative mt-6 space-y-6 pl-9 before:absolute before:bottom-4 before:left-[15px] before:top-4 before:w-[2px] before:bg-gradient-to-b before:from-[#3478F6] before:via-[#F4A623] before:to-[#CBD9EE]">
          {/* First Journey Leg */}
          <div className="relative">
            <span className="absolute -left-9 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#3478F6] text-white shadow-sm ring-4 ring-white">
              <TrainFront className="h-4 w-4" />
            </span>

            <div className="rounded-2xl bg-[#F4F8FF] p-5 border border-[#E1ECFC]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#3478F6]">
                    First Journey
                  </div>
                  <h3 className="mt-0.5 text-lg font-extrabold text-[#102B50]">
                    {first_train.origin} → {first_train.destination}
                  </h3>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#102B50] border border-[#DCE8FA]">
                  Train {first_train.train_number} · {first_train.train_name}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-white p-3 border border-[#E6EFFC]">
                  <div className="text-[11px] font-medium text-[#102B50]/55">Scheduled dep.</div>
                  <div className="mt-1 text-sm font-bold text-[#102B50]">
                    {first_train.scheduled_departure}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 border border-[#E6EFFC]">
                  <div className="text-[11px] font-medium text-[#102B50]/55">Scheduled arr.</div>
                  <div className="mt-1 text-sm font-bold text-[#102B50]">
                    {first_train.scheduled_arrival}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 border border-[#E6EFFC]">
                  <div className="text-[11px] font-medium text-[#102B50]/55">Estimated arr.</div>
                  <div className="mt-1 text-sm font-bold" style={{ color: riskStyle.hex }}>
                    {first_train.estimated_arrival}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 border border-[#E6EFFC]">
                  <div className="text-[11px] font-medium text-[#102B50]/55">Delay</div>
                  <div className="mt-1 text-sm font-bold" style={{ color: riskStyle.hex }}>
                    {first_train.delay_minutes === 0
                      ? "On time"
                      : `+${first_train.delay_minutes} min`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Interchange Transfer Stop */}
          <div className="relative">
            <span
              className="absolute -left-9 top-1 flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm ring-4 ring-white"
              style={{ backgroundColor: riskStyle.hex }}
            >
              <ArrowDownUp className="h-4 w-4" />
            </span>

            <div className={`rounded-2xl border p-4 ${riskStyle.softBg} ${riskStyle.border}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-[#102B50]">
                    Interchange at Chennai
                  </div>
                  <div className="text-xs text-[#102B50]/75 mt-0.5">
                    {risk.connection_missed
                      ? `Arrives ${Math.abs(risk.remaining_buffer_minutes)} minutes after connecting departure.`
                      : `${risk.remaining_buffer_minutes} minutes left to transfer between platforms.`}
                  </div>
                </div>
                <span className={`rounded-full border px-3 py-1 text-xs font-bold ${riskStyle.badgeBg}`}>
                  {risk.label}
                </span>
              </div>
            </div>
          </div>

          {/* Connecting Journey Leg */}
          <div className="relative">
            <span
              className="absolute -left-9 top-1 flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm ring-4 ring-white"
              style={{ backgroundColor: risk.risk_level === "LOW" ? "#22B879" : "#102B50" }}
            >
              <TrainFront className="h-4 w-4" />
            </span>

            <div className="rounded-2xl bg-[#F4F8FF] p-5 border border-[#E1ECFC]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
                    Second Journey (Connecting)
                  </div>
                  <h3 className="mt-0.5 text-lg font-extrabold text-[#102B50]">
                    {connecting_train.origin} → {connecting_train.destination}
                  </h3>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#102B50] border border-[#DCE8FA]">
                  Train {connecting_train.train_number} · {connecting_train.train_name}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-white p-3 border border-[#E6EFFC]">
                  <div className="text-[11px] font-medium text-[#102B50]/55">Scheduled dep.</div>
                  <div className="mt-1 text-sm font-bold text-[#102B50]">
                    {connecting_train.scheduled_departure}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 border border-[#E6EFFC]">
                  <div className="text-[11px] font-medium text-[#102B50]/55">Scheduled arr.</div>
                  <div className="mt-1 text-sm font-bold text-[#102B50]">
                    {connecting_train.scheduled_arrival}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3 border border-[#E6EFFC] col-span-2 sm:col-span-1">
                  <div className="text-[11px] font-medium text-[#102B50]/55">Connection status</div>
                  <div className="mt-1 text-sm font-bold" style={{ color: riskStyle.hex }}>
                    {risk.second_leg_status}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6EFFC] pt-5">
          <div className="flex items-center gap-2 text-xs text-[#102B50]/60">
            <AlertCircle className="h-4 w-4 text-[#F4A623]" />
            All timings shown are fictional simulation data.
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("risk")}
              className="rounded-xl border border-[#D4E2F7] bg-white px-4 py-2 text-sm font-semibold text-[#102B50] hover:bg-[#EAF2FF] transition-colors"
            >
              Adjust Delay
            </button>
            <button
              type="button"
              onClick={() => onNavigate("recovery")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2463dc] transition-colors"
            >
              View Alternatives
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.section>
    </div>
  );
};
