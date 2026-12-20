import React, { useState } from "react";
import {
  Ban,
  CheckCircle2,
  Clock,
  Mail,
  MessageSquareText,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Send,
  X,
  Zap,
} from "lucide-react";
import type { DemoState } from "../types/demo";
import type { LanguageCode } from "../types/v2";
import { getLocale, interpolate } from "../i18n/locale";

interface JourneyUpdatesModalProps {
  open: boolean;
  onClose: () => void;
  language?: LanguageCode;
  demo: DemoState;
  busy: boolean;
  onModeChange: (mode: "DEMO" | "LIVE") => void;
  onProcessSms: (text: string, channel: "SMS" | "EMAIL") => Promise<void>;
  onTriggerEvent: (
    action:
      | "delay_10"
      | "delay_20"
      | "delay_30"
      | "delay_45"
      | "platform_change"
      | "approaching_departure"
      | "cancel_connecting"
      | "reminder_1h"
      | "reminder_5m"
  ) => Promise<void>;
  onSimControl: (action: "start" | "pause" | "resume" | "restart" | "speed", speed?: 1 | 2 | 5) => void;
  onReset: () => Promise<void>;
}

export const JourneyUpdatesModal: React.FC<JourneyUpdatesModalProps> = ({
  open,
  onClose,
  language = "en",
  demo,
  busy,
  onModeChange,
  onProcessSms,
  onTriggerEvent,
  onSimControl,
  onReset,
}) => {
  const ul = getLocale(language).updates;
  const [channel, setChannel] = useState<"SMS" | "EMAIL">("SMS");
  const [msgText, setMsgText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!open) return null;

  const sim = demo.simulation;
  const isRunning = demo.mode === "DEMO" && sim?.status === "running";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!msgText.trim()) {
      setError("Paste a railway SMS or email update first.");
      return;
    }
    try {
      await onProcessSms(msgText, channel);
      setSuccess(`${channel} update processed — risk, timeline, and 3D view updated.`);
      setMsgText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process message.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-[#25234A]/35 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#E8E4F3] px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-[#25234A]">{ul.title}</h2>
            <p className="text-[11px] text-[#77758A]">
              {ul.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Journey Updates"
            className="rounded-lg p-1.5 text-[#77758A] hover:bg-[#F4F1FC] hover:text-[#25234A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Data Source Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#25234A]">
              <Radio className="h-3.5 w-3.5 text-[#7053D6]" />
              {ul.dataSource}
            </span>
            <div className="inline-flex rounded-lg border border-[#E8E4F3] bg-white p-0.5">
              {(["DEMO", "LIVE"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={busy}
                  onClick={() => onModeChange(m)}
                  className={`rounded-md px-3 py-1 text-[11px] font-bold transition-colors ${
                    demo.mode === m
                      ? "bg-[#7053D6] text-white"
                      : "text-[#575570] hover:bg-[#F4F1FC]"
                  }`}
                >
                  {m === "DEMO" ? ul.simulatedFeed : ul.liveFeed}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Add Railway Message (SMS / Email) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#25234A]">
                <MessageSquareText className="h-4 w-4 text-[#7053D6]" />
                {ul.addMessage}
              </h3>
              <div className="inline-flex rounded-lg border border-[#E8E4F3] bg-[#FAF9FD] p-0.5">
                {(["SMS", "EMAIL"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannel(ch)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-bold ${
                      channel === ch
                        ? "bg-[#25234A] text-white"
                        : "text-[#575570]"
                    }`}
                  >
                    {ch === "EMAIL" ? <Mail className="h-3 w-3" /> : <MessageSquareText className="h-3 w-3" />}
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-2.5">
              <textarea
                rows={3}
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={`Paste an ${channel} update referencing ${demo.source_train.train_number} or ${demo.connecting_train.train_number}...`}
                className="w-full rounded-xl border border-[#DDD7F0] bg-[#FAF9FD] p-3 text-xs text-[#29283A] focus:border-[#7053D6] focus:bg-white focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#77758A]">
                  Manually supplied updates are labelled unverified.
                </span>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7053D6] px-4 py-2 text-xs font-bold text-white hover:bg-[#5740B5] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {interpolate(ul.process, { channel })}
                </button>
              </div>
            </form>

            {error && (
              <div className="rounded-xl border border-[#F3BFC5] bg-[#FDECEE] px-3 py-2 text-xs font-semibold text-[#B02433]">
                {error}
              </div>
            )}
            {success && (
              <div className="flex items-center gap-1.5 rounded-xl border border-[#BFE8DE] bg-[#E6F7F1] px-3 py-2 text-xs font-semibold text-[#0C7A6F]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {success}
              </div>
            )}

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {demo.sample_sms_messages.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMsgText(m.text)}
                  className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] px-3 py-2 text-left text-[11px] hover:border-[#7053D6] hover:bg-[#F4F1FC]"
                >
                  <div className="font-bold text-[#25234A]">{m.label}</div>
                  <div className="line-clamp-1 text-[10px] text-[#77758A]">{m.text}</div>
                </button>
              ))}
            </div>
          </section>

          {/* 2. Simulation Controls & Scenarios */}
          <section className="border-t border-[#E8E4F3] pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#25234A]">
                <Zap className="h-4 w-4 text-[#7053D6]" />
                {ul.simControls}
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={onReset}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E8E4F3] bg-white px-2.5 py-1 text-[11px] font-bold text-[#25234A] hover:bg-[#F4F1FC]"
              >
                <RotateCcw className="h-3 w-3 text-[#7053D6]" />
                {ul.resetSim}
              </button>
            </div>

            {sim && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] p-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSimControl(isRunning ? "pause" : "resume")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#7053D6] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#5740B5]"
                  >
                    {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {isRunning ? "Pause" : "Resume"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimControl("restart")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E8E4F3] bg-white px-3 py-1.5 text-xs font-bold text-[#25234A] hover:bg-[#F4F1FC]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#7053D6]" />
                    Restart
                  </button>
                </div>
                <div className="inline-flex rounded-lg border border-[#E8E4F3] bg-white p-0.5">
                  {([1, 2, 5] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => onSimControl("speed", sp)}
                      className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                        sim.speed === sp ? "bg-[#25234A] text-white" : "text-[#575570]"
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {[
                { action: "delay_10" as const, label: "+10 min Delay" },
                { action: "delay_20" as const, label: "+20 min Delay" },
                { action: "delay_30" as const, label: "+30 min Delay" },
                { action: "delay_45" as const, label: "+45 min Severe Delay" },
                { action: "platform_change" as const, label: "Platform Change (P4↔P8)" },
                { action: "approaching_departure" as const, label: "Departs in 5 min" },
                { action: "reminder_1h" as const, label: "1-hr Reminder" },
                { action: "reminder_5m" as const, label: "5-min Reminder" },
              ].map((btn) => (
                <button
                  key={btn.action}
                  type="button"
                  disabled={busy}
                  onClick={() => onTriggerEvent(btn.action)}
                  className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] px-3 py-2 text-left text-xs font-bold text-[#25234A] hover:border-[#7053D6] hover:bg-[#F4F1FC] disabled:opacity-50"
                >
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={() => onTriggerEvent("cancel_connecting")}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F3BFC5] bg-[#FDECEE] px-3 py-2 text-xs font-bold text-[#B02433] hover:bg-[#fbdde1] disabled:opacity-50"
              >
                <Ban className="h-4 w-4" />
                Simulate Service Cancellation
              </button>
            </div>
          </section>

          {/* 3. Journey Event History */}
          <section className="border-t border-[#E8E4F3] pt-5 space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#25234A]">
              <Clock className="h-4 w-4 text-[#7053D6]" />
              {interpolate(ul.eventHistory, { count: demo.events.length })}
            </h3>
            <div className="space-y-2">
              {demo.events.length === 0 ? (
                <div className="text-xs text-[#77758A]">{ul.noEvents}</div>
              ) : (
                demo.events.map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-[#E8E4F3] bg-[#FAF9FD] p-3 text-xs space-y-1">
                    <div className="font-bold text-[#25234A]">{ev.summary}</div>
                    {ev.raw_message && (
                      <div className="rounded-lg border border-[#E8E4F3] bg-white px-2.5 py-1.5 text-[11px] text-[#575570] break-words">
                        {ev.raw_message}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[10px] text-[#77758A]">
                      <span>{ev.train_number} · {new Date(ev.created_at).toLocaleTimeString()}</span>
                      <span className="font-semibold text-[#5740B5]">Simulated / Manual</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
