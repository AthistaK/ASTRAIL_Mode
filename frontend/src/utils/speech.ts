import type { LanguageCode } from "../types/v2";

const SPEECH_LOCALE: Record<LanguageCode, string> = {
  en: "en-IN",
  ta: "ta-IN",
  hi: "hi-IN",
  te: "te-IN",
};

export interface SpeakResult {
  ok: boolean;
  reason?: "unsupported" | "voice_unavailable" | "empty";
  locale: string;
}

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function findMatchingVoice(language: LanguageCode): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const targetFull = SPEECH_LOCALE[language].toLowerCase();
  const targetPrefix = language.toLowerCase();

  // Exact locale match (e.g., ta-IN)
  const exact = voices.find((v) => v.lang.toLowerCase() === targetFull);
  if (exact) return exact;

  // Language prefix match (e.g., ta-LK, hi, te)
  const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(`${targetPrefix}-`) || v.lang.toLowerCase() === targetPrefix);
  if (prefix) return prefix;

  return null;
}

export function hasVoiceForLanguage(language: LanguageCode): boolean {
  if (!isSpeechSupported()) return false;
  return findMatchingVoice(language) !== null;
}

/**
 * Speak text using strictly the matching language voice.
 * NEVER silently falls back to an English voice when Tamil, Telugu, or Hindi is selected!
 */
export function speakText(text: string, language: LanguageCode): SpeakResult {
  const locale = SPEECH_LOCALE[language] ?? "en-IN";
  if (!text.trim()) return { ok: false, reason: "empty", locale };
  if (!isSpeechSupported()) return { ok: false, reason: "unsupported", locale };

  try {
    const matchedVoice = findMatchingVoice(language);
    // Strict guarantee: do not silently read Tamil/Telugu/Hindi using an English voice
    if (!matchedVoice && language !== "en") {
      return { ok: false, reason: "voice_unavailable", locale };
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = matchedVoice?.lang ?? locale;
    if (matchedVoice) utterance.voice = matchedVoice;
    utterance.rate = 0.94;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
    return { ok: true, locale };
  } catch {
    return { ok: false, reason: "unsupported", locale };
  }
}

export function stopSpeech(): void {
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

// Browser Web Speech Recognition (Speech-to-Text) support
interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceInputSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export interface VoiceSession {
  stop: () => void;
}

export function startVoiceRecognition(
  language: LanguageCode,
  callbacks: {
    onTranscript: (text: string, isFinal: boolean) => void;
    onError: (friendlyMessage: string) => void;
    onEnd: () => void;
  }
): VoiceSession | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    callbacks.onError("Voice input is not supported in this browser. Please type your question instead.");
    return null;
  }

  try {
    const rec = new Ctor();
    rec.lang = SPEECH_LOCALE[language] ?? "en-IN";
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let combined = "";
      let isFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        combined += res[0].transcript;
        if (res.isFinal) isFinal = true;
      }
      callbacks.onTranscript(combined.trim(), isFinal);
    };

    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        callbacks.onError("Microphone permission was denied. Please allow microphone access in your browser settings.");
      } else if (event.error === "no-speech") {
        callbacks.onError("No speech was heard. Tap the microphone and speak clearly.");
      } else if (event.error === "network") {
        callbacks.onError("Speech recognition needs an internet connection. Please type your question.");
      } else {
        callbacks.onError("Could not recognize speech right now. Please try again or type your question.");
      }
    };

    rec.onend = () => callbacks.onEnd();
    rec.start();

    return {
      stop: () => {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      },
    };
  } catch {
    callbacks.onError("Unable to start microphone right now. Please try again.");
    return null;
  }
}
