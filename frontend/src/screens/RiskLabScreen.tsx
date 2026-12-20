import React from "react";
import { ArrowRight, Ban, Info, RotateCcw } from "lucide-react";
import type { JourneyV2, LanguageCode, ScreenId } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";

interface RiskLabScreenProps {
  journey: JourneyV2;
  language: LanguageCode;
  onUpdateSimulation: (patch: {
    delayA?: number;
    delayB?: number;
    cancelledA?: boolean;
    transferReq?: number;
  }) => void;
  onReset: () => void;
  onNavigate: (s: ScreenId) => void;
}

export const RiskLabScreen: React.FC<RiskLabScreenProps> = ({
  journey,
  language,
  onUpdateSimulation,
  onReset,
  onNavigate,
}) => {
  const t = UI_TEXT[language];
  const leg1 = journey.legs[0];
  const leg2 = journey.legs[1];
  const pc = journey.primary_connection;

  const accent =
    !pc || pc.risk_level === "LOW"
      ? "#17A57A"
      : pc.risk_level === "MEDIUM"
        ? "#D98A1A"
        : "#E05A47";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#25234A] sm:text-3xl">
            Connection Risk & What-If Simulator
          </h1>
          <p className="mt-1 text-sm text-[#77758A]">
            Test incoming delays, connecting delays, cancellations, and transfer times in real time.
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3DEF2] bg-white px-3.5 py-2 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t.actions.reset}
        </button>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="soft-card rounded-3xl p-6 space-y-6 lg:col-span-7">
          {/* Leg 1 Delay Slider */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-bold text-[#25234A]">
                First Train Delay ({leg1?.origin} → {leg1?.destination})
              </label>
              <span className="rounded-lg bg-[#FEF4E5] px-2.5 py-1 text-sm font-extrabold text-[#9C6008]">
                +{leg1?.delay_minutes ?? 0} min
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              value={leg1?.delay_minutes ?? 0}
              onChange={(e) => onUpdateSimulation({ delayA: Number(e.target.value) })}
              style={
                {
                  background: `linear-gradient(to right, ${accent} ${((leg1?.delay_minutes ?? 0) / 120) * 100}%, #E1EBF0 ${((leg1?.delay_minutes ?? 0) / 120) * 100}%)`,
                  "--slider-accent": accent,
                } as React.CSSProperties
              }
              className="fog-slider w-full"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[0, 20, 40, 45, 60, 90].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateSimulation({ delayA: val })}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    leg1?.delay_minutes === val
                      ? "bg-[#25234A] text-white border-[#25234A]"
                      : "bg-white text-[#575570] border-[#E3DEF2] hover:bg-[#EAE8FA]"
                  }`}
                >
                  {val}m
                </button>
              ))}
            </div>
          </div>

          {/* Leg 2 Connecting Train Delay */}
          {leg2 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-bold text-[#25234A]">
                  Connecting Train Delay ({leg2.origin} → {leg2.destination})
                </label>
                <span className="rounded-lg bg-[#EAE8FA] px-2.5 py-1 text-sm font-extrabold text-[#5740B5]">
                  +{leg2.delay_minutes} min
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                value={leg2.delay_minutes}
                onChange={(e) => onUpdateSimulation({ delayB: Number(e.target.value) })}
                style={
                  {
                    background: `linear-gradient(to right, #5740B5 ${(leg2.delay_minutes / 90) * 100}%, #E1EBF0 ${(leg2.delay_minutes / 90) * 100}%)`,
                    "--slider-accent": "#5740B5",
                  } as React.CSSProperties
                }
                className="fog-slider w-full"
              />
            </div>
          )}

          {/* Minimum Transfer Time */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-bold text-[#25234A]">
                Estimated Station Transfer Time
              </label>
              <span className="rounded-lg bg-[#EAE8FA] px-2.5 py-1 text-sm font-extrabold text-[#25234A]">
                {leg1?.transfer_min_required ?? 15} min
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={45}
              value={leg1?.transfer_min_required ?? 15}
              onChange={(e) => onUpdateSimulation({ transferReq: Number(e.target.value) })}
              style={
                {
                  background: `linear-gradient(to right, #7053D6 ${(((leg1?.transfer_min_required ?? 15) - 5) / 40) * 100}%, #E1EBF0 ${(((leg1?.transfer_min_required ?? 15) - 5) / 40) * 100}%)`,
                  "--slider-accent": "#7053D6",
                } as React.CSSProperties
              }
              className="fog-slider w-full"
            />
          </div>

          {/* Cancellation Toggle */}
          <label className="flex items-center justify-between rounded-2xl border border-[#F3C6BE] bg-[#FDECE9]/70 p-4 cursor-pointer">
            <div className="flex items-center gap-3">
              <Ban className="h-5 w-5 text-[#E05A47]" />
              <div>
                <div className="text-sm font-bold text-[#25234A]">
                  Simulate First Train Cancellation
                </div>
                <div className="text-xs text-[#77758A]">
                  Immediately tests emergency recovery recommendations
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(leg1?.is_cancelled)}
              onChange={(e) => onUpdateSimulation({ cancelledA: e.target.checked })}
              className="h-5 w-5 accent-[#E05A47]"
            />
          </label>
        </div>

        {/* Explainable Safety Score & Risk Summary */}
        <div className="soft-card flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
          {pc ? (
            <>
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#77758A]">
                    Connection Safety Score
                  </span>
                  <span
                    className="rounded-full px-3 py-1 text-xs font-extrabold text-white"
                    style={{ backgroundColor: accent }}
                  >
                    {pc.status_label}
                  </span>
                </div>

                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-5xl font-extrabold" style={{ color: accent }}>
                    {pc.safety_score}
                  </span>
                  <span className="text-sm font-bold text-[#77758A]">/ 100</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-2xl bg-[#F4F1FC] p-3 border border-[#E8E4F3]">
                    <div className="text-[11px] font-semibold text-[#77758A]">Remaining Buffer</div>
                    <div className="mt-0.5 text-lg font-extrabold" style={{ color: accent }}>
                      {pc.remaining_buffer_minutes} min
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F4F1FC] p-3 border border-[#E8E4F3]">
                    <div className="text-[11px] font-semibold text-[#77758A]">Est. Required</div>
                    <div className="mt-0.5 text-lg font-extrabold text-[#25234A]">
                      {pc.estimated_required_transfer_minutes} min
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-[#4D4B63]">
                  {pc.why_reasons.map((r, i) => (
                    <p key={i} className="leading-relaxed">• {r}</p>
                  ))}
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={() => onNavigate("recovery")}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7053D6] py-3 text-sm font-bold text-white hover:bg-[#5740B5]"
                >
                  {t.dashboard.viewAlternatives}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <div className="flex items-start gap-2 rounded-xl bg-[#EAE8FA] p-3 text-[11px] text-[#77758A]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5740B5]" />
                  <span>{pc.score_disclaimer} Prototype thresholds are not official railway standards.</span>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-[#77758A]">Add a connecting train leg to evaluate connection risk.</p>
          )}
        </div>
      </div>
    </div>
  );
};
