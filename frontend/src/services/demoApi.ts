import type {
  AwsReadinessStatus,
  DemoState,
  DemoTicket,
  ParsedRailwayMessage,
  RailwayMessageInput,
} from "../types/demo";

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || "Unable to complete request. Please try again.");
  }
  return data as T;
}

export const demoApi = {
  getState: () => req<DemoState>("/api/demo/state"),

  getSampleTickets: () =>
    req<{ tickets: DemoTicket[]; watermark: string; download_formats: string[] }>("/api/demo/sample-tickets"),

  loadSampleJourney: () =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/load-sample-journey", {
      method: "POST",
    }),

  parseMessages: (
    source_train_number: string,
    connecting_train_number: string,
    messages: RailwayMessageInput[]
  ) =>
    req<{
      ok: boolean;
      results: ParsedRailwayMessage[];
      valid_count: number;
      invalid_count: number;
      data_origin: string;
    }>("/api/demo/parse-messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_train_number, connecting_train_number, messages }),
    }),

  confirmTwoTickets: (
    source_ticket: DemoTicket,
    connecting_ticket: DemoTicket,
    messages: RailwayMessageInput[] = []
  ) =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/confirm-two-tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_ticket, connecting_ticket, messages }),
    }),

  processSms: (message: string, channel: "SMS" | "EMAIL" = "SMS") =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/process-sms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, channel }),
    }),

  triggerEvent: (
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
  ) =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }),

  reset: () =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/reset", {
      method: "POST",
    }),

  setMode: (mode: "DEMO" | "LIVE") =>
    req<{ ok: boolean; state: DemoState }>("/api/demo/mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    }),

  markNotificationRead: (id: number) =>
    req<{ ok: boolean }>(`/api/demo/notifications/${id}/read`, { method: "POST" }),

  markAllRead: () =>
    req<{ ok: boolean }>("/api/demo/notifications/read-all", { method: "POST" }),

  getAwsStatus: () => req<AwsReadinessStatus>("/api/demo/aws-status"),

  startSimulation: () =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/simulation/start", { method: "POST" }),

  pauseSimulation: () =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/simulation/pause", { method: "POST" }),

  resumeSimulation: () =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/simulation/resume", { method: "POST" }),

  restartSimulation: () =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/simulation/restart", { method: "POST" }),

  setSimulationSpeed: (speed: 1 | 2 | 5) =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/simulation/speed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speed }),
    }),

  advanceSimulation: () =>
    req<{ ok: boolean; summary: string; state: DemoState }>("/api/demo/simulation/advance", { method: "POST" }),
};
