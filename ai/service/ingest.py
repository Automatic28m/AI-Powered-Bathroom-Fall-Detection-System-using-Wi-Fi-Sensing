"""Reads recorded CSI takes and puts their amplitude on a uniform time grid."""

import json
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np

# The frame format is owned by the firmware, so its parser is reused instead of copied.
sys.path.append(str(Path(__file__).resolve().parents[2] / "firmware" / "tools"))
from csi_serial import FrameReader, LinkStats

RATE_HZ = 100
IQ_BYTES = 128
# L-LTF data subcarriers -26..-1 then +1..+26; DC and guard bands carry no channel information.
DATA_SUBCARRIERS = np.r_[38:64, 1:27]
TIMER_WRAP_US = 2**32


@dataclass
class Recording:
    meta: dict
    t_s: np.ndarray
    iq: np.ndarray
    rssi: np.ndarray


def load_recording(stem: Path) -> Recording:
    """Loads `<stem>.bin/.json/.csv`; times are seconds from the start of the take."""
    meta = json.loads(stem.with_suffix(".json").read_text(encoding="utf-8"))
    frames, _ = FrameReader().feed(stem.with_suffix(".bin").read_bytes())
    stats = LinkStats()
    frames = [f for f in frames if stats.add(f) and len(f.csi) >= IQ_BYTES]
    if len(frames) < 2:
        raise ValueError(f"{stem.name}: need at least 2 frames, found {len(frames)}")

    # The receiver clock is precise but has its own zero; the first CSV row anchors it.
    with stem.with_suffix(".csv").open(encoding="utf-8") as csv:
        csv.readline()
        offset_s = float(csv.readline().split(",")[0]) - meta["t_start"]
    t_us = np.array([f.t_us for f in frames], np.int64)
    t_s = ((t_us - t_us[0]) % TIMER_WRAP_US) / 1e6 + offset_s

    iq = np.stack([np.frombuffer(f.csi[:IQ_BYTES], np.int8) for f in frames])
    return Recording(meta, t_s, iq, np.array([f.rssi for f in frames]))


def amplitude(iq: np.ndarray) -> np.ndarray:
    values = iq.astype(float)
    return np.hypot(values[:, 0::2], values[:, 1::2])


def resample(t_s: np.ndarray, amp: np.ndarray, duration_s: float) -> np.ndarray:
    """Linear interpolation of the data subcarriers onto a 100 Hz grid."""
    grid = np.arange(round(duration_s * RATE_HZ)) / RATE_HZ
    return np.stack([np.interp(grid, t_s, amp[:, i]) for i in DATA_SUBCARRIERS], axis=1)


def window_missing_ratio(t_s: np.ndarray, start: int, length: int = 300) -> float:
    """Share of expected samples never received in the window starting at grid index `start`."""
    begin, end = start / RATE_HZ, (start + length) / RATE_HZ
    received = np.count_nonzero((t_s >= begin) & (t_s < end))
    return max(0.0, 1.0 - received / length)


def baseline_path(stem: Path, meta: dict) -> Path:
    """The empty-room take of a recording, expected in the same folder."""
    name = meta.get("baseline_file")
    if name:
        path = stem.parent / Path(name).name
    elif meta.get("activity") == "baseline":
        path = stem.with_suffix(".bin")
    else:
        raise FileNotFoundError(f"{stem.name} names no baseline recording")
    if not path.is_file():
        raise FileNotFoundError(f"baseline recording not found: {path}")
    return path
