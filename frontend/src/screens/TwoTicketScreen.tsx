import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  Mail,
  MessageSquareText,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  DemoState,
  DemoTicket,
  ParsedRailwayMessage,
  RailwayMessageInput,
} from "../types/demo";
import { apiV2 } from "../services/apiV2";
import { demoApi } from "../services/demoApi";
import type { LanguageCode } from "../types/v2";
import { getLocale, interpolate } from "../i18n/locale";

interface TwoTicketScreenProps {
  demo: DemoState;
  language?: LanguageCode;
  onJourneyUpdated: (state: DemoState, toastMsg: string) => void;
}

interface FilePreviewMeta {
  name: string;
  isImage: boolean;
  url?: string;
}

export const TwoTicketScreen: React.FC<TwoTicketScreenProps> = ({
  demo,
  language = "en",
  onJourneyUpdated,
}) => {
  const jl = getLocale(language).journey;
  const [src, setSrc] = useState<DemoTicket | null>(null);
  const [dst, setDst] = useState<DemoTicket | null>(null);
  const [srcPreview, setSrcPreview] = useState<FilePreviewMeta | null>(null);
  const [dstPreview, setDstPreview] = useState<FilePreviewMeta | null>(null);
  const [dragSlot, setDragSlot] = useState<"source" | "connecting" | null>(null);
  const [ocrProgress, setOcrProgress] = useState<"source" | "connecting" | null>(null);
  const [editing, setEditing] = useState(false);

  // Optional Railway Messages
  const [draftChannel, setDraftChannel] = useState<"SMS" | "EMAIL">("SMS");
  const [draftMessage, setDraftMessage] = useState("");
  const [messages, setMessages] = useState<RailwayMessageInput[]>([]);
  const [parsedResults, setParsedResults] = useState<ParsedRailwayMessage[]>([]);
  const [parsingMsgs, setParsingMsgs] = useState(false);

  const [confirming, setConfirming] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (srcPreview?.url) URL.revokeObjectURL(srcPreview.url);
    };
  }, [srcPreview]);

  useEffect(() => {
    return () => {
      if (dstPreview?.url) URL.revokeObjectURL(dstPreview.url);
    };
  }, [dstPreview]);

  const handleUploadSlot = async (role: "source" | "connecting", file: File | undefined) => {
    if (!file) return;
    setError(null);
    setStatusMsg(null);
    setOcrProgress(role);

    const isImg = file.type.startsWith("image/");
    const meta: FilePreviewMeta = {
      name: file.name,
      isImage: isImg,
      url: isImg ? URL.createObjectURL(file) : undefined,
    };
    if (role === "source") setSrcPreview(meta);
    else setDstPreview(meta);

    try {
      const res = await apiV2.uploadTicketOcr(file);
      const ext = res.extracted;
      const mapped: DemoTicket = {
        role,
        reference: ext.pnr_number || "",
        train_number: ext.train_number || "",
        train_name: ext.train_name || (ext.train_number === "FM101" ? "Southern Horizon Express" : ext.train_number === "FM202" ? "Western Capital Express" : ""),
        origin: ext.origin || "",
        destination: ext.destination || "",
        journey_date: ext.journey_date || "",
        scheduled_departure: ext.scheduled_departure || "",
        scheduled_arrival: ext.scheduled_arrival || "",
        platform: role === "source" ? "Platform 2" : "Platform 4",
      };
      if (role === "source") setSrc(mapped);
      else setDst(mapped);
      if (res.missing_fields.length > 0) {
        setEditing(true);
        setStatusMsg(`Ticket read via ${res.ocr_engine}. Please check highlighted fields below.`);
      } else {
        setStatusMsg(`Extracted ${mapped.train_number || "ticket"} cleanly via ${res.ocr_engine}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read ticket file.");
    } finally {
      setOcrProgress(null);
    }
  };

  const handleDrop = (role: "source" | "connecting", e: React.DragEvent) => {
    e.preventDefault();
    setDragSlot(null);
    const f = e.dataTransfer.files?.[0];
    if (f) handleUploadSlot(role, f);
  };

  const handleUseCurrentPreset = async () => {
    setError(null);
    setLoadingSample(true);
    try {
      const res = await demoApi.getSampleTickets();
      setSrc({ ...res.tickets[0], role: "source" });
      setDst({ ...res.tickets[1], role: "connecting" });
      setEditing(false);
      setStatusMsg("Loaded Southern Horizon Express (FM101) and Western Capital Express (FM202) for review.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sample journey.");
    } finally {
      setLoadingSample(false);
    }
  };

  const handleSwap = () => {
    if (!src || !dst) return;
    setSrc({ ...dst, role: "source" });
    setDst({ ...src, role: "connecting" });
    const p = srcPreview;
    setSrcPreview(dstPreview);
    setDstPreview(p);
  };

  const handlePaste = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) setDraftMessage(txt);
    } catch {
      setError("Clipboard unavailable — paste directly with Ctrl+V.");
    }
  };

  const handleAddMessage = () => {
    const trimmed = draftMessage.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { text: trimmed, channel: draftChannel }]);
    setDraftMessage("");
    setParsedResults([]);
  };

  const handleAnalyseMessages = async () => {
    if (messages.length === 0) return;
    setError(null);
    setParsingMsgs(true);
    try {
      const res = await demoApi.parseMessages(
        src?.train_number || demo.source_train.train_number,
        dst?.train_number || demo.connecting_train.train_number,
        messages
      );
      setParsedResults(res.results);
      setStatusMsg(`Analysed ${res.results.length} message(s): ${res.valid_count} matched, ${res.invalid_count} flagged.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyse railway messages.");
    } finally {
      setParsingMsgs(false);
    }
  };

  const handleConfirm = async () => {
    if (!src || !dst) return;
    setError(null);
    setConfirming(true);
    try {
      const res = await demoApi.confirmTwoTickets(src, dst, messages);
      setMessages([]);
      setParsedResults([]);
      onJourneyUpdated(res.state, res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm journey.");
    } finally {
      setConfirming(false);
    }
  };

  const renderDropzone = (
    role: "source" | "connecting",
    title: string,
    preview: FilePreviewMeta | null,
    ticket: DemoTicket | null
  ) => {
    const busy = ocrProgress === role;
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragSlot(role);
        }}
        onDragLeave={() => setDragSlot(null)}
        onDrop={(e) => handleDrop(role, e)}
        className={`flex flex-col justify-between rounded-2xl border-2 border-dashed p-5 transition-all ${
          dragSlot === role
            ? "border-[#7053D6] bg-[#F4F1FC]"
            : ticket
              ? "border-[#BFE8DE] bg-[#F6FCF9]"
              : "border-[#DDD7F0] bg-white hover:border-[#B9AFE3]"
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#7053D6]">
                {role === "source" ? jl.firstTrain : jl.connectingTrain}
              </span>
              <h2 className="mt-0.5 text-base font-extrabold text-[#25234A]">{title}</h2>
              <p className="text-xs text-[#77758A]">{jl.formats}</p>
            </div>
            {ticket && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#169A6F]" />}
          </div>

          {busy ? (
            <div className="space-y-2 py-3">
              <div className="text-xs font-bold text-[#5740B5]">{jl.extracting}</div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE8FA]">
                <div className="h-full w-2/3 animate-pulse rounded-full bg-[#7053D6]" />
              </div>
            </div>
          ) : preview ? (
            <div className="flex items-center gap-3 rounded-xl border border-[#E8E4F3] bg-white p-2.5">
              {preview.isImage && preview.url ? (
                <img src={preview.url} alt={preview.name} className="h-11 w-14 rounded-lg object-cover shrink-0" />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#F4F1FC] text-[#5740B5] shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#25234A] truncate">{preview.name}</div>
                <div className="text-[10px] text-[#0C7A6F]">
                  {ticket?.train_number ? `${ticket.train_number}` : "OK"}
                </div>
              </div>
            </div>
          ) : ticket ? (
            <div className="rounded-xl border border-[#BFE8DE] bg-white px-3 py-2 text-xs text-[#25234A]">
              <strong>{ticket.train_name || ticket.train_number}</strong> ({ticket.train_number}) · {ticket.origin} → {ticket.destination}
            </div>
          ) : (
            <p className="py-2 text-xs text-[#77758A]">
              {jl.dropHint}
            </p>
          )}
        </div>

        <label className="mt-4 inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-xl bg-[#7053D6] px-4 py-2 text-xs font-bold text-white hover:bg-[#5740B5]">
          <Upload className="h-3.5 w-3.5" />
          {ticket || preview ? jl.replace : jl.browse}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => handleUploadSlot(role, e.target.files?.[0])}
          />
        </label>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Minimal Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#25234A]">{jl.title}</h1>
          <p className="mt-0.5 text-sm text-[#77758A]">
            {jl.subtitle}
          </p>
        </div>

        <button
          type="button"
          disabled={loadingSample}
          onClick={handleUseCurrentPreset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6F3] bg-[#F4F1FC] px-4 py-2 text-xs font-bold text-[#5740B5] hover:bg-[#EAE8FA]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {jl.usePreset}
        </button>
      </div>

      {/* Feedback */}
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#BFE8DE] bg-[#E6F7F1] px-4 py-2.5 text-xs font-semibold text-[#0C7A6F]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[#F3BFC5] bg-[#FDECEE] px-4 py-2.5 text-xs font-semibold text-[#B02433]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Simple Two-Ticket Upload Cards (NO manual long form shown initially!) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {renderDropzone("source", jl.uploadFirst, srcPreview, src)}
        {renderDropzone("connecting", jl.uploadConnecting, dstPreview, dst)}
      </div>

      {/* Compact Sample PDF/PNG Download Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] px-4 py-2.5 text-[11px] text-[#77758A]">
        <span>{jl.testDocs}</span>
        <div className="flex flex-wrap gap-2">
          <a href="/api/demo/sample-tickets/ticket-1/download?format=pdf" className="inline-flex items-center gap-1 font-bold text-[#5740B5] hover:underline">
            <Download className="h-3 w-3" /> FM101 PDF
          </a>
          <a href="/api/demo/sample-tickets/ticket-1/download?format=png" className="inline-flex items-center gap-1 font-bold text-[#5740B5] hover:underline">
            <Download className="h-3 w-3" /> FM101 PNG
          </a>
          <a href="/api/demo/sample-tickets/ticket-2/download?format=pdf" className="inline-flex items-center gap-1 font-bold text-[#5740B5] hover:underline">
            <Download className="h-3 w-3" /> FM202 PDF
          </a>
          <a href="/api/demo/sample-tickets/ticket-2/download?format=png" className="inline-flex items-center gap-1 font-bold text-[#5740B5] hover:underline">
            <Download className="h-3 w-3" /> FM202 PNG
          </a>
        </div>
      </div>

      {/* Optional Railway Message Input */}
      <section className="soft-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#25234A]">{jl.pasteTitle}</h2>
            <p className="text-xs text-[#77758A]">
              {jl.pasteSubtitle}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-[#E8E4F3] bg-[#FAF9FD] p-0.5">
            {(["SMS", "EMAIL"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setDraftChannel(ch)}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-bold ${
                  draftChannel === ch ? "bg-[#25234A] text-white" : "text-[#575570]"
                }`}
              >
                {ch === "EMAIL" ? <Mail className="h-3 w-3" /> : <MessageSquareText className="h-3 w-3" />}
                {ch === "EMAIL" ? "Email" : "SMS"}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={2}
          value={draftMessage}
          onChange={(e) => setDraftMessage(e.target.value)}
          placeholder='Example: "Your source train FM101 is running 30 minutes late. Expected arrival at Mumbai: 6:00 PM."'
          className="w-full rounded-xl border border-[#DDD7F0] bg-[#FAF9FD] p-3 text-xs text-[#29283A] focus:border-[#7053D6] focus:bg-white focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePaste}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E4F3] bg-white px-3 py-1.5 text-xs font-bold text-[#575570] hover:bg-[#F4F1FC]"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-[#7053D6]" />
            {jl.pasteBtn}
          </button>
          <button
            type="button"
            onClick={handleAddMessage}
            disabled={!draftMessage.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#25234A] px-4 py-2 text-xs font-bold text-white hover:bg-[#363368] disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            {jl.addMsgBtn}
          </button>
        </div>

        {messages.length > 0 && (
          <div className="space-y-2 border-t border-[#E8E4F3] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#77758A]">
                {interpolate(jl.addedMsgs, { count: messages.length })}
              </span>
              <button
                type="button"
                disabled={parsingMsgs}
                onClick={handleAnalyseMessages}
                className="rounded-lg bg-[#F4F1FC] px-3 py-1 text-[11px] font-bold text-[#5740B5] border border-[#DDD6F3]"
              >
                {parsingMsgs ? jl.analysing : jl.analyseBtn}
              </button>
            </div>
            {messages.map((m, idx) => {
              const pr = parsedResults[idx];
              return (
                <div
                  key={idx}
                  className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs ${
                    pr ? (pr.valid ? "border-[#BFE8DE] bg-[#F2FBF8]" : "border-[#F3BFC5] bg-[#FEF4F5]") : "border-[#E8E4F3] bg-[#FAF9FD]"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[10px] font-bold text-[#5740B5]">{m.channel}</span>
                    <p className="text-[#29283A] break-words">{m.text}</p>
                    {pr && (
                      <div className={`text-[11px] font-semibold ${pr.valid ? "text-[#0C7A6F]" : "text-[#B02433]"}`}>
                        {pr.valid ? `✓ ${pr.summary}` : `✕ ${pr.error}`}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMessages((prev) => prev.filter((_, i) => i !== idx));
                      setParsedResults([]);
                    }}
                    className="rounded-lg p-1 text-[#77758A] hover:text-[#B02433]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Extracted Review Card (Only shown AFTER tickets are uploaded / loaded!) */}
      {(src || dst) && (
        <section className="soft-card rounded-2xl border border-[#DDD6F3] bg-[#FAF9FD] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#25234A]">{jl.reviewTitle}</h2>
              <p className="text-xs text-[#77758A]">
                {jl.reviewSubtitle}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {src && dst && (
                <button
                  type="button"
                  onClick={handleSwap}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8E4F3] bg-white px-3 py-1.5 text-xs font-bold text-[#25234A] hover:bg-[#F4F1FC]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-[#7053D6]" />
                  {jl.swap}
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E8E4F3] bg-white px-3 py-1.5 text-xs font-bold text-[#5740B5] hover:bg-[#F4F1FC]"
              >
                <Pencil className="h-3.5 w-3.5" />
                {editing ? jl.doneEdit : jl.edit}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {([
              { label: "Source Train", data: src, setter: setSrc },
              { label: "Connecting Train", data: dst, setter: setDst },
            ] as const).map(({ label, data, setter }) => (
              <div key={label} className="rounded-xl border border-[#E8E4F3] bg-white p-4 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7053D6]">{label}</div>
                {!data ? (
                  <div className="text-xs text-[#77758A]">Waiting for ticket upload...</div>
                ) : !editing ? (
                  <div className="space-y-1 text-xs">
                    <div className="text-sm font-extrabold text-[#25234A]">
                      {data.train_name || data.train_number} ({data.train_number || "—"})
                    </div>
                    <div className="font-semibold text-[#575570]">
                      {data.origin || "—"} → {data.destination || "—"}
                    </div>
                    <div className="text-[#77758A]">
                      {data.scheduled_departure || "—"} → {data.scheduled_arrival || "—"}
                      {data.journey_date ? ` · ${data.journey_date}` : ""}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {(["train_number", "train_name", "origin", "destination", "scheduled_departure", "scheduled_arrival"] as const).map((k) => (
                      <input
                        key={k}
                        type="text"
                        placeholder={k.replace("_", " ")}
                        value={String(data[k] ?? "")}
                        onChange={(e) => setter({ ...data, [k]: e.target.value })}
                        className="rounded-lg border border-[#DDD7F0] px-2.5 py-1.5 text-xs font-semibold text-[#25234A]"
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-[#575570]">
              {src && dst ? (
                <>
                  {jl.interchange}: <strong className="text-[#25234A]">{src.destination || "—"}</strong>{" "}
                  ({src.scheduled_arrival} → {dst.scheduled_departure})
                </>
              ) : (
                jl.confirmHint
              )}
            </div>
            <button
              type="button"
              disabled={!src || !dst || confirming}
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7053D6] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#5740B5] disabled:opacity-45"
            >
              <CheckCircle2 className="h-4 w-4" />
              {confirming ? jl.confirming : jl.confirm}
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
