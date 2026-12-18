import type { JourneyResponse, UserSettings } from "../types/journey";
import {
  DEFAULT_DELAY_MINUTES,
  DEFAULT_SETTINGS,
  buildLocalJourney,
} from "./demoData";

const STORAGE_KEY = "fog_mode_local_state_v1";

interface LocalPersistedState {
  delayMinutes: number;
  settings: UserSettings;
}

function readLocalState(): LocalPersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { delayMinutes: DEFAULT_DELAY_MINUTES, settings: { ...DEFAULT_SETTINGS } };
    }
    const parsed = JSON.parse(raw) as Partial<LocalPersistedState>;
    return {
      delayMinutes:
        typeof parsed.delayMinutes === "number" ? parsed.delayMinutes : DEFAULT_DELAY_MINUTES,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return { delayMinutes: DEFAULT_DELAY_MINUTES, settings: { ...DEFAULT_SETTINGS } };
  }
}

function writeLocalState(state: LocalPersistedState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

const API_TIMEOUT_MS = 1800;

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export interface ApiResult {
  journey: JourneyResponse;
  source: "backend" | "local";
}

export async function fetchJourney(): Promise<ApiResult> {
  try {
    const res = await fetchWithTimeout("/api/journey");
    if (res.ok) {
      const journey = (await res.json()) as JourneyResponse;
      writeLocalState({ delayMinutes: journey.risk.delay_minutes, settings: journey.settings });
      return { journey, source: "backend" };
    }
  } catch {
    // Backend unavailable; gracefully fall back to local simulation service
  }
  const local = readLocalState();
  return { journey: buildLocalJourney(local.delayMinutes, local.settings), source: "local" };
}

export async function simulateDelayApi(
  payload: { delay_minutes?: number; increment?: number }
): Promise<ApiResult> {
  try {
    const res = await fetchWithTimeout("/api/journey/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const journey = (await res.json()) as JourneyResponse;
      writeLocalState({ delayMinutes: journey.risk.delay_minutes, settings: journey.settings });
      return { journey, source: "backend" };
    }
  } catch {
    // Fall back to local calculation
  }

  const local = readLocalState();
  let nextDelay = local.delayMinutes;
  if (typeof payload.delay_minutes === "number") {
    nextDelay = payload.delay_minutes;
  } else if (typeof payload.increment === "number") {
    nextDelay = Math.min(120, local.delayMinutes + payload.increment);
  } else {
    nextDelay = local.delayMinutes < 120 ? Math.min(120, local.delayMinutes + 15) : DEFAULT_DELAY_MINUTES;
  }

  const updated = { ...local, delayMinutes: Math.max(0, Math.min(120, nextDelay)) };
  writeLocalState(updated);
  return { journey: buildLocalJourney(updated.delayMinutes, updated.settings), source: "local" };
}

export async function resetJourneyApi(): Promise<ApiResult> {
  try {
    const res = await fetchWithTimeout("/api/journey/reset", { method: "POST" });
    if (res.ok) {
      const journey = (await res.json()) as JourneyResponse;
      writeLocalState({ delayMinutes: journey.risk.delay_minutes, settings: journey.settings });
      return { journey, source: "backend" };
    }
  } catch {
    // Fall back to local reset
  }

  const local = readLocalState();
  const updated = { ...local, delayMinutes: DEFAULT_DELAY_MINUTES };
  writeLocalState(updated);
  return { journey: buildLocalJourney(updated.delayMinutes, updated.settings), source: "local" };
}

export async function updateSettingsApi(updates: Partial<UserSettings>): Promise<ApiResult> {
  try {
    const res = await fetchWithTimeout("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const journey = (await res.json()) as JourneyResponse;
      writeLocalState({ delayMinutes: journey.risk.delay_minutes, settings: journey.settings });
      return { journey, source: "backend" };
    }
  } catch {
    // Fall back to local settings persistence
  }

  const local = readLocalState();
  const updated: LocalPersistedState = {
    ...local,
    settings: { ...local.settings, ...updates },
  };
  writeLocalState(updated);
  return { journey: buildLocalJourney(updated.delayMinutes, updated.settings), source: "local" };
}
