export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
export type FeasibilityLevel = "FEASIBLE" | "TIGHT" | "MISSED";
export type LanguageCode = "en" | "ta" | "hi" | "te";
export type PageId = "overview" | "details" | "risk" | "recovery" | "settings";

export interface StationInfo {
  code: string;
  name: string;
  role: "source" | "interchange" | "destination";
}

export interface TrainLeg {
  id: string;
  train_number: string;
  train_name: string;
  origin: string;
  destination: string;
  scheduled_departure: string;
  scheduled_departure_min: number;
  scheduled_arrival: string;
  scheduled_arrival_min: number;
  estimated_arrival: string;
  estimated_arrival_min: number;
  delay_minutes: number;
  status: string;
  is_demo: boolean;
}

export interface ConnectionRisk {
  risk_level: RiskLevel;
  original_buffer_minutes: number;
  delay_minutes: number;
  remaining_buffer_minutes: number;
  connection_missed: boolean;
  label: string;
  headline: string;
  explanation: string;
  recommendation: string;
  first_leg_status: string;
  second_leg_status: string;
  thresholds: {
    low_min_buffer: number;
    medium_min_buffer: number;
    note: string;
  };
}

export interface AlternativeTrain {
  id: string;
  option_label: string;
  train_name: string;
  train_number: string;
  origin: string;
  destination: string;
  departure: string;
  departure_min: number;
  arrival: string;
  arrival_min: number;
  duration_minutes: number;
  waiting_time_minutes: number;
  waiting_time_label: string;
  feasibility: FeasibilityLevel;
  recommended: boolean;
  explanation: string;
  is_demo: boolean;
  disclaimer: string;
}

export interface UserSettings {
  passenger_name: string;
  language: LanguageCode;
  notifications_enabled: boolean;
  risk_alerts: boolean;
  delay_alerts: boolean;
  recovery_suggestions: boolean;
  demo_mode: boolean;
}

export interface JourneyResponse {
  data_label: string;
  is_demo: boolean;
  passenger_name: string;
  stations: StationInfo[];
  first_train: TrainLeg;
  connecting_train: TrainLeg;
  risk: ConnectionRisk;
  alternatives: AlternativeTrain[];
  settings: UserSettings;
  updated_at: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description: string;
  tone: "info" | "success" | "warning" | "danger";
}
