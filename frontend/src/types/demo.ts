export type DemoRiskLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export interface DemoTicket {
  id?: string;
  role?: "source" | "connecting";
  reference: string;
  train_number: string;
  train_name: string;
  origin: string;
  destination: string;
  boarding_station?: string;
  journey_date: string;
  scheduled_departure: string;
  scheduled_arrival: string;
  delay_minutes?: number;
  predicted_arrival?: string;
  is_cancelled?: boolean;
  approaching_departure_min?: number | null;
  platform?: string | null;
  previous_platform?: string | null;
  platform_changed?: boolean;
  platform_simulated?: boolean;
  watermark?: string;
}

export interface DemoRiskAssessment {
  risk_level: DemoRiskLevel;
  risk_percentage: number;
  predicted_source_arrival: string;
  connecting_departure: string;
  available_transfer_minutes: number;
  estimated_transfer_minutes: number;
  connection_buffer_minutes: number;
  reason: string;
  recommended_action: string;
  thresholds: {
    low_above_minutes: number;
    moderate_range: string;
    high_range: string;
    critical_below_minutes: number;
    note: string;
  };
}

export interface DemoStationNode {
  index: number;
  name: string;
  code: string;
  leg: "source" | "interchange" | "connecting";
  role: "start" | "stop" | "interchange" | "end";
  status: "completed" | "current" | "next" | "upcoming";
  train_number?: string;
  scheduled_arrival?: string;
  predicted_arrival?: string;
  scheduled_departure?: string;
  delay_minutes?: number;
  route_progress_percent?: number;
}

export interface RailwayMessageInput {
  text: string;
  channel: "SMS" | "EMAIL";
}

export interface ParsedRailwayMessage {
  valid: boolean;
  channel: "SMS" | "EMAIL";
  role?: "source" | "connecting";
  train_number?: string;
  event_type?: "delay" | "platform_change" | "approaching_departure" | "cancellation";
  delay_minutes?: number;
  revised_eta?: string | null;
  previous_platform?: string | null;
  new_platform?: string | null;
  approaching_min?: number;
  summary?: string;
  error?: string;
  raw_message: string;
  data_origin: string;
}

export interface DemoPlatformTransfer {
  source_platform: string;
  connecting_platform: string;
  previous_connecting_platform?: string | null;
  platform_changed: boolean;
  estimated_walking_minutes: number;
  transfer_buffer_minutes: number;
  recommendation: string;
  is_simulated: boolean;
}

export interface DemoRecoveryOption {
  id: string;
  title: string;
  departure: string;
  arrival: string;
  type: string;
  reason: string;
  is_simulated: boolean;
  disclaimer: string;
}

export interface DemoEvent {
  id: number;
  train_number: string;
  event_type: string;
  summary: string;
  raw_message?: string;
  created_at: string;
}

export interface DemoNotification {
  id: number;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  event_type: string;
  category?: string;
  is_read: boolean;
  channel: string;
  delivery_status?: "Generated" | "Queued" | "Sent" | "Failed" | "Delivered";
  sms_provider?: string;
  sms_delivery_note?: string | null;
  created_at: string;
}

export interface ScheduledReminder {
  id: number;
  event_type: string;
  category: string;
  title: string;
  trigger_sim_min: number;
  trigger_time_label: string;
  status: "pending" | "triggered" | "cancelled";
  triggered_at?: string | null;
}

export interface SmsProviderStatus {
  sms_provider: string;
  sms_live: boolean;
  whatsapp_available: boolean;
  note: string;
}

export interface SampleSmsOption {
  id: string;
  label: string;
  text: string;
}

export interface DemoSimulationState {
  status: "running" | "paused" | "completed";
  speed: 1 | 2 | 5;
  route_progress: number;
  progress_percent: number;
  current_station: string;
  previous_station: string;
  next_station: string;
  active_train_number: string;
  simulated_clock: string;
  movement_status: string;
  last_updated: string;
  base_rate_per_sec: number;
}

export interface DemoState {
  mode: "DEMO" | "LIVE";
  data_badge: string;
  live_available: boolean;
  live_error: string | null;
  journey_active: boolean;
  journey_title: string;
  simulation?: DemoSimulationState;
  source_train: DemoTicket;
  connecting_train: DemoTicket;
  platform_transfer: DemoPlatformTransfer;
  risk: DemoRiskAssessment;
  station_progression: DemoStationNode[];
  recovery_options: DemoRecoveryOption[];
  events: DemoEvent[];
  notifications: DemoNotification[];
  scheduled_notifications?: ScheduledReminder[];
  sms_provider_status?: SmsProviderStatus;
  sample_sms_messages: SampleSmsOption[];
  updated_at: string;
}

export interface AwsReadinessStatus {
  aws_active: boolean;
  local_mode: boolean;
  note: string;
  services: Record<string, { purpose: string; env_var: string; configured: boolean }>;
}
