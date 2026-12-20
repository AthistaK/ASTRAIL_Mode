import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Columns2, Info, X } from "lucide-react";
import type { JourneyV2, LanguageCode, RecoveryAlternative } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";

interface RecoveryV2ScreenProps {
  journey: JourneyV2;
  language: LanguageCode;
}

export const RecoveryV2Screen: React.FC<RecoveryV2ScreenProps> = ({ journey, language }) => {
  const t = UI_TEXT[language];
  const [compare, setCompare] = useState(false);
  const [selected, setSelected] = useState<RecoveryAlternative | null>(null);
  const pc = journey.primary_connection;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#25234A] sm:text-3xl">
            Smart Recovery Planner
          </h1>
          <p className="mt-1 text-sm text-[#77758A]">
            Compare feasible backup trains. ASTRAIL never books, cancels, or modifies tickets automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCompare((c) => !c)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
            compare
              ? "bg-[#25234A] text-white border-[#25234A]"
              : "bg-white text-[#25234A] border-[#E3DEF2] hover:bg-[#EAE8FA]"
          }`}
        >
          <Columns2 className="h-4 w-4" />
          {compare ? t.actions.cardView : t.actions.compare}
        </button>
      </div>

      {pc && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
            pc.risk_level === "LOW"
              ? "border-[#BFE8DE] bg-[#E6F7F1] text-[#0C7A6F]"
              : pc.risk_level === "MEDIUM"
                ? "border-[#F3D5A3] bg-[#FEF4E5] text-[#8A5408]"
                : "border-[#F3C6BE] bg-[#FDECE9] text-[#B33A28]"
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm font-bold">
            {pc.risk_level === "LOW" ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
            <span>
              {pc.headline} — {pc.remaining_buffer_minutes} min remaining at {pc.station}.
            </span>
          </div>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A5408]">
            Simulated Recommendations
          </span>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-2xl border border-[#E3DEF2] bg-white p-3.5 text-xs text-[#575570]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#5740B5]" />
        <span>
          These alternative trains are <strong>simulated recommendations</strong> for demonstration — not verified live schedules or seat availability. Always confirm through official railway channels.
        </span>
      </div>

      {journey.alternatives.length === 0 ? (
        <div className="soft-card rounded-3xl p-8 text-center text-sm text-[#77758A]">
          Add a connecting train leg to compute alternative recovery plans.
        </div>
      ) : compare ? (
        <div className="soft-card overflow-hidden rounded-3xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-[#F4F1FC] text-xs font-bold uppercase tracking-wider text-[#77758A]">
                <tr>
                  <th className="px-5 py-4">Detail</th>
                  {journey.alternatives.map((a) => (
                    <th key={a.id} className="px-5 py-4 text-[#25234A]">
                      {a.option_label}: {a.train_name}
                      {a.recommended && (
                        <span className="ml-2 rounded-full bg-[#7053D6] px-2 py-0.5 text-[10px] text-white normal-case">
                          Safest
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E4F3]">
                <tr>
                  <td className="px-5 py-3 font-semibold text-[#77758A]">Departure</td>
                  {journey.alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3 font-bold text-[#25234A]">{a.departure}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-semibold text-[#77758A]">Arrival</td>
                  {journey.alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3 font-bold text-[#25234A]">{a.arrival}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-semibold text-[#77758A]">Waiting Time</td>
                  {journey.alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3 font-bold text-[#5740B5]">{a.waiting_time_label}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-semibold text-[#77758A]">Feasibility</td>
                  {journey.alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3 font-bold">{a.feasibility}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-5 py-3 font-semibold text-[#77758A]">Reason</td>
                  {journey.alternatives.map((a) => (
                    <td key={a.id} className="px-5 py-3 text-xs text-[#575570]">{a.explanation}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {journey.alternatives.map((alt) => (
            <article
              key={alt.id}
              className={`soft-card soft-card-hover flex flex-col justify-between rounded-3xl p-6 ${
                alt.recommended ? "ring-2 ring-[#7053D6]/30" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#5740B5]">
                    {alt.option_label} · SIMULATED
                  </span>
                  <div className="flex gap-1.5">
                    {alt.recommended && (
                      <span className="rounded-full bg-[#7053D6] px-2.5 py-0.5 text-[10px] font-bold text-white">
                        Safest Option
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        alt.feasibility === "FEASIBLE"
                          ? "bg-[#E6F7F1] text-[#0C7A6F]"
                          : alt.feasibility === "TIGHT"
                            ? "bg-[#FEF4E5] text-[#9C6008]"
                            : "bg-[#FDECE9] text-[#B33A28]"
                      }`}
                    >
                      {alt.feasibility}
                    </span>
                  </div>
                </div>

                <h2 className="mt-3 text-lg font-extrabold text-[#25234A]">{alt.train_name}</h2>
                <p className="text-xs text-[#77758A]">
                  {alt.origin} → {alt.destination} · {alt.train_number}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#F4F1FC] p-3.5 border border-[#E8E4F3]">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#77758A]">Departs</div>
                    <div className="text-sm font-extrabold text-[#25234A]">{alt.departure}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#77758A]">Arrives</div>
                    <div className="text-sm font-extrabold text-[#25234A]">{alt.arrival}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#77758A]">Wait</div>
                    <div className="text-sm font-extrabold text-[#5740B5]">{alt.waiting_time_label}</div>
                  </div>
                </div>

                <p className="mt-3 text-sm text-[#575570]">{alt.explanation}</p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#E8E4F3] pt-4">
                <span className="text-[11px] text-[#77758A]">Not bookable</span>
                <button
                  type="button"
                  onClick={() => setSelected(alt)}
                  className="rounded-xl bg-[#25234A] px-4 py-2 text-xs font-bold text-white hover:bg-[#353168]"
                >
                  View Details
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#25234A]/35 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl border border-[#E3DEF2]">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded-full bg-[#FEF4E5] px-2.5 py-0.5 text-[10px] font-bold text-[#9C6008]">
                  Simulated Preview Only
                </span>
                <h3 className="mt-2 text-lg font-extrabold text-[#25234A]">{selected.train_name}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-lg p-1 hover:bg-[#EAE8FA]">
                <X className="h-5 w-5 text-[#77758A]" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between rounded-xl bg-[#F4F1FC] p-3">
                <span className="text-[#77758A]">Route</span>
                <span className="font-bold text-[#25234A]">{selected.origin} → {selected.destination}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-[#F4F1FC] p-3">
                <span className="text-[#77758A]">Departure / Arrival</span>
                <span className="font-bold text-[#25234A]">{selected.departure} → {selected.arrival}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-[#F4F1FC] p-3">
                <span className="text-[#77758A]">Estimated Wait</span>
                <span className="font-bold text-[#5740B5]">{selected.waiting_time_label}</span>
              </div>
            </div>
            <p className="mt-4 text-xs text-[#77758A]">{selected.disclaimer}</p>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="mt-5 w-full rounded-xl bg-[#7053D6] py-2.5 text-sm font-bold text-white hover:bg-[#5740B5]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
