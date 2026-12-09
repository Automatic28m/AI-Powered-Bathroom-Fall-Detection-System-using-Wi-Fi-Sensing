import numpy as np
import pytest

from service import dapd, pipeline
from service.ingest import Recording


def test_dapd_shape():
    assert dapd.dapd(np.zeros((300, 52))).shape == (8, 52, 200)


def test_dapd_density():
    frames = dapd.dapd(np.zeros((300, 52)))
    step = dapd.GRID[1] - dapd.GRID[0]
    assert frames.sum(axis=2) * step == pytest.approx(np.ones((8, 52)), abs=0.01)
    assert abs(dapd.GRID[frames[0, 0].argmax()]) <= step


def test_dapd_frames_use_their_own_samples():
    window = np.zeros((300, 52))
    window[200:] = 10.0
    frames = dapd.dapd(window)
    assert dapd.GRID[frames[7, 0].argmax()] == pytest.approx(10.0, abs=0.2)
    assert dapd.GRID[frames[0, 0].argmax()] == pytest.approx(0.0, abs=0.2)


def test_dapd_bad_length():
    with pytest.raises(ValueError, match="300"):
        dapd.dapd(np.zeros((200, 52)))


def test_clipped_ratio():
    window = np.zeros((300, 52))
    window[:150] = 30.0
    assert dapd.clipped_ratio(window) == pytest.approx(0.5)


def test_process_shapes():
    t = np.arange(1000) / 100
    iq = np.tile(np.array([3, 4] * 64, np.int8), (1000, 1))
    stages = pipeline.process(Recording({"duration_s": 10.0}, t, iq, np.zeros(1000)), np.zeros(52))
    for name in ("resampled", "hampel", "outlier_mask", "subtracted", "filtered"):
        assert getattr(stages, name).shape == (1000, 52), name
    assert stages.filtered == pytest.approx(np.full((1000, 52), 5.0))


def test_strongest_window():
    x = np.zeros((1000, 52))
    x[650:710] = np.sin(np.arange(60))[:, None] * 5
    assert pipeline.strongest_window(x) == 500


def recording(t_s: np.ndarray, duration_s: float) -> Recording:
    iq = np.tile(np.array([3, 4] * 64, np.int8), (len(t_s), 1))
    return Recording({"duration_s": duration_s}, t_s, iq, np.zeros(len(t_s)))


def test_windows_cover_whole_take():
    rec = recording(np.arange(6000) / 100, 60.0)
    found = pipeline.windows(rec, pipeline.process(rec, np.zeros(52)))
    assert [w.start for w in found] == list(range(0, 5701, 100))
    assert all(w.usable and w.missing == 0 and w.score == pytest.approx(0) for w in found)
    assert found[0].data.shape == (300, 52)


def test_windows_flag_dropout():
    t = np.arange(1000) / 100
    rec = recording(t[(t < 4) | (t >= 6)], 10.0)
    found = pipeline.windows(rec, pipeline.process(rec, np.zeros(52)))
    assert [w.start for w in found if not w.usable] == [200, 300, 400, 500]


def test_short_take_raises():
    rec = recording(np.arange(200) / 100, 2.0)
    with pytest.raises(ValueError, match="shorter than one window"):
        pipeline.windows(rec, pipeline.process(rec, np.zeros(52)))
