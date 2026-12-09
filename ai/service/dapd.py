"""Dynamic Amplitude Probability Density (DAPD): the image the classifier receives."""

import numpy as np

WINDOW_SAMPLES = 300
FRAME_COUNT = 8
FRAME_SAMPLES = 100
FRAME_STEP = 25
BANDWIDTH = 1.5
GRID = np.linspace(-25, 25, 200)


def dapd(window: np.ndarray) -> np.ndarray:
    """Gaussian KDE of each subcarrier in 8 overlapping 1 s frames: (8, subcarriers, 200)."""
    if len(window) != WINDOW_SAMPLES:
        raise ValueError(f"window must have {WINDOW_SAMPLES} samples, got {len(window)}")
    scale = FRAME_SAMPLES * BANDWIDTH * np.sqrt(2 * np.pi)
    frames = []
    for k in range(1, FRAME_COUNT + 1):
        part = window[k * FRAME_STEP : k * FRAME_STEP + FRAME_SAMPLES]
        distance = (GRID[None, None, :] - part[:, :, None]) / BANDWIDTH
        frames.append(np.exp(-0.5 * distance**2).sum(axis=0) / scale)
    return np.stack(frames)


def clipped_ratio(window: np.ndarray) -> float:
    """Share of values outside the grid, whose density the image cannot show."""
    return float(np.mean((window < GRID[0]) | (window > GRID[-1])))
