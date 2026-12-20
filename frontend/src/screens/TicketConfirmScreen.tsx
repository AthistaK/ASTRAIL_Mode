import React, { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Plus, Trash2 } from "lucide-react";
import type { DraftLeg, LanguageCode, MultiLegValidationResult } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";
import { apiV2 } from "../services/apiV2";

interface TicketConfirmScreenProps {
  language: LanguageCode;
  draftLegs: DraftLeg[];
  onUpdateDraftLeg: (localId: string, patch: Partial<DraftLeg>) => void;
  onAddBlankLeg: () => void;
  onRemoveDraftLeg: (localId: string) => void;
  onBack: () => void;
  onConfirm: () => Promise<void>;
}

export const TicketConfirmScreen: React.FC<TicketConfirmScreenProps> = ({
  language,
  draftLegs,
  onUpdateDraftLeg,
  onAddBlankLeg,
  onRemoveDraftLeg,
  onBack,
  onConfirm,
}) => {
  const t = UI_TEXT[language];
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState<MultiLegValidationResult | null>(null);

  // Live multi-leg continuity & connection time validation
  useEffect(() => {
    if (draftLegs.length === 0) {
      setValidation(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiV2.validateTickets(
          draftLegs.map((l) => ({
            train_number: l.train_number,
            origin: l.origin,
            destination: l.destination,
            boarding_station: l.boarding_station || l.origin,
            scheduled_departure: l.scheduled_departure,
            scheduled_arrival: l.scheduled_arrival,
            transfer_min_required: l.transfer_min_required,
            boarding_cutoff_min: l.boarding_cutoff_min,
          }))
        );
        setValidation(res);
      } catch {
        setValidation(null);
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [draftLegs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (validation && !validation.valid) {
      setError(validation.errors[0] || "Please fix missing or unclear fields before continuing.");
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your journey. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = (val: string) =>
    `w-full rounded-xl border px-3 py-2 text-sm font-medium text-[#25234A] focus:outline-none focus:ring-2 ${
      !val.trim()
        ? "border-[#E8B15E] bg-[#FFFBF2] focus:border-[#D98A1A] focus:ring-[#D98A1A]/15"
        : "border-[#DDD7F0] bg-white focus:border-[#7053D6] focus:ring-[#7053D6]/15"
    }`;

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-bold text-[#77758A] hover:text-[#25234A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Upload
          </button>
          <h1 className="text-2xl font-extrabold text-[#25234A]">Review & Confirm Journey</h1>
          <p className="text-sm text-[#575570]">
            Check every detail in order. Highlighted boxes need your attention.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddBlankLeg}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3DEF2] bg-white px-4 py-2 text-xs font-bold text-[#25234A] hover:bg-[#EAE8FA]"
        >
          <Plus className="h-4 w-4 text-[#7053D6]" />
          {t.actions.addTicket}
        </button>
      </div>

      {/* Automatic Connection Validation Summary */}
      {validation && (validation.errors.length > 0 || validation.warnings.length > 0 || validation.connections.length > 0) && (
        <div className="space-y-2.5">
          {validation.errors.length > 0 && (
            <div className="rounded-xl border border-[#F3C6BE] bg-[#FDECE9] p-4 text-xs text-[#9C2F20] space-y-1">
              <div className="font-bold">Please fix these items before confirming:</div>
              {validation.errors.map((err, i) => (
                <div key={i}>• {err}</div>
              ))}
            </div>
          )}
          {validation.warnings.length > 0 && (
            <div className="rounded-xl border border-[#F3D5A3] bg-[#FEF4E5] p-4 text-xs text-[#8A5408] space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4" />
                Please double-check these connections:
              </div>
              {validation.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}
          {validation.connections.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {validation.connections.map((c) => (
                <div
                  key={`${c.from_leg}-${c.to_leg}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E3DEF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#25234A]"
                >
                  <Clock className="h-3.5 w-3.5 text-[#5740B5]" />
                  <span>
                    {c.station}: <strong>{c.buffer_minutes} min</strong> between trains
                    {c.is_overnight ? " (overnight)" : ""} · ~{c.estimated_required_minutes} min estimated needed
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editable Legs */}
      {draftLegs.map((leg, idx) => (
        <section key={leg.local_id} className="rounded-2xl border border-[#E3DEF2] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#7053D6] px-2.5 py-1 text-xs font-bold text-white">
                Train {idx + 1}
              </span>
              <span className="text-xs font-medium text-[#77758A]">
                Read via: {leg.extraction_source}
              </span>
            </div>
            {draftLegs.length > 1 && (
              <button
                type="button"
                onClick={() => onRemoveDraftLeg(leg.local_id)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#B33A28] hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t.actions.remove}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">Train Number *</label>
              <input
                type="text"
                value={leg.train_number}
                onChange={(e) => onUpdateDraftLeg(leg.local_id, { train_number: e.target.value })}
                placeholder="e.g., 12636"
                className={inputClass(leg.train_number)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">Train Name</label>
              <input
                type="text"
                value={leg.train_name}
                onChange={(e) => onUpdateDraftLeg(leg.local_id, { train_name: e.target.value })}
                placeholder="e.g., Pandian Express"
                className={inputClass("ok")}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">Journey Date</label>
              <input
                type="text"
                value={leg.journey_date}
                onChange={(e) => onUpdateDraftLeg(leg.local_id, { journey_date: e.target.value })}
                placeholder="DD-MM-YYYY"
                className={inputClass("ok")}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">Boarding Station *</label>
              <input
                type="text"
                value={leg.origin}
                onChange={(e) =>
                  onUpdateDraftLeg(leg.local_id, { origin: e.target.value, boarding_station: e.target.value })
                }
                placeholder="Station name"
                className={inputClass(leg.origin)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">Destination Station *</label>
              <input
                type="text"
                value={leg.destination}
                onChange={(e) => onUpdateDraftLeg(leg.local_id, { destination: e.target.value })}
                placeholder="Station name"
                className={inputClass(leg.destination)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">
                Est. Transfer Needed (min)
              </label>
              <input
                type="number"
                min={5}
                max={90}
                value={leg.transfer_min_required}
                onChange={(e) =>
                  onUpdateDraftLeg(leg.local_id, { transfer_min_required: Number(e.target.value) || 15 })
                }
                className={inputClass("ok")}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">Departure Time *</label>
              <input
                type="text"
                value={leg.scheduled_departure}
                onChange={(e) => onUpdateDraftLeg(leg.local_id, { scheduled_departure: e.target.value })}
                placeholder="5:00 PM or 17:00"
                className={inputClass(leg.scheduled_departure)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#575570] mb-1">Arrival Time *</label>
              <input
                type="text"
                value={leg.scheduled_arrival}
                onChange={(e) => onUpdateDraftLeg(leg.local_id, { scheduled_arrival: e.target.value })}
                placeholder="8:00 PM or 20:00"
                className={inputClass(leg.scheduled_arrival)}
              />
            </div>
          </div>
        </section>
      ))}

      {error && (
        <div className="rounded-xl border border-[#F3C6BE] bg-[#FDECE9] p-3.5 text-sm font-semibold text-[#B33A28]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-[#E3DEF2] bg-white px-5 py-3 text-sm font-bold text-[#25234A] hover:bg-[#EAE8FA]"
        >
          Back
        </button>
        <button
          type="submit"
          disabled={submitting || draftLegs.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#7053D6] px-6 py-3 text-sm font-bold text-white hover:bg-[#5740B5] disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4" />
          {submitting ? "Starting..." : t.actions.confirmActivate}
        </button>
      </div>
    </form>
  );
};
