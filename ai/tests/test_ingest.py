import json
import struct

import numpy as np
import pytest

from service import ingest


def encode(seq: int, t_us: int, csi: bytes) -> bytes:
    header = struct.pack("<BBHHIbBH", 2, 0, seq, seq, t_us, -40, 6, len(csi))
    checksum = 0
    for byte in header + csi:
        checksum ^= byte
    return b"\xa5\x5a" + header + bytes([checksum]) + csi


def write_recording(folder, frames: int):
    stem = folder / "a_p01_fall_01"
    stem.with_suffix(".bin").write_bytes(
        b"".join(encode(i, i * 10_000, bytes([3, 4] * 64)) for i in range(frames))
    )
    stem.with_suffix(".json").write_text(json.dumps({"t_start": 100.0, "duration_s": 10.0}))
    stem.with_suffix(".csv").write_text("Timestamp,RSSI\n100.005,-40\n")
    return stem


def test_load_recording_reads_frames_and_time_offset(tmp_path):
    rec = ingest.load_recording(write_recording(tmp_path, 3))
    assert rec.iq.shape == (3, 128)
    assert rec.t_s == pytest.approx([0.005, 0.015, 0.025], abs=1e-6)
    assert list(rec.rssi) == [-40, -40, -40]


def test_amplitude():
    iq = np.array([[3, 4] * 64], dtype=np.int8)
    assert ingest.amplitude(iq) == pytest.approx(np.full((1, 64), 5.0))


def test_subcarriers():
    index = list(ingest.DATA_SUBCARRIERS)
    assert len(index) == 52
    assert (index[0], index[-1]) == (38, 26)
    assert not set(index) & {0, *range(27, 38)}


def test_resample_shape():
    t = np.arange(0, 10.0, 0.02)
    amp = np.repeat(t[:, None], 64, axis=1)
    out = ingest.resample(t, amp, 10.0)
    assert out.shape == (1000, 52)
    assert out[501, 0] == pytest.approx(5.01)


def test_window_missing_ratio():
    t = np.arange(1000) / 100
    kept = np.delete(t, np.arange(100, 190))
    assert ingest.window_missing_ratio(kept, 0) == pytest.approx(0.30)
    assert ingest.window_missing_ratio(t, 0) == 0.0


def test_too_short_raises(tmp_path):
    with pytest.raises(ValueError, match="at least 2 frames"):
        ingest.load_recording(write_recording(tmp_path, 1))


def test_missing_baseline(tmp_path):
    meta = {"baseline_file": "2026-11-29/p01/a_p01_baseline_01.bin"}
    with pytest.raises(FileNotFoundError, match="a_p01_baseline_01.bin"):
        ingest.baseline_path(tmp_path / "a_p01_fall_01", meta)


def test_baseline_take_is_its_own_baseline(tmp_path):
    stem = write_recording(tmp_path, 3)
    meta = {"activity": "baseline", "baseline_file": None}
    assert ingest.baseline_path(stem, meta) == stem.with_suffix(".bin")


def test_take_without_baseline_reference(tmp_path):
    with pytest.raises(FileNotFoundError, match="a_p01_fall_01 names no baseline"):
        ingest.baseline_path(
            tmp_path / "a_p01_fall_01", {"activity": "fall", "baseline_file": None}
        )
