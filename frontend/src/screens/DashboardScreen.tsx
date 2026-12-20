import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Info,
  TrainFront,
  Upload,
  Volume2,
  WifiOff,
} from "lucide-react";
import type { JourneyV2, LanguageCode, ScreenId } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";
import { speakText } from "../utils/speech";
import { DynamicRailwayScene } from "../components/DynamicRailwayScene";

interface DashboardScreenProps {
  journey: JourneyV2 | null;
  language: LanguageCode;
  offlineCachedAt: string | null;
  onNavigate: (s: ScreenId) => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  journey,
  language,
  offlineCachedAt,
  onNavigate,
}) => {
  const t = UI_TEXT[language];
  const [whyOpen, setWhyOpen] = useState(false);

  // Honest Empty State (when passenger has not yet uploaded/confirmed a real ticket)
  if (!journey || journey.legs.length === 0) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#E3DEF2] bg-white p-8 text-center sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4F1FC] text-[#7053D6] border border-[#E8E4F3]">
          <TrainFront className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-[#25234A]">{t.dashboard.emptyTitle}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#575570]">
          {t.dashboard.emptyDesc}
        </p>
        <button
          type="button"
          data-tour="upload-ticket-btn"
          onClick={() => onNavigate("upload")}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#7053D6] px-6 py-3 text-sm font-bold text-white hover:bg-[#5740B5]"
        >
          <Upload className="h-4 w-4" />
          {t.dashboard.uploadFirstBtn}
        </button>
      </div>
    );
  }

  const leg1 = journey.legs[0];
  const pc = journey.primary_connection;
  const hasLive = journey.data_source === "LIVE_PROVIDER";

  // Accessible status visual (NEVER color alone — always icon + text!)
  const statusMeta = !pc
    ? {
        label: hasLive ? "Single train active" : t.riskLabels.UNAVAILABLE,
        bg: "bg-[#EAE8FA]",
        border: "border-[#D3CBEF]",
        text: "text-[#5740B5]",
        icon: Info,
      }
    : leg1.is_cancelled || pc.connection_missed || pc.risk_level === "HIGH"
      ? {
          label: pc.connection_missed ? t.riskLabels.MISSED : t.riskLabels.HIGH,
          bg: "bg-[#FDECE9]",
          border: "border-[#F3C6BE]",
          text: "text-[#9C2F20]",
          icon: AlertTriangle,
        }
      : pc.risk_level === "MEDIUM"
        ? {
            label: t.riskLabels.MEDIUM,
            bg: "bg-[#FEF4E5]",
            border: "border-[#F3D5A3]",
            text: "text-[#8A5408]",
            icon: AlertTriangle,
          }
        : hasLive
          ? {
              label: t.riskLabels.LOW,
              bg: "bg-[#E6F7F1]",
              border: "border-[#BFE8DE]",
              text: "text-[#0C7A6F]",
              icon: CheckCircle2,
            }
          : {
              label: t.riskLabels.UNAVAILABLE,
              bg: "bg-[#EAE8FA]",
              border: "border-[#D3CBEF]",
              text: "text-[#5740B5]",
              icon: HelpCircle,
            };

  const StatusIcon = statusMeta.icon;

  const delaySentence = leg1.is_cancelled
    ? `Your first train (${leg1.train_number}) is marked cancelled.`
    : leg1.delay_minutes > 0
      ? `Your first train is delayed by ${leg1.delay_minutes} minutes.`
      : "No delay has been reported on your confirmed schedule.";

  const catchSentence = !pc
    ? "Add a connecting train ticket to check transfer time."
    : pc.headline;

  const actionSentence = pc
    ? pc.recommendation
    : "Upload your next train ticket to monitor connections.";

  const handleListen = () => {
    speakText(`${delaySentence} ${catchSentence} ${actionSentence}`, language);
  };

  return (
    <div className="space-y-4">
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#25234A] sm:text-2xl">
            {journey.title}
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#77758A]">
            <span>{t.dashboard.currentJourney}</span>
            {!hasLive && (
              <span className="rounded-full bg-[#EAE8FA] px-2 py-0.5 font-semibold text-[#5740B5]">
                Live data unavailable
              </span>
            )}
            {offlineCachedAt && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAE8FA] px-2 py-0.5 font-semibold text-[#575570]">
                <WifiOff className="h-3 w-3" />
                {t.dashboard.offlineBadge}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          data-tour="upload-ticket-btn"
          onClick={() => onNavigate("upload")}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3DEF2] bg-white px-4 py-2 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA]"
        >
          <Upload className="h-3.5 w-3.5 text-[#7053D6]" />
          Update / Add Ticket
        </button>
      </div>

      {/* Full-Width Balanced Two-Column Layout: 3D Journey + Essential Info Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* LEFT — Main Interactive 3D Railway Journey */}
        <section className="min-w-0 lg:col-span-8 2xl:col-span-9" data-tour="route-view">
          <DynamicRailwayScene
            journey={journey}
            language={language}
            heightClass="h-[360px] sm:h-[440px] lg:h-[540px]"
          />
        </section>

        {/* RIGHT — Properly Sized Essential Passenger Status Panel */}
        <aside className="min-w-0 lg:col-span-4 2xl:col-span-3 space-y-4" data-tour="connection-status">
          <div className={`rounded-2xl border ${statusMeta.border} bg-white p-5 space-y-4`}>
            {/* Status Pill (Color + Icon + Text) */}
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${statusMeta.bg} ${statusMeta.border} ${statusMeta.text}`}
              >
                <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                {statusMeta.label}
              </span>
              <button
                type="button"
                onClick={handleListen}
                aria-label={t.dashboard.speakAlert}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E3DEF2] px-2.5 py-1 text-xs font-bold text-[#7053D6] hover:bg-[#E6F7F1]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {t.dashboard.speakAlert}
              </button>
            </div>

            {/* Plain-Language 3-Point Summary */}
            <div className="space-y-3 text-sm leading-relaxed">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#77758A]">
                  1. Current train
                </div>
                <p className="mt-0.5 font-bold text-[#25234A]">{delaySentence}</p>
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#77758A]">
                  2. Next connection
                </div>
                <p className="mt-0.5 font-bold text-[#25234A]">{catchSentence}</p>
                {pc && (
                  <p className="mt-0.5 text-xs text-[#575570]">
                    You have <strong>{pc.remaining_buffer_minutes} minutes</strong>, and approximately{" "}
                    <strong>{pc.estimated_required_transfer_minutes} minutes</strong> may be needed at {pc.station}.
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-[#F4F1FC] p-3.5 border border-[#E8E4F3]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#77758A]">
                  3. {t.dashboard.recommendedLabel}
                </div>
                <p className="mt-0.5 font-bold text-[#25234A]">{actionSentence}</p>
              </div>
            </div>

            {/* One Clear Primary Action */}
            {pc ? (
              <button
                type="button"
                onClick={() =>
                  onNavigate(pc.risk_level === "LOW" && hasLive ? "timeline" : "recovery")
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7053D6] px-4 py-3 text-sm font-bold text-white hover:bg-[#5740B5]"
              >
                {pc.risk_level === "LOW" && hasLive
                  ? t.dashboard.checkDetails
                  : t.dashboard.viewAlternatives}
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate("upload")}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7053D6] px-4 py-3 text-sm font-bold text-white hover:bg-[#5740B5]"
              >
                <Upload className="h-4 w-4" />
                Add Connecting Train
              </button>
            )}

            {/* Expandable "Why is this risky?" */}
            {pc && (
              <div className="border-t border-[#E8E4F3] pt-3">
                <button
                  type="button"
                  onClick={() => setWhyOpen((o) => !o)}
                  aria-expanded={whyOpen}
                  className="flex w-full items-center justify-between text-xs font-bold text-[#575570] hover:text-[#25234A]"
                >
                  <span>{t.dashboard.whyRisky}</span>
                  {whyOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {whyOpen && (
                  <div className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#4D4B63]">
                    {pc.why_reasons.map((r, i) => (
                      <p key={i}>• {r}</p>
                    ))}
                    <p className="pt-1 text-[11px] text-[#77758A]">
                      {pc.score_disclaimer} · {pc.platform_info}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Honest Data Note */}
          {!hasLive && (
            <div className="flex items-start gap-2 rounded-xl border border-[#E3DEF2] bg-white p-3 text-xs text-[#575570]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#5740B5]" />
              <span>{t.dashboard.noLiveNote}</span>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
