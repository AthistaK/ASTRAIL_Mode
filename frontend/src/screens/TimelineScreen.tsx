import React from "react";
import { ArrowDownUp, ArrowRight, TrainFront, Ban } from "lucide-react";
import type { JourneyV2, LanguageCode, ScreenId } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";

interface TimelineScreenProps {
  journey: JourneyV2;
  language: LanguageCode;
  onNavigate: (s: ScreenId) => void;
}

export const TimelineScreen: React.FC<TimelineScreenProps> = ({
  journey,
  language,
  onNavigate,
}) => {
  const t = UI_TEXT[language];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#25234A] sm:text-3xl">
            {t.nav.timeline}
          </h1>
          <p className="mt-1 text-sm text-[#77758A]">
            {journey.title} · {journey.legs.length} train leg(s), {journey.connections.length} connection(s) monitored independently.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("upload")}
          className="rounded-xl border border-[#E3DEF2] bg-white px-4 py-2 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA]"
        >
          {t.actions.addTicket}
        </button>
      </div>

      <div className="soft-card rounded-3xl p-6 sm:p-8">
        <div className="relative space-y-6 pl-10 before:absolute before:bottom-4 before:left-[17px] before:top-4 before:w-[2px] before:bg-[#E3DEF2]">
          {journey.legs.map((leg, idx) => {
            const connAfter = journey.connections[idx];
            const accent =
              !connAfter
                ? "#7053D6"
                : connAfter.risk_level === "LOW"
                  ? "#17A57A"
                  : connAfter.risk_level === "MEDIUM"
                    ? "#D98A1A"
                    : "#E05A47";

            return (
              <React.Fragment key={leg.id}>
                <div className="relative">
                  <span
                    className={`absolute -left-10 top-1 flex h-9 w-9 items-center justify-center rounded-full text-white ring-4 ring-white shadow-sm ${
                      leg.is_cancelled ? "bg-[#E05A47]" : "bg-[#5740B5]"
                    }`}
                  >
                    {leg.is_cancelled ? <Ban className="h-4 w-4" /> : <TrainFront className="h-4 w-4" />}
                  </span>

                  <div className="rounded-2xl border border-[#E8E4F3] bg-[#F8F6FE] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5740B5]">
                          Leg {idx + 1} · Train {leg.train_number}
                        </span>
                        <h2 className="mt-0.5 text-lg font-extrabold text-[#25234A]">
                          {leg.origin} → {leg.destination}
                        </h2>
                        <div className="text-xs text-[#77758A]">{leg.train_name}</div>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          leg.is_cancelled
                            ? "bg-[#FDECE9] text-[#B33A28]"
                            : leg.delay_minutes > 0
                              ? "bg-[#FEF4E5] text-[#9C6008]"
                              : "bg-[#E6F7F1] text-[#0C7A6F]"
                        }`}
                      >
                        {leg.is_cancelled ? "Cancelled" : leg.delay_minutes > 0 ? `+${leg.delay_minutes} min delay` : "On time"}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl bg-white p-3 border border-[#E8E4F3]">
                        <div className="text-[11px] text-[#77758A]">Sched. Departure</div>
                        <div className="mt-0.5 text-sm font-bold text-[#25234A]">{leg.scheduled_departure}</div>
                      </div>
                      <div className="rounded-xl bg-white p-3 border border-[#E8E4F3]">
                        <div className="text-[11px] text-[#77758A]">Sched. Arrival</div>
                        <div className="mt-0.5 text-sm font-bold text-[#25234A]">{leg.scheduled_arrival}</div>
                      </div>
                      <div className="rounded-xl bg-white p-3 border border-[#E8E4F3]">
                        <div className="text-[11px] text-[#77758A]">Est. Arrival</div>
                        <div className="mt-0.5 text-sm font-bold text-[#25234A]">{leg.estimated_arrival}</div>
                      </div>
                      <div className="rounded-xl bg-white p-3 border border-[#E8E4F3]">
                        <div className="text-[11px] text-[#77758A]">Platform</div>
                        <div className="mt-0.5 text-sm font-bold text-[#77758A]">
                          {leg.platform_verified && leg.platform ? `P${leg.platform}` : "Unverified"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {connAfter && (
                  <div className="relative">
                    <span
                      className="absolute -left-10 top-1 flex h-9 w-9 items-center justify-center rounded-full text-white ring-4 ring-white shadow-sm"
                      style={{ backgroundColor: accent }}
                    >
                      <ArrowDownUp className="h-4 w-4" />
                    </span>

                    <div
                      className="rounded-2xl border p-4"
                      style={{
                        borderColor: `${accent}55`,
                        backgroundColor: `${accent}12`,
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold text-[#25234A]">
                            Transfer at {connAfter.station}
                          </div>
                          <div className="text-xs text-[#4D4B63]">
                            Original buffer: {connAfter.original_buffer_minutes} min · Remaining:{" "}
                            <strong>{connAfter.remaining_buffer_minutes} min</strong> · Score: {connAfter.safety_score}/100
                          </div>
                        </div>
                        <span
                          className="rounded-full px-3 py-1 text-xs font-extrabold text-white"
                          style={{ backgroundColor: accent }}
                        >
                          {connAfter.status_label}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        <div className="mt-7 flex flex-wrap justify-end gap-2.5 border-t border-[#E8E4F3] pt-5">
          <button
            type="button"
            onClick={() => onNavigate("risk")}
            className="rounded-xl border border-[#E3DEF2] bg-white px-4 py-2 text-sm font-bold text-[#25234A] hover:bg-[#EAE8FA]"
          >
            Test What-If Scenarios
          </button>
          <button
            type="button"
            onClick={() => onNavigate("recovery")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7053D6] px-4 py-2 text-sm font-bold text-white hover:bg-[#5740B5]"
          >
            {t.dashboard.viewAlternatives}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
