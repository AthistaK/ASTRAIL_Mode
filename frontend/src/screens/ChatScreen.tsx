import React, { useEffect, useRef, useState } from "react";
import { Bot, Mic, MicOff, Send, ShieldCheck, Trash2, Volume2, X } from "lucide-react";
import type { ChatMessage, JourneyV2, LanguageCode } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";
import { apiV2 } from "../services/apiV2";
import {
  isVoiceInputSupported,
  speakText,
  startVoiceRecognition,
  stopSpeech,
  type VoiceSession,
} from "../utils/speech";

interface ChatScreenProps {
  journey: JourneyV2 | null;
  language: LanguageCode;
  isAuthenticated: boolean;
  compact?: boolean;
  onClose?: () => void;
}

const DEFAULT_SUGGESTIONS: Record<LanguageCode, string[]> = {
  en: [
    "Will I catch my connecting train?",
    "Why is my connection risky?",
    "How much time do I have?",
    "What are my alternative trains?",
    "Explain my journey in Tamil",
  ],
  ta: [
    "என் அடுத்த ரயிலை பிடிக்க முடியுமா?",
    "ஏன் இணைப்பு ஆபத்தில் உள்ளது?",
    "எவ்வளவு நேரம் மீதம் உள்ளது?",
    "மாற்று ரயில்கள் உள்ளதா?",
  ],
  hi: [
    "क्या मैं अगली ट्रेन पकड़ पाऊंगा?",
    "कनेक्शन जोखिम में क्यों है?",
    "कितना समय बचा है?",
    "वैकल्पिक ट्रेनें कौन सी हैं?",
  ],
  te: [
    "తదుపరి రైలును అందుకోగలనా?",
    "కనెక్షన్ ఎందుకు ప్రమాదంలో ఉంది?",
    "ఎంత సమయం ఉంది?",
    "ప్రత్యామ్నాయ రైళ్లు ఏవి?",
  ],
};

export const ChatScreen: React.FC<ChatScreenProps> = ({
  journey,
  language,
  isAuthenticated,
  compact = false,
  onClose,
}) => {
  const t = UI_TEXT[language];
  const voiceSupported = isVoiceInputSupported();

  const buildWelcome = (): ChatMessage => ({
    id: "welcome",
    role: "assistant",
    text: journey
      ? `Hello! I am ASTRAIL AI. Ask me about ${journey.title} by typing or tapping the microphone.`
      : "Hello! Upload a train ticket first so I can answer questions about your journey.",
    language,
    dataSource: journey?.data_source,
    timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [buildWelcome()]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_SUGGESTIONS[language]);
  const voiceRef = useRef<VoiceSession | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSuggestions(DEFAULT_SUGGESTIONS[language]);
  }, [language]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      voiceRef.current?.stop();
      stopSpeech();
    };
  }, []);

  const toggleVoice = () => {
    setVoiceError(null);
    if (listening) {
      voiceRef.current?.stop();
      setListening(false);
      return;
    }

    if (!voiceSupported) {
      setVoiceError(t.chat.unavailable);
      return;
    }

    setListening(true);
    const session = startVoiceRecognition(language, {
      onTranscript: (text) => setInput(text),
      onError: (msg) => {
        setVoiceError(msg);
        setListening(false);
      },
      onEnd: () => setListening(false),
    });
    if (!session) setListening(false);
    voiceRef.current = session;
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    if (listening) {
      voiceRef.current?.stop();
      setListening(false);
    }
    setVoiceError(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
      language,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await apiV2.chatAi({
        message: trimmed,
        journey_id: isAuthenticated && journey && journey.id > 0 ? journey.id : undefined,
        language,
        journey_snapshot: journey
          ? {
              title: journey.title,
              data_source: journey.data_source,
              is_demo: journey.is_demo,
              legs: journey.legs.map((l) => ({
                origin: l.origin,
                destination: l.destination,
                train_number: l.train_number,
                train_name: l.train_name,
                delay_minutes: l.delay_minutes,
                is_cancelled: l.is_cancelled,
              })),
              primary_connection: journey.primary_connection,
              alternatives: journey.alternatives,
            }
          : { title: "No journey added", legs: [] },
      });

      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: res.reply,
        language: res.language,
        dataSource: res.data_source,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, botMsg]);
      if (res.suggestions?.length) setSuggestions(res.suggestions);
      if (autoSpeak) speakText(res.reply, res.language);
    } catch {
      const pc = journey?.primary_connection;
      const fallbackText = !journey
        ? "No journey is added yet. Upload your train ticket to get answers based on your trip."
        : pc
          ? `${pc.headline} You have ${pc.remaining_buffer_minutes} minutes at ${pc.station}. ${pc.recommendation}`
          : `Your journey ${journey.title} is saved. Add a connecting train ticket to check transfer time.`;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: fallbackText,
          language,
          dataSource: journey?.data_source,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      if (autoSpeak) speakText(fallbackText, language);
    } finally {
      setLoading(false);
    }
  };

  // Compact Floating Chat Panel (when opened from bottom-right icon)
  if (compact) {
    return (
      <div className="flex h-[480px] max-h-[75vh] w-[calc(100vw-2rem)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-[#E3DEF2] bg-white shadow-2xl">
        {/* Panel Header */}
        <div className="flex items-center justify-between border-b border-[#E8E4F3] bg-[#7053D6] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20">
              <Bot className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-extrabold">ASTRAIL AI</div>
              <div className="text-[10px] text-white/85">
                {listening ? t.chat.listening : "Type or speak in your language"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMessages([buildWelcome()])}
              aria-label={t.chat.clearChat}
              title={t.chat.clearChat}
              className="rounded-lg p-1.5 text-white/85 hover:bg-white/15"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close ASTRAIL AI"
                title="Close"
                className="rounded-lg p-1.5 text-white/85 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Status Bar */}
        <div className="flex items-center justify-between border-b border-[#EAE8FA] bg-[#F7FAFB] px-3 py-1.5 text-[10px] text-[#575570]">
          <span className="inline-flex items-center gap-1 font-semibold text-[#5740B5]">
            <ShieldCheck className="h-3 w-3" />
            No PNR/phone shared
          </span>
          <label className="inline-flex items-center gap-1 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="h-3 w-3 accent-[#7053D6]"
            />
            {t.chat.autoSpeak}
          </label>
        </div>

        {voiceError && (
          <div className="border-b border-[#F3D5A3] bg-[#FEF4E5] px-3 py-1.5 text-[11px] font-semibold text-[#8A5408]">
            {voiceError}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F9F8FD] p-3.5">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "bg-[#7053D6] text-white rounded-br-sm"
                    : "bg-white text-[#25234A] border border-[#E3DEF2] rounded-bl-sm"
                }`}
              >
                <div className="whitespace-pre-line">{m.text}</div>
                <div
                  className={`mt-1 flex items-center justify-between gap-2 text-[9px] ${
                    m.role === "user" ? "text-white/75" : "text-[#77758A]"
                  }`}
                >
                  <span>{m.timestamp}</span>
                  {m.role === "assistant" && (
                    <button
                      type="button"
                      onClick={() => speakText(m.text, m.language)}
                      className="inline-flex items-center gap-0.5 font-bold text-[#7053D6] hover:underline"
                    >
                      <Volume2 className="h-3 w-3" />
                      {t.chat.readAloud}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {loading && <div className="text-[11px] font-semibold text-[#77758A]">Checking journey...</div>}
          <div ref={scrollEndRef} />
        </div>

        {/* Suggestions */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-[#E8E4F3] bg-white px-3 py-2">
          {suggestions.slice(0, 4).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => sendMessage(s)}
              className="shrink-0 rounded-full border border-[#E3DEF2] bg-[#F4F1FC] px-2.5 py-1 text-[11px] font-semibold text-[#25234A] hover:border-[#7053D6] hover:bg-[#F4F1FC]"
            >
              {s}
            </button>
          ))}
        </div>

        {/* Input + Mic + Send */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-1.5 border-t border-[#E3DEF2] bg-white p-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? t.chat.listening : t.chat.placeholder}
            className="flex-1 min-w-0 rounded-xl border border-[#E3DEF2] bg-[#F4F1FC] px-3 py-2 text-xs text-[#25234A] focus:border-[#7053D6] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={listening ? t.chat.micStop : t.chat.micStart}
            title={listening ? t.chat.micStop : t.chat.micStart}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              listening
                ? "border-[#E05A47] bg-[#E05A47] text-white"
                : voiceSupported
                  ? "border-[#E3DEF2] bg-[#F4F1FC] text-[#7053D6] hover:bg-[#F4F1FC]"
                  : "border-[#E3DEF2] bg-[#F4F1FC] text-[#9CB0BD]"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7053D6] text-white hover:bg-[#5740B5] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    );
  }

  // Full-page view (preserved if routed directly)
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7053D6] text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#25234A] sm:text-2xl">ASTRAIL AI Assistant</h1>
            <p className="text-xs text-[#77758A]">Type or speak in English, Tamil, Hindi, or Telugu</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3DEF2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#575570] cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#7053D6]"
            />
            {t.chat.autoSpeak}
          </label>
          <button
            type="button"
            onClick={() => setMessages([buildWelcome()])}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E3DEF2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#575570] hover:bg-[#EAE8FA]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t.chat.clearChat}
          </button>
        </div>
      </div>

      {voiceError && (
        <div className="rounded-xl border border-[#F3D5A3] bg-[#FEF4E5] px-4 py-2.5 text-xs font-semibold text-[#8A5408]">
          {voiceError}
        </div>
      )}

      <div className="flex h-[460px] flex-col overflow-hidden rounded-2xl border border-[#E3DEF2] bg-white">
        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F9F8FD] p-5">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "bg-[#7053D6] text-white rounded-br-sm"
                    : "bg-white text-[#25234A] border border-[#E3DEF2] rounded-bl-sm"
                }`}
              >
                <div className="whitespace-pre-line">{m.text}</div>
                <div
                  className={`mt-1.5 flex items-center justify-between gap-3 text-[10px] ${
                    m.role === "user" ? "text-white/75" : "text-[#77758A]"
                  }`}
                >
                  <span>{m.timestamp}</span>
                  {m.role === "assistant" && (
                    <button
                      type="button"
                      onClick={() => speakText(m.text, m.language)}
                      className="inline-flex items-center gap-1 font-bold text-[#7053D6] hover:underline"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {t.chat.readAloud}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {loading && <div className="text-xs font-semibold text-[#77758A]">Checking your journey...</div>}
          <div ref={scrollEndRef} />
        </div>

        <div className="flex gap-2 overflow-x-auto border-t border-[#E8E4F3] bg-white px-4 py-2.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => sendMessage(s)}
              className="shrink-0 rounded-full border border-[#E3DEF2] bg-[#F4F1FC] px-3 py-1.5 text-xs font-semibold text-[#25234A] hover:border-[#7053D6] hover:bg-[#F4F1FC]"
            >
              {s}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2 border-t border-[#E3DEF2] bg-white p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? t.chat.listening : t.chat.placeholder}
            className="flex-1 rounded-xl border border-[#E3DEF2] bg-[#F4F1FC] px-4 py-2.5 text-sm text-[#25234A] focus:border-[#7053D6] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={listening ? t.chat.micStop : t.chat.micStart}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              listening
                ? "border-[#E05A47] bg-[#E05A47] text-white"
                : voiceSupported
                  ? "border-[#E3DEF2] bg-[#F4F1FC] text-[#7053D6] hover:bg-[#F4F1FC]"
                  : "border-[#E3DEF2] bg-[#F4F1FC] text-[#9CB0BD]"
            }`}
          >
            {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7053D6] text-white hover:bg-[#5740B5] disabled:opacity-50"
          >
            <Send className="h-5 w-5" />
          </button>
        </form>
      </div>
    </div>
  );
};
