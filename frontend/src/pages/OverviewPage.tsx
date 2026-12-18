import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles, ShieldAlert, Route as RouteIcon } from "lucide-react";
import type { JourneyResponse, PageId } from "../types/journey";
import { RailwayScene } from "../components/RailwayScene";
import { RISK_STYLES } from "../utils/riskStyles";
import { TRANSLATIONS } from "../i18n/translations";

interface OverviewPageProps {
  journey: JourneyResponse;
  onNavigate: (page: PageId) => void;
  onSimulateDelay: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  journey,
  onNavigate,
  onSimulateDelay,
}) => {
  const { risk, first_train, connecting_train, settings } = journey;
  const riskStyle = RISK_STYLES[risk.risk_level];
  const t = TRANSLATIONS[settings.language];

  const bufferDisplay =
    risk.remaining_buffer_minutes < 0
      ? `${risk.remaining_buffer_minutes} minutes (missed)`
      : `${risk.remaining_buffer_minutes} minutes`;

  return (
    <div className="space-y-6">
      {/* Minimal Hero Title */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="text-center pt-2 pb-1"
      >
        <h1 className="text-3xl font-extrabold tracking-tight text-[#102B50] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
          {t.heroTitle}
        </h1>
        <p className="mt-2 text-sm font-medium text-[#102B50]/65 sm:text-base">
          {t.heroSubtitle}
        </p>
      </motion.section>

      {/* Interactive 3D Railway Simulation */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.06 }}
      >
        <RailwayScene journey={journey} onSimulateDelay={onSimulateDelay} />
      </motion.section>

      {/* Exactly Three Balanced, Uncluttered Sections Below the 3D Scene */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* A. CONNECTION RISK */}
        <motion.article
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.12 }}
          className="glass-card flex flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-glass-hover"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
                <ShieldAlert className="h-4 w-4" style={{ color: riskStyle.hex }} />
                {t.cards.connectionRisk}
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${riskStyle.badgeBg}`}
              >
                <span className={`h-2 w-2 rounded-full ${riskStyle.dot}`} />
                {risk.label}
              </span>
            </div>

            <div className="mt-5">
              <div className="text-xs font-medium text-[#102B50]/60">
                {t.cards.remainingBuffer}
              </div>
              <div
                className="mt-1 text-3xl font-extrabold tracking-tight"
                style={{ color: riskStyle.hex }}
              >
                {bufferDisplay}
              </div>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#102B50]/75">
              {risk.explanation}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("risk")}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#3478F6] hover:text-[#102B50] transition-colors"
          >
            Open risk simulator
            <ArrowRight className="h-4 w-4" />
          </button>
        </motion.article>

        {/* B. SMART SUGGESTION */}
        <motion.article
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.18 }}
          className="glass-card flex flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-glass-hover"
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
              <Sparkles className="h-4 w-4 text-[#3478F6]" />
              {t.cards.smartSuggestion}
            </div>

            <h2 className="mt-5 text-xl font-bold leading-snug text-[#102B50]">
              {risk.risk_level === "LOW"
                ? "Your current connection is on track."
                : "Consider an alternative train from Chennai to Bengaluru."}
            </h2>

            <p className="mt-2.5 text-sm leading-relaxed text-[#102B50]/75">
              {risk.recommendation}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("recovery")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3478F6] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#2463dc] transition-colors"
            >
              {t.cards.viewAlternatives}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </motion.article>

        {/* C. YOUR ROUTE */}
        <motion.article
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.24 }}
          className="glass-card flex flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-glass-hover"
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#102B50]/55">
              <RouteIcon className="h-4 w-4 text-[#102B50]/70" />
              {t.cards.yourRoute}
            </div>

            <div className="mt-5 space-y-4">
              {/* Leg 1 */}
              <div className="rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#E1ECFC]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#102B50]">
                    Madurai → Chennai
                  </span>
                  <span className="rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#3478F6]">
                    {first_train.train_number}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#102B50]/70">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor:
                          risk.delay_minutes <= 20 ? "#22B879" : "#3478F6",
                      }}
                    />
                    {risk.first_leg_status}
                  </span>
                  <span className="font-semibold text-[#102B50]">
                    Est. {first_train.estimated_arrival}
                  </span>
                </div>
              </div>

              {/* Leg 2 */}
              <div className="rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#E1ECFC]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#102B50]">
                    Chennai → Bengaluru
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#102B50]/70 border border-[#E1ECFC]">
                    {connecting_train.train_number}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#102B50]/70">
                  <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: riskStyle.hex }}>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: riskStyle.hex }}
                    />
                    {risk.second_leg_status}
                  </span>
                  <span className="font-semibold text-[#102B50]">
                    Dep. {connecting_train.scheduled_departure}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("details")}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#3478F6] hover:text-[#102B50] transition-colors"
          >
            View full timeline
            <ArrowRight className="h-4 w-4" />
          </button>
        </motion.article>
      </section>
    </div>
  );
};
