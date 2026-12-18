import type { LanguageCode } from "../types/journey";

/**
 * Translation structure prepared for English (active), Tamil, and Hindi expansion.
 */
export interface Translations {
  brand: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  greetingPrefix: string;
  nav: {
    overview: string;
    details: string;
    risk: string;
    recovery: string;
    settings: string;
  };
  cards: {
    connectionRisk: string;
    smartSuggestion: string;
    yourRoute: string;
    viewAlternatives: string;
    simulateDelay: string;
    remainingBuffer: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en: {
    brand: "FOG MODE",
    tagline: "Smart Train Connection Assistant",
    heroTitle: "Your Journey, Our Priority",
    heroSubtitle: "Plan. Predict. Travel Safe.",
    greetingPrefix: "Hello",
    nav: {
      overview: "Overview",
      details: "Journey",
      risk: "Risk",
      recovery: "Recovery",
      settings: "Settings",
    },
    cards: {
      connectionRisk: "Connection Risk",
      smartSuggestion: "Smart Suggestion",
      yourRoute: "Your Route",
      viewAlternatives: "View Alternatives",
      simulateDelay: "Simulate Delay",
      remainingBuffer: "Remaining buffer",
    },
  },
  // Placeholder fallbacks until full localized strings are added
  ta: {
    brand: "FOG MODE",
    tagline: "Smart Train Connection Assistant",
    heroTitle: "Your Journey, Our Priority",
    heroSubtitle: "Plan. Predict. Travel Safe.",
    greetingPrefix: "Hello",
    nav: {
      overview: "Overview",
      details: "Journey",
      risk: "Risk",
      recovery: "Recovery",
      settings: "Settings",
    },
    cards: {
      connectionRisk: "Connection Risk",
      smartSuggestion: "Smart Suggestion",
      yourRoute: "Your Route",
      viewAlternatives: "View Alternatives",
      simulateDelay: "Simulate Delay",
      remainingBuffer: "Remaining buffer",
    },
  },
  hi: {
    brand: "FOG MODE",
    tagline: "Smart Train Connection Assistant",
    heroTitle: "Your Journey, Our Priority",
    heroSubtitle: "Plan. Predict. Travel Safe.",
    greetingPrefix: "Hello",
    nav: {
      overview: "Overview",
      details: "Journey",
      risk: "Risk",
      recovery: "Recovery",
      settings: "Settings",
    },
    cards: {
      connectionRisk: "Connection Risk",
      smartSuggestion: "Smart Suggestion",
      yourRoute: "Your Route",
      viewAlternatives: "View Alternatives",
      simulateDelay: "Simulate Delay",
      remainingBuffer: "Remaining buffer",
    },
  },
};

export const LANGUAGE_OPTIONS: {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  available: boolean;
}[] = [
  { code: "en", label: "English", nativeLabel: "English", available: true },
  { code: "ta", label: "Tamil", nativeLabel: "தமிழ்", available: false },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", available: false },
];
