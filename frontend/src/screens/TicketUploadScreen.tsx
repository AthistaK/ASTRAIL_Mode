import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  FileText,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import type { DraftLeg, LanguageCode } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";
import { apiV2 } from "../services/apiV2";

interface TicketUploadScreenProps {
  language: LanguageCode;
  draftLegs: DraftLeg[];
  onAddDraftLeg: (leg: DraftLeg) => void;
  onRemoveDraftLeg: (localId: string) => void;
  onProceedToConfirm: () => void;
}

function makeDraftFromExtracted(
  extracted: Record<string, string | null>,
  missing: string[],
  warnings: string[],
  source: string,
  ocr_status?: string
): DraftLeg {
  return {
    local_id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    pnr_number: extracted.pnr_number || "",
    train_number: extracted.train_number || "",
    train_name: extracted.train_name || "",
    origin: extracted.origin || "",
    destination: extracted.destination || "",
    boarding_station: extracted.boarding_station || extracted.origin || "",
    journey_date: extracted.journey_date || "",
    scheduled_departure: extracted.scheduled_departure || "",
    scheduled_arrival: extracted.scheduled_arrival || "",
    delay_minutes: 0,
    transfer_min_required: 15,
    boarding_cutoff_min: 5,
    extraction_source: source,
    missing_fields: missing,
    warnings,
    ocr_status,
  };
}

export const TicketUploadScreen: React.FC<TicketUploadScreenProps> = ({
  language,
  draftLegs,
  onAddDraftLeg,
  onRemoveDraftLeg,
  onProceedToConfirm,
}) => {
  const t = UI_TEXT[language];
  const [tab, setTab] = useState<"image" | "text">("image");
  const [rawText, setRawText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const currentStepTitle = draftLegs.length === 0 ? t.upload.step1Title : t.upload.step2Title;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiV2.uploadTicketOcr(file);
      const legsToAdd =
        res.extracted_legs && res.extracted_legs.length > 0
          ? res.extracted_legs
          : [{ extracted: res.extracted, missing_fields: res.missing_fields, warnings: res.warnings }];

      legsToAdd.forEach((item) => {
        onAddDraftLeg(
          makeDraftFromExtracted(
            item.extracted,
            item.missing_fields,
            item.warnings,
            res.ocr_engine === "none" ? "manual_entry" : res.ocr_engine,
            res.ocr_status
          )
        );
      });

      const countMsg = legsToAdd.length > 1 ? `${legsToAdd.length} tickets detected. ` : "";
      setNotice(`${countMsg}${res.privacy_note}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read this ticket file.");
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  };

  const handleParseText = async () => {
    if (!rawText.trim()) {
      setError("Paste your railway ticket SMS or text first.");
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiV2.parseTicketText(rawText);
      const legsToAdd =
        res.extracted_legs && res.extracted_legs.length > 0
          ? res.extracted_legs
          : [{ extracted: res.extracted, missing_fields: res.missing_fields, warnings: res.warnings }];

      legsToAdd.forEach((item) => {
        onAddDraftLeg(
          makeDraftFromExtracted(
            item.extracted,
            item.missing_fields,
            item.warnings,
            "sms_text_parser",
            res.ocr_status
          )
        );
      });
      setRawText("");
      setNotice(`${legsToAdd.length} train ticket(s) read. Review details before confirming.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read this text.");
    } finally {
      setLoading(false);
    }
  };

  const handleManualLeg = () => {
    onAddDraftLeg(
      makeDraftFromExtracted(
        {},
        ["train_number", "origin", "destination", "journey_date", "scheduled_departure", "scheduled_arrival"],
        ["Enter your ticket details manually on the next step."],
        "manual"
      )
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <span className="rounded-full bg-[#F4F1FC] px-3 py-1 text-xs font-bold text-[#5740B5]">
          Step {draftLegs.length === 0 ? "1" : "2"} · {currentStepTitle}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-[#25234A] sm:text-3xl">
          {t.upload.title}
        </h1>
        <p className="mt-1 text-sm text-[#575570]">{t.upload.subtitle}</p>
      </div>

      {/* Upload Box */}
      <div className="rounded-2xl border border-[#E3DEF2] bg-white p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 rounded-xl bg-[#EAE8FA] p-1">
          <button
            type="button"
            onClick={() => setTab("image")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold ${
              tab === "image" ? "bg-white text-[#25234A] shadow-sm" : "text-[#575570]"
            }`}
          >
            <Upload className="h-4 w-4 text-[#7053D6]" />
            {t.upload.imageTab}
          </button>
          <button
            type="button"
            onClick={() => setTab("text")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold ${
              tab === "text" ? "bg-white text-[#25234A] shadow-sm" : "text-[#575570]"
            }`}
          >
            <FileText className="h-4 w-4 text-[#5740B5]" />
            {t.upload.pasteTab}
          </button>
        </div>

        {tab === "image" ? (
          <div className="rounded-2xl border-2 border-dashed border-[#D3CBEF] bg-[#F7FAFB] p-6 sm:p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F1FC] text-[#7053D6]">
              <Camera className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-base font-bold text-[#25234A]">{currentStepTitle}</h2>
            <p className="mt-1 text-xs text-[#77758A]">{t.upload.supportedFormats}</p>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/bmp,application/pdf"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#7053D6] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5740B5] disabled:opacity-60"
              >
                <Camera className="h-4 w-4" />
                {loading ? "Reading..." : t.upload.captureBtn}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#D3CBEF] bg-white px-5 py-2.5 text-sm font-bold text-[#25234A] hover:bg-[#EAE8FA] disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                {t.upload.uploadBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block text-xs font-bold text-[#575570]">
              Paste one ticket or multiple tickets separated by a blank line / ---
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste your booking SMS or e-ticket text here..."
              className="w-full rounded-xl border border-[#DDD7F0] bg-[#F9F8FD] p-3.5 text-sm text-[#25234A] focus:border-[#7053D6] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={loading}
              onClick={handleParseText}
              className="inline-flex items-center gap-2 rounded-xl bg-[#5740B5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#49349E] disabled:opacity-60"
            >
              <FileText className="h-4 w-4" />
              {loading ? "Reading..." : t.upload.parseBtn}
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-[#F3C6BE] bg-[#FDECE9] p-3 text-xs font-semibold text-[#B33A28]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-[#DDD6F3] bg-[#F4F1FC] p-3 text-xs font-semibold text-[#5740B5]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E4F3] pt-3.5 text-xs text-[#77758A]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#7053D6]" />
            {t.upload.privacyNote}
          </span>
          <button
            type="button"
            onClick={handleManualLeg}
            className="inline-flex items-center gap-1 font-bold text-[#25234A] hover:text-[#7053D6]"
          >
            <Plus className="h-3.5 w-3.5" />
            Enter manually
          </button>
        </div>
      </div>

      {/* Added Tickets */}
      {draftLegs.length > 0 && (
        <div className="rounded-2xl border border-[#E3DEF2] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#25234A]">
              Your Added Trains ({draftLegs.length})
            </h2>
            <span className="text-xs text-[#77758A]">Add more connecting tickets if needed</span>
          </div>

          <div className="space-y-2.5">
            {draftLegs.map((leg, idx) => (
              <div
                key={leg.local_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8E4F3] bg-[#F4F1FC] p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#25234A]">
                    <span className="rounded-md bg-[#EAE8FA] px-2 py-0.5 text-[11px] font-bold text-[#5740B5]">
                      Train {idx + 1}
                    </span>
                    <span>
                      {leg.origin || "Boarding?"} → {leg.destination || "Destination?"}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#77758A]">
                    {leg.train_number ? `Train ${leg.train_number}` : "Train number needed"} ·{" "}
                    {leg.missing_fields.length > 0
                      ? `${leg.missing_fields.length} detail(s) need review`
                      : "Ready to review"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveDraftLeg(leg.local_id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#B33A28] hover:bg-[#FDECE9]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.actions.remove}
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleManualLeg}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3DEF2] bg-white px-4 py-2.5 text-sm font-bold text-[#25234A] hover:bg-[#EAE8FA]"
            >
              <Plus className="h-4 w-4" />
              {t.upload.addAnother}
            </button>
            <button
              type="button"
              onClick={onProceedToConfirm}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7053D6] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#5740B5]"
            >
              {t.upload.continueBtn}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
