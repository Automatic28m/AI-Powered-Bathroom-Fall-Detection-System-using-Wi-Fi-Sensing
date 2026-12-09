"""Signal filtering applied to the resampled amplitude, shape (samples, subcarriers)."""

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from scipy.signal import butter, filtfilt

from service.ingest import RATE_HZ

HAMPEL_HALF_WINDOW = 5
HAMPEL_SIGMAS = 3.0
# Quantised amplitudes often give a zero MAD; the floor stops tiny steps counting as outliers.
HAMPEL_MAD_FLOOR = 0.5
MAD_TO_STD = 1.4826
LOWPASS_ORDER = 4
LOWPASS_CUTOFF_HZ = 10
# TODO(phanlop): provisional, set from one volunteer and one room; tune on the full dataset.
MOTION_THRESHOLD = 0.45


def hampel(x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Replaces outliers with the local median; returns the result and the replaced mask."""
    k = HAMPEL_HALF_WINDOW
    windows = sliding_window_view(np.pad(x, ((k, k), (0, 0)), mode="edge"), 2 * k + 1, axis=0)
    median = np.median(windows, axis=-1)
    mad = MAD_TO_STD * np.median(np.abs(windows - median[..., None]), axis=-1)
    outlier = np.abs(x - median) > HAMPEL_SIGMAS * np.maximum(mad, HAMPEL_MAD_FLOOR)
    return np.where(outlier, median, x), outlier


def background(baseline_amp: np.ndarray) -> np.ndarray:
    """The static channel of an empty room: one value per subcarrier."""
    return np.median(hampel(baseline_amp)[0], axis=0)


def lowpass(x: np.ndarray) -> np.ndarray:
    """Zero-phase Butterworth low-pass; body movement lies below the cut-off."""
    b, a = butter(LOWPASS_ORDER, LOWPASS_CUTOFF_HZ, fs=RATE_HZ)
    return filtfilt(b, a, x, axis=0)


def motion_score(window: np.ndarray) -> float:
    return float(window.std(axis=0).mean())
