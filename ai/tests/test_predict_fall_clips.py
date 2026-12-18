"""Step 1 of the FA/h experiment: window scores over the whole validation clips."""

import ast
import sys
import textwrap
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training_nitro"))
import predict_fall_clips as step1
import train_nitro as tn


def take(n, label, activity, person="p01"):
    return {
        "take_id": f"v1/{activity}_{n:02d}",
        "volunteer": person,
        "gen": "v1",
        "activity": activity,
        "label": label,
        "trial": n,
        "recorded_at": f"2026-12-01T10:{n:02d}",
        "extra": False,
    }


def test_only_the_validation_takes_of_the_training_split_are_selected():
    takes = [take(n, "fall", "fall") for n in range(1, 21)]
    takes += [take(n, "normal", "pick_up") for n in range(1, 21)]
    split = tn.assign_split(takes)

    chosen = step1.validation_takes(takes)

    assert {t["take_id"] for t in chosen} == set(split[split.split == "val"].take_id)
    assert {t["label"] for t in chosen} == {"fall", "normal"}


def scores(take_id, label, alarms_at, seed=42):
    return [
        {
            "seed": seed,
            "take_id": take_id,
            "label": label,
            "start_s": float(s),
            "p_fall": 0.9 if s in alarms_at else 0.01,
        }
        for s in range(8)
    ]


def test_a_fall_counts_when_any_window_from_1_to_4_s_alarms():
    rows = (
        scores("late", "fall", {3})  # missed by the single window at 2.0 s
        + scores("on_time", "fall", {2})
        + scores("before_cue", "fall", {0})
        + scores("too_late", "fall", {5})
        + scores("walk", "normal", {2})
    )

    r = step1.recall_summary(pd.DataFrame(rows), threshold=0.5)

    assert r == {
        "falls": 4,
        "event_detected": 2,
        "event_recall": 0.5,
        "single_window_detected": 1,
        "single_window_recall": 0.25,
    }


def old_predictions():
    rows = [("a", 2.0, "val", 0.2), ("b", 3.0, "val_long_normal", 0.7), ("c", 2.0, "test", 0.9)]
    return pd.DataFrame(rows, columns=["take_id", "start_s", "part", "p_fall"])


def new_scores(b=0.7):
    rows = [("a", 2.0, 0.2004), ("b", 3.0, b), ("b", 4.0, 0.1)]
    return pd.DataFrame(rows, columns=["take_id", "start_s", "p_fall"])


def test_scores_that_repeat_the_training_run_pass_the_check():
    r = step1.check_against(old_predictions(), new_scores())

    assert r["compared"] == 2  # the test row is left alone
    assert r["ok"]
    assert r["max_difference"] == pytest.approx(0.0004)


@pytest.mark.parametrize("fresh", [new_scores(b=0.5), new_scores().query("take_id != 'b'")])
def test_different_or_missing_windows_fail_the_check(fresh):
    assert not step1.check_against(old_predictions(), fresh)["ok"]


def training_to_video():
    """to_video is nested inside train_nitro.run_training: cut it out of the real source."""
    source = Path(tn.__file__).read_text(encoding="utf-8")
    node = next(
        n
        for n in ast.walk(ast.parse(source))
        if isinstance(n, ast.FunctionDef) and n.name == "to_video"
    )
    return textwrap.dedent("    " + ast.get_source_segment(source, node))


def test_images_become_the_same_video_as_in_training():
    torch = pytest.importorskip("torch")
    matplotlib = pytest.importorskip("matplotlib")
    import torch.nn.functional as F

    scope = {
        "np": np,
        "torch": torch,
        "F": F,
        "COLOR_MAX": tn.COLOR_MAX,
        "cfg": {"image_size": tn.CFG["image_size"]},
        "lut": torch.tensor(
            matplotlib.colormaps["jet"](np.linspace(0, 1, 256))[:, :3], dtype=torch.float32
        ),
        "mean": torch.tensor([0.43216, 0.394666, 0.37645]).view(3, 1, 1, 1),
        "std": torch.tensor([0.22803, 0.22145, 0.216989]).view(3, 1, 1, 1),
    }
    exec(training_to_video(), scope)  # noqa: S102
    density = (np.random.default_rng(0).random((8, 20, 20)) * 0.3).astype(np.float16)

    assert torch.equal(step1.video_maker()(density), scope["to_video"](density))
