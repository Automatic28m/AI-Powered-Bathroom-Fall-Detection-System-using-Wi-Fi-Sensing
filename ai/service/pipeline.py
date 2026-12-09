"""The processing chain from a recording to the filtered amplitude."""

from dataclasses import dataclass

import numpy as np

from service import dsp, ingest
from service.dapd import WINDOW_SAMPLES

HOP_SAMPLES = 100
# A window with more loss than this is mostly interpolation and must not be classified.
MAX_MISSING = 0.2


@dataclass
class Stages:
    resampled: np.ndarray
    hampel: np.ndarray
    outlier_mask: np.ndarray
    subtracted: np.ndarray
    filtered: np.ndarray


def process(rec: ingest.Recording, bg: np.ndarray) -> Stages:
    """Runs every filtering step and keeps each intermediate result."""
    resampled = ingest.resample(rec.t_s, ingest.amplitude(rec.iq), rec.meta["duration_s"])
    cleaned, outliers = dsp.hampel(resampled)
    subtracted = cleaned - bg
    return Stages(resampled, cleaned, outliers, subtracted, dsp.lowpass(subtracted))


@dataclass
class Window:
    start: int
    data: np.ndarray
    missing: float
    score: float
    usable: bool


def windows(rec: ingest.Recording, stages: Stages) -> list[Window]:
    """Every 3 s window of a take; callers must skip those not `usable` (too much loss)."""
    if len(stages.filtered) < WINDOW_SAMPLES:
        raise ValueError(f"take is shorter than one window ({WINDOW_SAMPLES} samples)")
    found = []
    for start in range(0, len(stages.filtered) - WINDOW_SAMPLES + 1, HOP_SAMPLES):
        data = stages.filtered[start : start + WINDOW_SAMPLES]
        missing = ingest.window_missing_ratio(rec.t_s, start, WINDOW_SAMPLES)
        found.append(Window(start, data, missing, dsp.motion_score(data), missing <= MAX_MISSING))
    return found


def strongest_window(filtered: np.ndarray) -> int:
    """Start of the 3 s window whose last 2 s move the most."""
    starts = range(0, len(filtered) - WINDOW_SAMPLES + 1, HOP_SAMPLES)
    return max(starts, key=lambda i: dsp.motion_score(filtered[i + 100 : i + WINDOW_SAMPLES]))
