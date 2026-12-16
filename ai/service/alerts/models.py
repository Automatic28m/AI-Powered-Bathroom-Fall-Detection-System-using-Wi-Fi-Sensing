from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class FallAlert:
    event_id: int
    bathroom_id: int
    bathroom: str
    house: str
    detected_at: datetime  # timezone aware
    confidence: float


@dataclass(frozen=True)
class Recipient:
    account_id: int
    email: str
    full_name: str
