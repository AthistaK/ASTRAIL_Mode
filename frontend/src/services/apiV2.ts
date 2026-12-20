import type {
  AuthUser,
  JourneyV2,
  LanguageCode,
  NotificationItem,
  NotificationPreferences,
  ProviderStatusBundle,
  TrustedContact,
} from "../types/v2";

const TOKEN_KEY = "fog_mode_v2_token";
const OFFLINE_JOURNEY_KEY = "fog_mode_v2_offline_journey";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function cacheOfflineJourney(journey: JourneyV2): void {
  try {
    localStorage.setItem(
      OFFLINE_JOURNEY_KEY,
      JSON.stringify({ journey, cachedAt: new Date().toISOString() })
    );
  } catch {
    // ignore
  }
}

export function getOfflineJourney(): { journey: JourneyV2; cachedAt: string } | null {
  try {
    const raw = localStorage.getItem(OFFLINE_JOURNEY_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  const base: Record<string, string> = { ...(extra ?? {}) };
  if (token) base.Authorization = `Bearer ${token}`;
  return base;
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: authHeaders(init?.headers as Record<string, string>),
    });
  } catch {
    throw new Error("Unable to connect to the server. Please check that the backend is running and try again.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (typeof data.detail === "string" && data.detail.trim()) {
      throw new Error(data.detail);
    }
    if (typeof data.message === "string" && data.message.trim()) {
      throw new Error(data.message);
    }
    if (res.status >= 500) {
      throw new Error("Something went wrong. Please try again.");
    }
    throw new Error("Unable to complete your request. Please try again.");
  }
  return data as T;
}

// Local canonical fallback journey (when backend offline)
export function buildFallbackDemoJourney(delayA = 40, delayB = 0, cancelledA = false, transferReq = 15): JourneyV2 {
  const dep1 = 1020; // 5:00 PM
  const arr1 = 1200; // 8:00 PM
  const dep2 = 1250; // 8:50 PM
  const arr2 = 1350; // 10:30 PM
  const estArr1 = arr1 + delayA;
  const estDep2 = dep2 + delayB;
  const remaining = estDep2 - estArr1;
  const reqEff = transferReq + 5; // +5m boarding cutoff
  const missed = cancelledA || remaining < 0;

  let risk_level: "LOW" | "MEDIUM" | "HIGH" = "LOW";
  let status_label = "LOW RISK";
  let safety_score = 88;
  let headline = "Connection looks comfortable";
  let recommendation = "No immediate action required. Continue monitoring updates.";
  const why_reasons: string[] = [];

  if (cancelledA) {
    risk_level = "HIGH";
    status_label = "CONNECTION AT RISK";
    safety_score = 0;
    headline = "Journey disrupted due to train cancellation";
    recommendation = "Review alternative travel options from Chennai immediately.";
    why_reasons.push("Your incoming train 12636 is marked cancelled.");
  } else if (remaining < 0) {
    risk_level = "HIGH";
    status_label = "CONNECTION AT RISK";
    safety_score = 5;
    headline = "Connection likely missed";
    recommendation = "Plan a backup train from Chennai to Bengaluru.";
    why_reasons.push(`Estimated arrival at Chennai is ${Math.abs(remaining)} min after the connecting train departs.`);
  } else if (remaining < Math.max(10, reqEff - 5)) {
    risk_level = "HIGH";
    status_label = "HIGH RISK";
    safety_score = Math.max(12, Math.min(38, Math.round(20 + remaining * 1.4)));
    headline = "Very tight transfer window at high risk";
    recommendation = "Keep an alternative train from Chennai ready in case of further delay.";
    why_reasons.push(`Only ${remaining} min remains — below the estimated ${reqEff} min needed.`);
  } else if (remaining < Math.max(30, reqEff + 10)) {
    risk_level = "MEDIUM";
    status_label = "MEDIUM RISK";
    safety_score = Math.max(42, Math.min(72, Math.round(45 + (remaining - reqEff) * 1.6)));
    headline = "Connection possible, but watch closely";
    recommendation = "Stay ready before arrival and review backup trains.";
    why_reasons.push(`${remaining} min remains compared with an estimated ${reqEff} min transfer window.`);
  } else {
    safety_score = Math.max(75, Math.min(98, Math.round(75 + (remaining - reqEff) * 0.7)));
    why_reasons.push(`${remaining} min buffer comfortably exceeds the estimated ${reqEff} min transfer window.`);
  }

  const fmt = (m: number) => {
    const w = ((m % 1440) + 1440) % 1440;
    const h24 = Math.floor(w / 60);
    const mn = w % 60;
    return `${h24 % 12 || 12}:${String(mn).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
  };
  const fmtWait = (m: number) =>
    m < 0 ? `${Math.abs(m)} min overdue` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}`;

  const altBases = [
    { id: "alt-1", option_label: "OPTION A", train_name: "Demo Express 1", train_number: "SIM-01", dep: 1290, arr: 1470 },
    { id: "alt-2", option_label: "OPTION B", train_name: "Demo Express 2", train_number: "SIM-02", dep: 1335, arr: 1500 },
  ];
  let best = false;
  const alternatives = altBases.map((a) => {
    const wait = a.dep - estArr1;
    const feasibility: "FEASIBLE" | "TIGHT" | "MISSED" = wait < 0 ? "MISSED" : wait < 15 ? "TIGHT" : "FEASIBLE";
    const recommended = feasibility === "FEASIBLE" && !best;
    if (recommended) best = true;
    return {
      id: a.id,
      option_label: a.option_label,
      train_name: a.train_name,
      train_number: a.train_number,
      origin: "Chennai",
      destination: "Bengaluru",
      departure: fmt(a.dep),
      arrival: fmt(a.arr),
      duration_minutes: a.arr - a.dep,
      waiting_time_minutes: wait,
      waiting_time_label: fmtWait(wait),
      feasibility,
      recommended,
      explanation:
        feasibility === "MISSED"
          ? `Departs ${Math.abs(wait)} min before your estimated arrival.`
          : recommended
            ? `Safest earliest option — provides ${fmtWait(wait)} wait at Chennai.`
            : `Backup option with ${fmtWait(wait)} waiting window.`,
      data_source: "SIMULATED_DEMO",
      is_demo: true,
      disclaimer: "Simulated recommendation only — not live availability or bookable inventory.",
    };
  });

  return {
    id: 0,
    title: "Madurai → Chennai → Bengaluru (Demo)",
    is_demo: true,
    is_active: true,
    data_source: "SIMULATED_DEMO",
    share_enabled: false,
    updated_at: new Date().toISOString(),
    legs: [
      {
        id: 1,
        leg_order: 1,
        train_number: "12636",
        train_name: "Demo Pandian Express",
        origin: "Madurai",
        destination: "Chennai",
        boarding_station: "Madurai",
        journey_date: "Demo Day",
        scheduled_departure: "5:00 PM",
        scheduled_arrival: "8:00 PM",
        estimated_departure: fmt(dep1 + delayA),
        estimated_arrival: fmt(estArr1),
        departure_min: dep1,
        arrival_min: arr1,
        delay_minutes: delayA,
        is_cancelled: cancelledA,
        platform: null,
        platform_verified: false,
        transfer_min_required: transferReq,
        boarding_cutoff_min: 5,
        extraction_source: "demo",
      },
      {
        id: 2,
        leg_order: 2,
        train_number: "12608",
        train_name: "Demo Lalbagh Express",
        origin: "Chennai",
        destination: "Bengaluru",
        boarding_station: "Chennai",
        journey_date: "Demo Day",
        scheduled_departure: "8:50 PM",
        scheduled_arrival: "10:30 PM",
        estimated_departure: fmt(estDep2),
        estimated_arrival: fmt(arr2 + delayB),
        departure_min: dep2,
        arrival_min: arr2,
        delay_minutes: delayB,
        is_cancelled: false,
        platform: null,
        platform_verified: false,
        transfer_min_required: transferReq,
        boarding_cutoff_min: 5,
        extraction_source: "demo",
      },
    ],
    connections: [
      {
        from_leg_id: 1,
        to_leg_id: 2,
        station: "Chennai",
        risk_level,
        status_label,
        connection_missed: missed,
        safety_score,
        score_disclaimer: "Estimated prototype score — not a guaranteed railway prediction.",
        original_buffer_minutes: 50,
        delay_a_minutes: delayA,
        delay_b_minutes: delayB,
        remaining_buffer_minutes: remaining,
        estimated_required_transfer_minutes: reqEff,
        transfer_min_required: transferReq,
        boarding_cutoff_min: 5,
        platform_info: "Platform numbers unverified — follow live station announcements.",
        estimated_arrival: fmt(estArr1),
        estimated_arrival_min: estArr1,
        connecting_departure: fmt(estDep2),
        headline,
        why_reasons,
        recommendation,
      },
    ],
    primary_connection: {
      from_leg_id: 1,
      to_leg_id: 2,
      station: "Chennai",
      risk_level,
      status_label,
      connection_missed: missed,
      safety_score,
      score_disclaimer: "Estimated prototype score — not a guaranteed railway prediction.",
      original_buffer_minutes: 50,
      delay_a_minutes: delayA,
      delay_b_minutes: delayB,
      remaining_buffer_minutes: remaining,
      estimated_required_transfer_minutes: reqEff,
      transfer_min_required: transferReq,
      boarding_cutoff_min: 5,
      platform_info: "Platform numbers unverified — follow live station announcements.",
      estimated_arrival: fmt(estArr1),
      estimated_arrival_min: estArr1,
      connecting_departure: fmt(estDep2),
      headline,
      why_reasons,
      recommendation,
    },
    alternatives,
  };
}

// --- API Methods ---
export const apiV2 = {
  providerStatus: () => apiFetch<ProviderStatusBundle>("/api/v2/provider-status"),

  requestOtp: (phone: string, purpose: "signup" | "login", language: LanguageCode) =>
    apiFetch<{
      ok: boolean;
      phone_e164: string;
      phone_masked: string;
      expires_in_seconds: number;
      resend_cooldown_seconds: number;
      delivery_status: string;
      sms_live: boolean;
      message: string;
      dev_otp?: string;
    }>("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, purpose, language }),
    }),

  verifyOtp: (phone: string, otp: string, full_name: string | undefined, preferred_language: LanguageCode) =>
    apiFetch<{ access_token: string; is_new_user: boolean; user: AuthUser }>("/api/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, otp, full_name, preferred_language }),
    }),

  guestEntry: (full_name: string, phone: string, preferred_language: LanguageCode) =>
    apiFetch<{ ok: boolean; access_token: string; is_guest: boolean; user: AuthUser }>("/api/auth/guest-entry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name, phone, preferred_language }),
    }),

  getMe: () => apiFetch<{ user: AuthUser }>("/api/auth/me"),

  logout: () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  updateProfile: (updates: Partial<AuthUser>) =>
    apiFetch<{ user: AuthUser }>("/api/v2/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    }),

  uploadTicketOcr: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiFetch<{
      extraction_id: number;
      ocr_engine: string;
      ocr_status: string;
      extracted: Record<string, string | null>;
      extracted_legs?: Array<{
        extracted: Record<string, string | null>;
        missing_fields: string[];
        warnings: string[];
      }>;
      missing_fields: string[];
      warnings: string[];
      privacy_note: string;
    }>("/api/v2/tickets/ocr", { method: "POST", body: fd });
  },

  parseTicketText: (raw_text: string) =>
    apiFetch<{
      extraction_id: number;
      ocr_engine: string;
      ocr_status: string;
      extracted: Record<string, string | null>;
      extracted_legs?: Array<{
        extracted: Record<string, string | null>;
        missing_fields: string[];
        warnings: string[];
      }>;
      missing_fields: string[];
      warnings: string[];
      privacy_note: string;
    }>("/api/v2/tickets/parse-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw_text }),
    }),

  validateTickets: (legs: Array<Record<string, unknown>>) =>
    apiFetch<{
      valid: boolean;
      errors: string[];
      warnings: string[];
      connections: Array<{
        from_leg: number;
        to_leg: number;
        station: string;
        next_station: string;
        buffer_minutes: number;
        estimated_required_minutes: number;
        is_overnight: boolean;
        stations_match: boolean;
        transfer_is_estimated: boolean;
      }>;
    }>("/api/v2/tickets/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ legs }),
    }),

  listJourneys: () => apiFetch<{ journeys: JourneyV2[]; authenticated: boolean }>("/api/v2/journeys"),

  createJourney: (payload: {
    title?: string;
    is_demo?: boolean;
    data_source?: string;
    legs: Array<{
      pnr_number?: string;
      train_number: string;
      train_name: string;
      origin: string;
      destination: string;
      boarding_station?: string;
      journey_date?: string;
      scheduled_departure: string;
      scheduled_arrival: string;
      delay_minutes?: number;
      transfer_min_required?: number;
      boarding_cutoff_min?: number;
      extraction_source?: string;
    }>;
  }) =>
    apiFetch<JourneyV2>("/api/v2/journeys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  activateJourney: (id: number) => apiFetch<JourneyV2>(`/api/v2/journeys/${id}/activate`, { method: "POST" }),

  simulateLeg: (
    journeyId: number,
    payload: { leg_id: number; delay_minutes: number; is_cancelled: boolean; transfer_min_required?: number }
  ) =>
    apiFetch<JourneyV2>(`/api/v2/journeys/${journeyId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  toggleShare: (journeyId: number, enabled: boolean, consent_confirmed: boolean) =>
    apiFetch<{ ok: boolean; share_enabled: boolean; share_token: string | null }>(
      `/api/v2/journeys/${journeyId}/share`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, consent_confirmed }),
      }
    ),

  getNotifications: () =>
    apiFetch<{
      notifications: NotificationItem[];
      preferences: NotificationPreferences;
      provider_status: ProviderStatusBundle["notifications"];
    }>("/api/v2/notifications"),

  updateNotificationPrefs: (updates: Partial<NotificationPreferences>) =>
    apiFetch<{ preferences: NotificationPreferences }>("/api/v2/notifications/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    }),

  markRead: (id: number) => apiFetch<{ ok: boolean }>(`/api/v2/notifications/${id}/read`, { method: "POST" }),

  markAllRead: () => apiFetch<{ ok: boolean }>("/api/v2/notifications/read-all", { method: "POST" }),

  sendTestAlert: (station = "Chennai", buffer_minutes = 10) =>
    apiFetch<{ created: NotificationItem[] }>("/api/v2/notifications/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ station, buffer_minutes }),
    }),

  listContacts: () => apiFetch<{ contacts: TrustedContact[] }>("/api/v2/trusted-contacts"),

  addContact: (payload: { name: string; relationship: string; phone: string; consent_given: boolean }) =>
    apiFetch<{ contact: TrustedContact }>("/api/v2/trusted-contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  deleteContact: (id: number) => apiFetch<{ ok: boolean }>(`/api/v2/trusted-contacts/${id}`, { method: "DELETE" }),

  chatAi: (payload: {
    message: string;
    journey_id?: number;
    language: LanguageCode;
    journey_snapshot?: Record<string, unknown>;
  }) =>
    apiFetch<{
      reply: string;
      language: LanguageCode;
      data_source: string;
      suggestions: string[];
    }>("/api/v2/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
