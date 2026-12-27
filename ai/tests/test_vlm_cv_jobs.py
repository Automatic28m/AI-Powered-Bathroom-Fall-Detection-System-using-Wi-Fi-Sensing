"""Runs of vlm_cv.py on DS-005: names, checkpoints, guards, Job A and Job B. No torch needed."""

import argparse
import re
import sys
import types
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training_nitro"))
import test_vlm_cv as base
import train_nitro as tn
import vlm_cv
import vlm_data


class Trains(Exception):
    """run_fold went past the check for finished folds."""


@pytest.fixture
def run_fold(monkeypatch, tmp_path):
    """run_fold up to the point where it would load the model."""

    def device(smoke=False):
        raise Trains

    for name in ("torch", "vlm_train"):
        monkeypatch.setitem(sys.modules, name, types.ModuleType(name))
    monkeypatch.setattr(vlm_cv, "cv_dir", lambda: tmp_path)
    monkeypatch.setattr(vlm_cv, "pick_device", device)
    _, samples = base.train_val()
    folds = vlm_cv.assign_folds(samples)

    def run(**options):
        args = argparse.Namespace(size=112, seed=42, model="m", smoke=False, **options)
        return vlm_cv.run_fold(args, None, samples, folds, "A2", 0)

    return run


def finish(root, name):
    (root / name).mkdir()
    (root / name / "fold0.json").write_text("{}")


def test_results_of_the_old_dataset_are_not_reused(run_fold, tmp_path):
    finish(tmp_path, "A2_112px_s42")  # RUN-013.2 on DS-004
    with pytest.raises(Trains):
        run_fold()
    finish(tmp_path, "A2_112px_s42_DS-005")
    assert run_fold() is None  # finished on this dataset: skipped


def test_job_a_and_job_b_do_not_skip_each_other(run_fold, tmp_path):
    finish(tmp_path, "A2_112px_s42_DS-005")
    with pytest.raises(Trains):
        run_fold(job="A")
    assert run_fold(job="B") is None
    (tmp_path / "A2_112px_s42_DS-005").rename(tmp_path / "A2_112px_s42_DS-005_jobA")
    with pytest.raises(Trains):
        run_fold(job="B")
    assert run_fold(job="A") is None


def test_dataset_id_is_in_the_run_name_and_the_checkpoint_key():
    name = vlm_cv.run_name("A2", 112, 42)
    key = vlm_cv.checkpoint_key(name, argparse.Namespace(model="m"), {"v1/a": 0}, 1)
    assert "DS-005" in name and "DS-005" in key["run"] and key["dataset"] == "DS-005"
    old = {k: v for k, v in key.items() if k != "dataset"} | {"run": "A2_112px_s42"}
    assert key != old


def test_linear_reference_of_the_old_dataset_is_not_overwritten():
    assert vlm_cv.LINEAR == "LINEAR_DS-005"
    assert {"LINEAR", vlm_cv.LINEAR} <= set(vlm_cv.REFERENCES)


def loaded(monkeypatch, train_ids, sealed=()):
    """load_data with made-up rows: train_ids plus 60 older validation and 60 older test clips."""
    rows = [(t, "train") for t in train_ids]
    rows += [(f"v1/p01/{split}_{n}", split) for split in ("val", "test") for n in range(60)]
    samples = pd.DataFrame(rows, columns=["take_id", "split"])
    samples = samples.assign(volunteer="p01", activity="walk", label="normal")
    samples["gen"] = samples.take_id.str.split("/").str[0]
    monkeypatch.setattr(tn, "check_paths", lambda: None)
    monkeypatch.setattr(tn, "load_or_build", lambda args: (np.zeros(len(samples)), samples))
    monkeypatch.setattr(tn, "sealed_test_ids", lambda: set(sealed))
    return vlm_cv.load_data()


OLDER_IDS = [f"v1/p01/walk_{n}" for n in range(274)]
NEW_IDS = [f"v2x/p03/walk_{n}" for n in range(90)]


def test_load_data_accepts_424_clips(monkeypatch, capsys):
    _, samples, folds = loaded(monkeypatch, OLDER_IDS + NEW_IDS, sealed=["v2x/p03/walk_90"])
    assert len(folds) == samples.take_id.nunique() == 424
    out = capsys.readouterr().out
    assert "424 takes, fold hash" in out and "334 older takes alone, fold hash" in out


def test_load_data_stops_on_another_number_of_clips(monkeypatch):
    with pytest.raises(SystemExit, match="334 takes instead of 424.*DS-005"):
        loaded(monkeypatch, OLDER_IDS)


def test_load_data_stops_on_a_test_clip_even_when_the_total_is_right(monkeypatch):
    with pytest.raises(SystemExit, match="1 test clips of 24 December.*walk_7"):
        loaded(monkeypatch, OLDER_IDS + NEW_IDS, sealed=[NEW_IDS[7]])


def test_expected_counts():
    assert vlm_data.EXPECTED_TAKES == {"train": 364, "val": 60, "test": 60}
    assert vlm_data.EXPECTED["train_per_epoch"] == 1434
    assert vlm_data.EXPECTED_FALL_ITEMS == 684
    falls, normal = 114, 250
    assert falls + normal == 364
    assert falls * 3 * 2 + normal * 3 == 1434


@pytest.fixture
def mixed():
    """Older train and val clips plus new clips of p02 and p03; also the older clips alone."""
    _, older = base.train_val()
    new = older[older.volunteer == "p01"]
    frames = [older]
    for person in ("p02", "p03"):
        ids = new.take_id.str.replace("v1/p01", f"v2x/{person}")
        frames.append(new.assign(take_id=ids, volunteer=person, gen="v2x", split="train"))
    samples = pd.concat(frames, ignore_index=True)
    return samples, vlm_cv.assign_folds(samples), vlm_cv.assign_folds(older)


def test_job_a_trains_on_no_new_clip_and_scores_only_new_clips(mixed):
    samples, folds, older_folds = mixed
    new_ids = set(samples.take_id[samples.gen == "v2x"])
    assert older_folds == {t: k for t, k in folds.items() if t not in new_ids}
    scored = []
    for k in range(vlm_cv.FOLDS):
        a = vlm_cv.fold_parts(samples, folds, k, "A")
        b = vlm_cv.fold_parts(samples, folds, k, "B")
        assert a["train"] and not set(samples.take_id[a["train"]]) & new_ids
        assert set(samples.gen[b["train"]]) == {"v1", "v2x"}
        # Job A learns exactly what Job B learns, without the new clips
        assert a["train"] == [i for i in b["train"] if samples.gen[i] != "v2x"]
        for part in ("val", "control", "long_normal"):
            assert a[part] == [i for i in b[part] if samples.gen[i] == "v2x"]
            assert {folds[t] for t in samples.take_id[a[part]]} == {k}
        assert set(samples.take_id[a["control"]]) == set(samples.take_id[a["val"]])
        scored += samples.take_id[a["val"]].tolist()
    assert sorted(scored) == sorted(new_ids)  # every new clip once


def test_job_b_is_the_default(mixed):
    samples, folds, _ = mixed
    assert vlm_cv.fold_parts(samples, folds, 1) == vlm_cv.fold_parts(samples, folds, 1, "B")
    assert vlm_cv.parse_args(["--arms", "A2"]).job == "B"


def test_job_a_has_its_own_name_and_checkpoint_key():
    names = [vlm_cv.run_name("A2", 112, 42, job) for job in ("A", "B")]
    assert names == ["A2_112px_s42_DS-005_jobA", "A2_112px_s42_DS-005"]
    args = argparse.Namespace(model="m")
    a, b = (vlm_cv.checkpoint_key("same", args, {"v1/a": 0}, 1, job) for job in ("A", "B"))
    assert a != b


def test_commands_of_the_runbook_match_the_parser():
    text = (Path(vlm_cv.__file__).parent / "RUNBOOK_DS005.md").read_text(encoding="utf-8")
    commands = re.findall(r"^\s*& \$py -u vlm_cv\.py (.+?)(?: 2>&1.*)?$", text, re.MULTILINE)
    runs = [vlm_cv.parse_args(command.split()) for command in commands]
    training = [(r.arms, r.size, r.seed, r.job) for r in runs if r.arms and not r.smoke]
    assert training == [(["A2"], 112, 42, "B"), (["A2"], 112, 42, "A"), (["A2"], 112, 43, "B")]
    assert [r.job for r in runs if r.smoke] == ["B", "A"]
    assert runs[-1].report


@pytest.mark.parametrize("options", [["--job", "A", "--report"], ["--job", "A", "--linear"]])
def test_job_a_needs_an_arm(options):
    with pytest.raises(SystemExit):
        vlm_cv.parse_args(options)
