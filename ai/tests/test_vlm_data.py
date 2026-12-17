"""The VLM data side must reproduce what train_nitro.py does for R(2+1)D.

The nested helpers of train_nitro.run_training (select, PerTake, augment, to_video) are cut out of
the source of the real file and executed here, so these tests fail if either side changes.
"""

import ast
import random
import sys
import textwrap
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training_nitro"))
pytest.importorskip("matplotlib")
torch = pytest.importorskip("torch")
import train_nitro as tn  # noqa: E402
import vlm_data  # noqa: E402
import vlm_metrics  # noqa: E402

SOURCE = Path(tn.__file__).read_text(encoding="utf-8")


def baseline(name):
    """Source of a function or class defined inside run_training."""
    tree = ast.parse(SOURCE)
    run = next(n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == "run_training")
    node = next(n for n in run.body if getattr(n, "name", None) == name)
    return textwrap.dedent(ast.get_source_segment(SOURCE, node))


def fake_samples():
    rng = random.Random(1)
    rows = []
    for split, n_fall, n_norm in (("train", 12, 20), ("val", 4, 6), ("test", 4, 6)):
        for k in range(n_fall + n_norm):
            fall = k < n_fall
            starts = [0.0] + ([1.5, 2.0, 2.5] if fall else tn.NORMAL_STARTS_S)
            for s in starts:
                rows.append(dict(take_id=f"{split}{k}", volunteer=f"p0{k % 3 + 1}", gen="v1",
                                 activity="fall" if fall else "walk", label="fall" if fall else "normal",
                                 split=split, start_s=s))
    for k in range(2):
        for s in range(0, 20):
            rows.append(dict(take_id=f"mon{k}", volunteer="p01", gen="v1", activity="free_move",
                             label="normal", split="monitor", start_s=float(s)))
    d = pd.DataFrame(rows)
    d["is_control"] = (d.start_s == tn.CONTROL_START_S) & (d.split != "monitor")
    d["is_eval"] = (d.start_s == tn.EVAL_START_S) & (d.split != "monitor")
    return d


def test_select_matches_train_nitro():
    samples = fake_samples()
    ns = {"samples": samples, "setup": tn.VARIANTS["D"], "holdout": None,
          "NORMAL_STARTS_S": tn.NORMAL_STARTS_S}
    exec(baseline("select"), ns)
    assert vlm_data.select_parts(samples, "D") == ns["select"]()


def test_select_matches_train_nitro_holdout():
    samples = fake_samples()
    ns = {"samples": samples, "setup": tn.VARIANTS["D"], "holdout": "p02",
          "NORMAL_STARTS_S": tn.NORMAL_STARTS_S}
    exec(baseline("select"), ns)
    assert vlm_data.select_parts(samples, "D", holdout="p02") == ns["select"]()


@pytest.mark.parametrize("seed", [42, 43, 44])
def test_epochs_match_train_nitro(seed):
    """Same windows, same copies, same order and same augmentation draws, epoch after epoch."""
    samples = fake_samples()
    parts = vlm_data.select_parts(samples, "D")
    ns = {"samples": samples, "random": random, "np": np, "flip_all": False}
    exec(baseline("augment"), ns)
    exec(baseline("PerTake"), ns)
    items = [(i, False) for i in parts["train"]]
    labels = (samples.label == "fall").to_numpy()
    items += [(i, True) for i in parts["train"] if labels[i]] * (tn.CFG["fall_copies"] - 1)
    sampler = ns["PerTake"](items, 3)

    density = np.arange(8 * 4 * 3, dtype=np.float32).reshape(8, 4, 3)
    random.seed(seed)
    expected = []
    for _ in range(3):  # three epochs: sampler first, then one augment draw per augmented item
        epoch = []
        for n in iter(sampler):
            i, aug = items[n]
            out = ns["augment"](density) if aug else density
            epoch.append((i, aug, out.tobytes()))
        expected.append(epoch)

    planner = vlm_data.EpochPlanner(samples, parts)
    assert len(planner) == len(sampler)
    random.seed(seed)
    for epoch in expected:
        got = [(i, aug, vlm_data.apply_augmentation(density, s, f).tobytes() if aug else density.tobytes())
               for i, s, f, aug in planner.plan()]
        assert got == epoch


def test_pixels_match_to_video_at_8_bit():
    import matplotlib
    import torch.nn.functional as F

    lut = torch.tensor(matplotlib.colormaps["jet"](np.linspace(0, 1, 256))[:, :3], dtype=torch.float32)
    mean = torch.tensor([0.43216, 0.394666, 0.37645]).view(3, 1, 1, 1)
    std = torch.tensor([0.22803, 0.22145, 0.216989]).view(3, 1, 1, 1)
    ns = {"torch": torch, "np": np, "F": F, "lut": lut, "mean": mean, "std": std,
          "COLOR_MAX": tn.COLOR_MAX, "cfg": tn.CFG}
    exec(baseline("to_video"), ns)
    rng = np.random.default_rng(0)
    density = (rng.random((8, 20, 20)) * 0.3).astype(np.float16)
    video = ns["to_video"](density)  # (3, 8, H, W), normalised
    restored = (video * std + mean).permute(1, 2, 3, 0).mul(255).numpy()
    ours = vlm_data.density_to_rgb(density)
    assert ours.shape == (8, 112, 112, 3) and ours.dtype == np.uint8
    assert np.abs(ours.astype(float) - restored).max() <= 0.5 + 1e-3


def test_mosaic_layout():
    frames = np.stack([np.full((4, 4, 3), k, np.uint8) for k in range(8)])
    m = vlm_data.mosaic(frames)
    assert m.shape == (8, 16, 3)
    assert m[0, 0, 0] == 0 and m[0, 4, 0] == 1 and m[4, 0, 0] == 4 and m[4, 12, 0] == 7


def test_auc_and_wilson():
    assert vlm_metrics.auc_roc([1, 1, 0, 0], [0.9, 0.8, 0.3, 0.1]) == 1.0
    assert vlm_metrics.auc_roc([1, 0], [0.5, 0.5]) == 0.5
    assert np.isnan(vlm_metrics.auc_roc([1, 1], [0.2, 0.3]))
    lo, hi = vlm_metrics.wilson(18, 18)
    assert hi == pytest.approx(1.0) and lo == pytest.approx(0.8241, abs=1e-3)


def test_metrics_follow_train_nitro_rules():
    samples = fake_samples()
    parts = vlm_data.select_parts(samples, "D")
    rng = np.random.default_rng(0)
    frames = []
    for name, idx in parts.items():
        d = samples.loc[idx].assign(part=name)
        d["p_fall"] = np.where(d.label == "fall", rng.uniform(0.4, 1, len(d)), rng.uniform(0, 0.6, len(d)))
        frames.append(d)
    preds = pd.concat(frames)
    m = vlm_metrics.metrics_from_predictions(preds)
    val = preds[preds.part == "val"]
    assert m["threshold"] == tn.choose_threshold((val.label == "fall").to_numpy(), val.p_fall.to_numpy())
    t = m["test"]
    assert t["tp"] + t["fn"] + t["fp"] + t["tn"] == len(preds[preds.part == "test"])
    assert 0 <= m["false_alarms_per_hour"] and "control_balanced_accuracy" in m
