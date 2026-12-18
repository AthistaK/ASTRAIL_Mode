"""Provider interface for future real train-status API integration.

Currently only DemoTrainStatusProvider is implemented. No external or official
railway API is connected in this prototype.
"""

from abc import ABC, abstractmethod
from typing import Dict, Any

from app.services.demo_data import (
    FIRST_TRAIN_BASE,
    CONNECTING_TRAIN_BASE,
    ALTERNATIVE_TRAINS_BASE,
    STATIONS,
)


class TrainStatusProvider(ABC):
    """Abstract provider contract for swappable train data sources."""

    @abstractmethod
    def get_stations(self) -> list:
        raise NotImplementedError

    @abstractmethod
    def get_first_train(self) -> Dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    def get_connecting_train(self) -> Dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    def get_alternatives(self) -> list:
        raise NotImplementedError


class DemoTrainStatusProvider(TrainStatusProvider):
    """Local fictional simulation provider."""

    def get_stations(self) -> list:
        return STATIONS

    def get_first_train(self) -> Dict[str, Any]:
        return dict(FIRST_TRAIN_BASE)

    def get_connecting_train(self) -> Dict[str, Any]:
        return dict(CONNECTING_TRAIN_BASE)

    def get_alternatives(self) -> list:
        return [dict(item) for item in ALTERNATIVE_TRAINS_BASE]
