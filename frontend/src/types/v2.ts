export type LanguageCode = "en" | "ta" | "hi" | "te";

export type ScreenId =
  | "landing"
  | "auth"
  | "onboarding"
  | "upload"
  | "confirm"
  | "dashboard"
  | "timeline"
  | "risk"
  | "recovery"
  | "chat"
  | "notifications"
  | "language"
  | "profile";

export interface AuthUser {
  id: number;
  phone_e164: string;
  phone_masked: string;
  full_name: string;
  preferred_language: LanguageCode;
  onboarding_completed: boolean;
  tutorial_completed: boolean;
  accessibility_large_text: boolean;
  accessibility_high_contrast: boolean;
  accessibility_voice_alerts: boolean;
  is_verified: boolean;
  is_guest?: boolean;
  created_at: string;
  updated_at: string;
}

export interface MultiLegValidationResult {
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
}

export interface JourneyLegV2 {
  id: number;
  journey_id?: number;
  leg_order: number;
  pnr_number?: string | null;
  train_number: string;
  train_name: string;
  origin: string;
  destination: string;
  boarding_station?: string | null;
  journey_date?: string | null;
  scheduled_departure: string;
  scheduled_arrival: string;
  estimated_departure: string;
  estimated_arrival: string;
  departure_min: number;
  arrival_min: number;
  delay_minutes: number;
  is_cancelled: boolean;
  platform?: string | null;
  platform_verified: boolean;
  transfer_min_required: number;
  boarding_cutoff_min: number;
  extraction_source: string;
  confidence_note?: string | null;
}

export interface ConnectionEvaluation {
  from_leg_id: number;
  to_leg_id: number;
  station: string;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  status_label: string;
  connection_missed: boolean;
  safety_score: number;
  score_disclaimer: string;
  original_buffer_minutes: number;
  delay_a_minutes: number;
  delay_b_minutes: number;
  remaining_buffer_minutes: number;
  estimated_required_transfer_minutes: number;
  transfer_min_required: number;
  boarding_cutoff_min: number;
  platform_info: string;
  estimated_arrival: string;
  estimated_arrival_min: number;
  connecting_departure: string;
  headline: string;
  why_reasons: string[];
  recommendation: string;
}

export interface RecoveryAlternative {
  id: string;
  option_label: string;
  train_name: string;
  train_number: string;
  origin: string;
  destination: string;
  departure: string;
  arrival: string;
  duration_minutes: number;
  waiting_time_minutes: number;
  waiting_time_label: string;
  feasibility: "FEASIBLE" | "TIGHT" | "MISSED";
  recommended: boolean;
  explanation: string;
  data_source: string;
  is_demo: boolean;
  disclaimer: string;
}

export interface JourneyV2 {
  id: number;
  user_id?: number | null;
  title: string;
  is_demo: boolean;
  is_active: boolean;
  data_source: "SIMULATED_DEMO" | "USER_ENTERED" | "OCR_VERIFIED" | "LIVE_PROVIDER";
  share_enabled: boolean;
  share_token?: string | null;
  updated_at: string;
  legs: JourneyLegV2[];
  connections: ConnectionEvaluation[];
  primary_connection: ConnectionEvaluation | null;
  alternatives: RecoveryAlternative[];
}

export interface DraftLeg {
  local_id: string;
  pnr_number: string;
  train_number: string;
  train_name: string;
  origin: string;
  destination: string;
  boarding_station: string;
  journey_date: string;
  scheduled_departure: string;
  scheduled_arrival: string;
  delay_minutes: number;
  transfer_min_required: number;
  boarding_cutoff_min: number;
  extraction_source: string;
  missing_fields: string[];
  warnings: string[];
  ocr_status?: string;
}

export interface NotificationItem {
  id: number;
  event_type: string;
  severity: "info" | "warning" | "critical";
  channel: "sms" | "in_app" | "whatsapp";
  language: string;
  title: string;
  message: string;
  delivery_status: string;
  provider_name: string;
  error_detail?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationPreferences {
  sms_enabled: boolean;
  in_app_enabled: boolean;
  whatsapp_enabled: boolean;
  whatsapp_consent: boolean;
  delay_updates: boolean;
  risk_alerts: boolean;
  critical_warnings: boolean;
  platform_changes: boolean;
  cancellation_alerts: boolean;
  missed_connection_alerts: boolean;
  alternative_suggestions: boolean;
  recovery_updates: boolean;
}

export interface TrustedContact {
  id: number;
  name: string;
  relationship: string;
  phone_e164: string;
  consent_given: boolean;
  created_at: string;
}

export interface ProviderStatusBundle {
  railway: { provider: string; is_live: boolean; credentials_present: boolean; note: string };
  notifications: { sms_provider: string; sms_live: boolean; whatsapp_available: boolean; note: string };
  ocr: { tesseract_available: boolean; cloud_ocr_configured: boolean; text_parser_available: boolean; note: string };
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  language: LanguageCode;
  dataSource?: string;
  timestamp: string;
}
