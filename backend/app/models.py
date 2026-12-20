"""Pydantic schemas for FOG MODE API."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field

RiskLevel = Literal["LOW", "MEDIUM", "HIGH"]
FeasibilityLevel = Literal["FEASIBLE", "TIGHT", "MISSED"]
LanguageCode = Literal["en", "ta", "hi", "te"]


class StationInfo(BaseModel):
    code: str
    name: str
    role: Literal["source", "interchange", "destination"]


class TrainLeg(BaseModel):
    id: str
    train_number: str
    train_name: str
    origin: str
    destination: str
    scheduled_departure: str
    scheduled_departure_min: int
    scheduled_arrival: str
    scheduled_arrival_min: int
    estimated_arrival: str
    estimated_arrival_min: int
    delay_minutes: int
    status: str
    is_demo: bool = True


class ConnectionRisk(BaseModel):
    risk_level: RiskLevel
    original_buffer_minutes: int
    delay_minutes: int
    remaining_buffer_minutes: int
    connection_missed: bool
    label: str
    headline: str
    explanation: str
    recommendation: str
    first_leg_status: str
    second_leg_status: str
    thresholds: dict


class AlternativeTrain(BaseModel):
    id: str
    option_label: str
    train_name: str
    train_number: str
    origin: str
    destination: str
    departure: str
    departure_min: int
    arrival: str
    arrival_min: int
    duration_minutes: int
    waiting_time_minutes: int
    waiting_time_label: str
    feasibility: FeasibilityLevel
    recommended: bool
    explanation: str
    is_demo: bool = True
    disclaimer: str = "Simulated demo example – not a live or bookable train."


class UserSettings(BaseModel):
    passenger_name: str = "Traveller"
    language: LanguageCode = "en"
    notifications_enabled: bool = True
    risk_alerts: bool = True
    delay_alerts: bool = True
    recovery_suggestions: bool = True
    demo_mode: bool = True


class SettingsUpdate(BaseModel):
    passenger_name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    language: Optional[LanguageCode] = None
    notifications_enabled: Optional[bool] = None
    risk_alerts: Optional[bool] = None
    delay_alerts: Optional[bool] = None
    recovery_suggestions: Optional[bool] = None
    demo_mode: Optional[bool] = None


class SimulateDelayRequest(BaseModel):
    delay_minutes: Optional[int] = Field(default=None, ge=0, le=120)
    increment: Optional[int] = Field(default=None, ge=1, le=60)


class JourneyResponse(BaseModel):
    data_label: str
    is_demo: bool
    passenger_name: str
    stations: List[StationInfo]
    first_train: TrainLeg
    connecting_train: TrainLeg
    risk: ConnectionRisk
    alternatives: List[AlternativeTrain]
    settings: UserSettings
    updated_at: str


class JourneyStatusResponse(BaseModel):
    data_label: str
    delay_minutes: int
    first_train_estimated_arrival: str
    connecting_train_departure: str
    remaining_buffer_minutes: int
    risk_level: RiskLevel
    connection_missed: bool
    first_leg_status: str
    second_leg_status: str
    updated_at: str


class AlternativesResponse(BaseModel):
    data_label: str
    delay_minutes: int
    original_connection_at_risk: bool
    connection_missed: bool
    banner_message: str
    alternatives: List[AlternativeTrain]
