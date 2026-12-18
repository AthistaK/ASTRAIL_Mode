import type {
  AlternativeTrain,
  ConnectionRisk,
  JourneyResponse,
  RiskLevel,
  StationInfo,
  UserSettings,
} from "../types/journey";

export const DATA_LABEL = "DEMO SIMULATION – NOT LIVE RAILWAY DATA";
export const DEFAULT_DELAY_MINUTES = 40;
export const ORIGINAL_BUFFER_MINUTES = 50; // 8:50 PM - 8:00 PM
export const LOW_THRESHOLD_MIN = 30;
export const MEDIUM_THRESHOLD_MIN = 10;

export const STATIONS: StationInfo[] = [
  { code: "MDU", name: "Madurai", role: "source" },
  { code: "MAS", name: "Chennai", role: "interchange" },
  { code: "SBC", name: "Bengaluru", role: "destination" },
];

export const FIRST_TRAIN_BASE = {
  id: "leg-1",
  train_number: "12636",
  train_name: "Demo Pandian Express",
  origin: "Madurai",
  destination: "Chennai",
  scheduled_departure_min: 17 * 60, // 5:00 PM
  scheduled_arrival_min: 20 * 60, // 8:00 PM
};

export const CONNECTING_TRAIN_BASE = {
  id: "leg-2",
  train_number: "12608",
  train_name: "Demo Lalbagh Express",
  origin: "Chennai",
  destination: "Bengaluru",
  scheduled_departure_min: 20 * 60 + 50, // 8:50 PM
  scheduled_arrival_min: 22 * 60 + 30, // 10:30 PM
};

const ALTERNATIVE_TRAINS_BASE = [
  {
    id: "alt-1",
    option_label: "OPTION A",
    train_name: "Demo Express 1",
    train_number: "SIM-01",
    origin: "Chennai",
    destination: "Bengaluru",
    departure_min: 21 * 60 + 30, // 9:30 PM
    arrival_min: 24 * 60 + 30, // 12:30 AM
  },
  {
    id: "alt-2",
    option_label: "OPTION B",
    train_name: "Demo Express 2",
    train_number: "SIM-02",
    origin: "Chennai",
    destination: "Bengaluru",
    departure_min: 22 * 60 + 15, // 10:15 PM
    arrival_min: 25 * 60, // 1:00 AM
  },
];

export const DEFAULT_SETTINGS: UserSettings = {
  passenger_name: "Traveller",
  language: "en",
  notifications_enabled: true,
  risk_alerts: true,
  delay_alerts: true,
  recovery_suggestions: true,
  demo_mode: true,
};

export function formatTime12h(minutesFromMidnight: number): string {
  const wrapped = ((minutesFromMidnight % 1440) + 1440) % 1440;
  const hours24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const period = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${period}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 0) return `${Math.abs(minutes)} min overdue`;
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (rem === 0) return `${hrs} hr`;
  return `${hrs} hr ${rem} min`;
}

export function calculateRisk(delayMinutes: number): ConnectionRisk {
  const clamped = Math.max(0, Math.min(120, Math.round(delayMinutes)));
  const remaining = ORIGINAL_BUFFER_MINUTES - clamped;
  const missed = remaining < 0;

  let risk_level: RiskLevel;
  let label: string;
  let headline: string;
  let explanation: string;
  let recommendation: string;
  let first_leg_status: string;
  let second_leg_status: string;

  if (remaining >= LOW_THRESHOLD_MIN) {
    risk_level = "LOW";
    label = "LOW RISK";
    headline = "Connection looks comfortable";
    explanation = `With a ${clamped}-minute delay, you still have ${remaining} minutes to transfer at Chennai before your connecting train departs.`;
    recommendation = "No action needed right now. Continue monitoring your arrival time.";
    first_leg_status = clamped === 0 ? "On time at departure" : `Minor delay (+${clamped} min)`;
    second_leg_status = "Safe connection";
  } else if (remaining >= MEDIUM_THRESHOLD_MIN) {
    risk_level = "MEDIUM";
    label = "MEDIUM RISK";
    headline = "Tight transfer window ahead";
    explanation = `With a ${clamped}-minute delay, only ${remaining} minutes remain to switch trains at Chennai. Any further delay could put your connection at risk.`;
    recommendation = "Review alternative demo trains from Chennai to Bengaluru as a backup.";
    first_leg_status = clamped === 0 ? "On time at departure" : `Delayed +${clamped} min`;
    second_leg_status = "Tight connection";
  } else {
    risk_level = "HIGH";
    label = "HIGH RISK";
    if (missed) {
      headline = "Connection likely missed";
      explanation = `Your estimated arrival is ${Math.abs(remaining)} minutes after the connecting train's scheduled departure at Chennai.`;
      recommendation = "Switch to an alternative demo train from Chennai to Bengaluru.";
      second_leg_status = "Likely missed";
    } else {
      headline = "Very high chance of missing connection";
      explanation = `Your first train may reach Chennai with only ${remaining} minutes left — too tight for a reliable platform transfer.`;
      recommendation = "Consider an alternative demo train from Chennai to Bengaluru.";
      second_leg_status = "At risk";
    }
    first_leg_status = `Delayed +${clamped} min`;
  }

  return {
    risk_level,
    original_buffer_minutes: ORIGINAL_BUFFER_MINUTES,
    delay_minutes: clamped,
    remaining_buffer_minutes: remaining,
    connection_missed: missed,
    label,
    headline,
    explanation,
    recommendation,
    first_leg_status,
    second_leg_status,
    thresholds: {
      low_min_buffer: LOW_THRESHOLD_MIN,
      medium_min_buffer: MEDIUM_THRESHOLD_MIN,
      note: "Prototype thresholds, not official railway standards.",
    },
  };
}

export function calculateAlternatives(estimatedArrivalMin: number): AlternativeTrain[] {
  let firstFeasibleMarked = false;

  return ALTERNATIVE_TRAINS_BASE.map((alt) => {
    const wait = alt.departure_min - estimatedArrivalMin;
    const duration = alt.arrival_min - alt.departure_min;

    let feasibility: AlternativeTrain["feasibility"];
    let explanation: string;
    let recommended = false;

    if (wait < 0) {
      feasibility = "MISSED";
      explanation = `Departs ${Math.abs(wait)} minutes before your estimated arrival in Chennai. Not reachable under this delay scenario.`;
    } else if (wait < 15) {
      feasibility = "TIGHT";
      explanation = `Leaves only ${wait} minutes after your estimated Chennai arrival. A later option offers a safer transfer margin.`;
    } else {
      feasibility = "FEASIBLE";
      if (!firstFeasibleMarked) {
        recommended = true;
        firstFeasibleMarked = true;
        explanation = `Earliest comfortable recovery option with a ${formatDuration(wait)} waiting buffer in Chennai.`;
      } else {
        explanation = `Extra buffer option with a ${formatDuration(wait)} waiting window if your first train faces further delay.`;
      }
    }

    return {
      ...alt,
      departure: formatTime12h(alt.departure_min),
      arrival: formatTime12h(alt.arrival_min),
      duration_minutes: duration,
      waiting_time_minutes: wait,
      waiting_time_label: formatDuration(wait),
      feasibility,
      recommended,
      explanation,
      is_demo: true,
      disclaimer: "Simulated demo example – not a live or bookable train.",
    };
  });
}

export function buildLocalJourney(
  delayMinutes: number,
  settings: UserSettings = DEFAULT_SETTINGS
): JourneyResponse {
  const clamped = Math.max(0, Math.min(120, Math.round(delayMinutes)));
  const risk = calculateRisk(clamped);
  const estArrMin = FIRST_TRAIN_BASE.scheduled_arrival_min + clamped;

  return {
    data_label: DATA_LABEL,
    is_demo: true,
    passenger_name: settings.passenger_name,
    stations: STATIONS,
    first_train: {
      ...FIRST_TRAIN_BASE,
      scheduled_departure: formatTime12h(FIRST_TRAIN_BASE.scheduled_departure_min),
      scheduled_arrival: formatTime12h(FIRST_TRAIN_BASE.scheduled_arrival_min),
      estimated_arrival: formatTime12h(estArrMin),
      estimated_arrival_min: estArrMin,
      delay_minutes: clamped,
      status: risk.first_leg_status,
      is_demo: true,
    },
    connecting_train: {
      ...CONNECTING_TRAIN_BASE,
      scheduled_departure: formatTime12h(CONNECTING_TRAIN_BASE.scheduled_departure_min),
      scheduled_arrival: formatTime12h(CONNECTING_TRAIN_BASE.scheduled_arrival_min),
      estimated_arrival: formatTime12h(CONNECTING_TRAIN_BASE.scheduled_arrival_min),
      estimated_arrival_min: CONNECTING_TRAIN_BASE.scheduled_arrival_min,
      delay_minutes: 0,
      status: risk.second_leg_status,
      is_demo: true,
    },
    risk,
    alternatives: calculateAlternatives(estArrMin),
    settings,
    updated_at: new Date().toISOString(),
  };
}
