import numpy as np
import pytest

from service import dsp


def test_hampel_removes_spike():
    x = np.full((50, 2), 10.0)
    x[20, 1] = 50.0
    cleaned, mask = dsp.hampel(x)
    assert cleaned == pytest.approx(np.full((50, 2), 10.0))
    assert np.argwhere(mask).tolist() == [[20, 1]]


def test_hampel_flat_signal():
    x = np.full((50, 1), 10.0)
    x[::7] += 0.4
    cleaned, mask = dsp.hampel(x)
    assert cleaned == pytest.approx(x)
    assert not mask.any()


def test_background_median():
    assert dsp.background(np.full((100, 52), 7.0)) == pytest.approx(np.full(52, 7.0))


def test_lowpass():
    t = np.arange(1000) / 100
    slow = np.sin(2 * np.pi * 2 * t)[:, None]
    fast = np.sin(2 * np.pi * 25 * t)[:, None]
    assert np.abs(dsp.lowpass(slow)[200:800]).max() > 0.95
    assert np.abs(dsp.lowpass(fast)[200:800]).max() < 0.02


def test_motion_score():
    t = np.arange(300) / 100
    assert dsp.motion_score(np.full((300, 52), 3.0)) == 0.0
    assert dsp.motion_score(np.sin(2 * np.pi * t)[:, None]) == pytest.approx(0.707, abs=1e-3)
